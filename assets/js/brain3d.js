/**
 * PSYCH 448 — 3D brain viewer
 *
 * Shows the MNI-aligned brain, head (scalp), skull and soft tissue (muscles)
 * built for the PSYCH 332 site. Mesh format, coordinate frame and the sulcal
 * fold shading follow that site's viewer so the geometry lines up exactly:
 *   - positions are delta-coded int16 in 1/64 mm, stored plane by plane
 *   - triangle indices are delta-coded int32, also plane by plane
 *   - coordinates are MNI millimeters, x right, y anterior, z superior
 *
 * White matter tracts and individual regions are deliberately not loaded yet.
 */
import * as THREE from '../vendor/three-0.160.1/three.module.min.js';
import { createAtlas } from './atlas.js?v=20261231';
import { createGraph3D } from './graph3d.js?v=20270101';

const BASE = 'data/brain-3d/';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const $ = id => document.getElementById(id);

/* ---------------------------------------------------------------- loading */
async function bytes(path) {
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(path + ': HTTP ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;          // server already unpacked it
  return new Uint8Array(await new Response(
    new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

let index = null;

/** Decode one packed mesh into a BufferGeometry. */
function meshGeometry(b, nv, nf) {
  const np = nv * 3, nt = nf * 3, pos = new Float32Array(np), idx = new Uint32Array(nt), t0 = np * 2;
  for (let c = 0; c < 3; c++) {
    let q = 0;
    for (let i = 0; i < nv; i++) {
      const k = c * nv + i;
      q += (b[k] | (b[np + k] << 8)) << 16 >> 16;
      pos[i * 3 + c] = q * index.meshScale + index.meshOrigin[c];
    }
  }
  const i32 = k => b[t0 + k] | (b[t0 + nt + k] << 8) | (b[t0 + 2 * nt + k] << 16) | (b[t0 + 3 * nt + k] << 24);
  for (let i = 0, a = 0; i < nf; i++) {
    a += i32(i);
    idx[i * 3] = a; idx[i * 3 + 1] = a + i32(nf + i); idx[i * 3 + 2] = a + i32(2 * nf + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

/** How deep each vertex sits in a fold (0 on a gyral crown, 1 in a sulcus). */
function folds(g) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, ix = g.index.array, nv = p.length / 3;
  let f = new Float32Array(nv);
  const w = new Float32Array(nv);
  for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) {
    const a = ix[i + e], b = ix[i + (e + 1) % 3];
    const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
    const l = Math.hypot(dx, dy, dz) || 1;
    f[a] += (dx * n[a * 3] + dy * n[a * 3 + 1] + dz * n[a * 3 + 2]) / l; w[a]++;
    f[b] -= (dx * n[b * 3] + dy * n[b * 3 + 1] + dz * n[b * 3 + 2]) / l; w[b]++;
  }
  for (let i = 0; i < nv; i++) f[i] /= w[i] || 1;
  for (let s = 0; s < 3; s++) {                           // smooth, so the shading reads as anatomy
    const o = f.slice(); w.fill(1);
    for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = ix[i + e], b = ix[i + (e + 1) % 3]; o[a] += f[b]; w[a]++;
    }
    for (let i = 0; i < nv; i++) o[i] /= w[i];
    f = o;
  }
  for (let i = 0; i < nv; i++) f[i] = clamp(0.35 + f[i] * 1.7, 0, 1);
  return f;
}

/** Bake the fold depth into vertex colors so sulci sit in shadow. */
function tintByFold(g, hex, lo = 0.42) {
  const f = folds(g), nv = f.length, c = new Float32Array(nv * 3), base = new THREE.Color(hex);
  // The raw depths sit in a narrow band, so stretch them on their own
  // 5th-95th percentiles or the shading is too faint to read as anatomy.
  const sorted = Float32Array.from(f).sort();
  const p5 = sorted[Math.floor(nv * 0.05)], p95 = sorted[Math.floor(nv * 0.95)];
  const span = (p95 - p5) || 1;
  for (let i = 0; i < nv; i++) {
    const k = lo + (1 - lo) * clamp((f[i] - p5) / span, 0, 1);
    c[i * 3] = base.r * k; c[i * 3 + 1] = base.g * k; c[i * 3 + 2] = base.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/* ----------------------------------------------------------------- viewer */
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 10, 4000);
camera.up.set(0, 0, 1);                                   // MNI: z is superior

const key = new THREE.DirectionalLight(0xffffff, 2.1);
camera.add(key);                                          // a headlight, so it is lit from wherever you look
key.position.set(-0.4, 0.5, 1);
const fill = new THREE.DirectionalLight(0x9fb6d8, 0.55); fill.position.set(0.6, -0.7, -0.4);
scene.add(camera, fill, new THREE.HemisphereLight(0xcfe0ff, 0x1a1420, 0.70), new THREE.AmbientLight(0xffffff, 0.10));

const root = new THREE.Group();
scene.add(root);

const LAYERS = {
  brain:   { label: 'Brain',  color: '#c7a0a0', order: 0, opacity: 1,    on: true,  fold: true },
  muscles: { label: 'Tissue', color: '#c0453c', order: 1, opacity: 0.95, on: false },
  skull:   { label: 'Skull',  color: '#e7dfcd', order: 2, opacity: 0.5,  on: false },
  scalp:   { label: 'Head',   color: '#e3b596', order: 3, opacity: 0.35, on: false },
};

let needsRender = true;
const invalidate = () => { needsRender = true; };

function makeMaterial(L, color) {
  return new THREE.MeshPhongMaterial({
    color: new THREE.Color(color || L.color),
    vertexColors: !!L.fold,
    shininess: 12,
    specular: 0x1b1b1b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: L.opacity,
    depthWrite: L.opacity > 0.985,
  });
}

function addLayer(id, geoms) {
  const L = LAYERS[id], group = new THREE.Group();
  group.visible = L.on;
  group.renderOrder = L.order;
  L.materials = [];
  for (const { g, color } of geoms) {
    const m = makeMaterial(L, color);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = L.order;
    group.add(mesh);
    L.materials.push(m);
  }
  L.group = group;
  root.add(group);
  invalidate();
}

function applyLayer(id) {
  const L = LAYERS[id];
  if (!L.group) return;
  L.group.visible = L.on && L.opacity > 0.004;
  for (const m of L.materials) {
    m.opacity = L.opacity;
    const solid = L.opacity > 0.985;
    if (m.depthWrite !== solid) { m.depthWrite = solid; m.needsUpdate = true; }
  }
  invalidate();
}

/* ------------------------------------------------------- camera controls */
const target = new THREE.Vector3(0, -14, 12);
let theta = 3.58, phi = 1.33, radius = 520;               // left, slightly front and above
const MIN_R = 120, MAX_R = 1600;

function place() {
  phi = clamp(phi, 0.02, Math.PI - 0.02);
  radius = clamp(radius, MIN_R, MAX_R);
  const s = Math.sin(phi);
  camera.position.set(
    target.x + radius * s * Math.cos(theta),
    target.y + radius * s * Math.sin(theta),
    target.z + radius * Math.cos(phi));
  camera.lookAt(target);
  invalidate();
}

const VIEWS = {
  left:   [Math.PI, Math.PI / 2], right:  [0, Math.PI / 2],
  front:  [Math.PI / 2, Math.PI / 2], back: [-Math.PI / 2, Math.PI / 2],
  top:    [Math.PI, 0.02], bottom: [Math.PI, Math.PI - 0.02],
  reset:  [3.58, 1.33],
};
function setView(name) {
  const v = VIEWS[name]; if (!v) return;
  theta = v[0]; phi = v[1];
  place();
  if (name === 'reset') fitVisible(true);
}

(function controls() {
  const pointers = new Map();
  let mode = null, last = null, pinch = 0;

  const pan = (dx, dy) => {
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    const k = radius * 0.0022;
    target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    place();
  };

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    last = { x: e.clientX, y: e.clientY };
    mode = (e.button === 2 || e.shiftKey || e.button === 1) ? 'pan' : 'orbit';
    cancelFit();
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y); mode = 'touch2';
    }
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === 'touch2' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) { radius *= pinch / (d || 1); place(); }
      pinch = d; return;
    }
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    if (mode === 'pan') pan(dx, dy);
    else { theta -= dx * 0.0062; phi -= dy * 0.0062; place(); }
  });

  const up = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (!pointers.size) { mode = null; last = null; canvas.style.cursor = 'grab'; }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    cancelFit();
    radius *= Math.exp(clamp(e.deltaY, -120, 120) * 0.0012);
    place();
  }, { passive: false });

  addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea')) return;
    const k = { r: 'reset', l: 'left', h: 'right', a: 'front', p: 'back', s: 'top', i: 'bottom' }[e.key.toLowerCase()];
    if (k) { setView(k); e.preventDefault(); }
  });
})();

/* ------------------------------------------------------------ framing */
let fitAnim = 0, userMoved = false;
function cancelFit() { fitAnim = 0; userMoved = true; }

/** Half-angle of the narrower field of view, so the fit holds in portrait too. */
function halfAngle() {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  return Math.min(v, Math.atan(Math.tan(v) * camera.aspect));
}

/** Bounding sphere of every layer currently on show.
 *  Built from the parts' own spheres, not the box diagonal, which would
 *  overshoot by nearly half on a head-shaped box and leave the view too wide. */
function visibleSphere() {
  const box = new THREE.Box3(), parts = [];
  for (const id in LAYERS) {
    const L = LAYERS[id];
    if (!L.group || !L.group.visible) continue;
    for (const m of L.group.children) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      parts.push(m.geometry.boundingSphere);
      box.expandByObject(m);
    }
  }
  for (const [, r] of atlas.shown) {
    if (!r.obj.visible) continue;
    if (!r.obj.geometry.boundingSphere) r.obj.geometry.computeBoundingSphere();
    parts.push(r.obj.geometry.boundingSphere);
    box.expandByObject(r.obj);
  }
  if (!parts.length) return null;
  const c = box.getCenter(new THREE.Vector3());
  let r = 0;
  for (const s of parts) r = Math.max(r, c.distanceTo(s.center) + s.radius);
  return new THREE.Sphere(c, r);
}

/** Widen the view so a newly shown layer fits. It never closes in by itself. */
function fitVisible(force = false) {
  const s = visibleSphere();
  if (!s) return;
  const need = s.radius / Math.sin(halfAngle()) * 1.12;
  const toR = force ? need : Math.max(radius, need), toT = s.center.clone();
  if (!force && toR <= radius * 1.02 && toT.distanceTo(target) < 5) return;
  const fromT = target.clone(), fromR = radius, t0 = performance.now(), id = ++fitAnim;
  (function step(now) {
    if (id !== fitAnim) return;
    const k = Math.min(1, ((now || performance.now()) - t0) / 450), e = 1 - Math.pow(1 - k, 3);
    target.lerpVectors(fromT, toT, e);
    radius = fromR + (toR - fromR) * e;
    place();
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

/* ------------------------------------------------------------ render loop */
let graph = null;                                         // the nodes and edges layer, made below

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!userMoved) fitVisible(true);
  invalidate();
}
addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas);

(function loop() {
  requestAnimationFrame(loop);
  if (!needsRender) return;
  needsRender = false;
  renderer.render(scene, camera);
  if (graph) graph.follow();
})();

/* --------------------------------------------------------------- the UI */
const status = t => { const el = $('status'); el.textContent = t || ''; el.classList.toggle('on', !!t); };

function buildPanel() {
  const rows = $('layers');
  rows.innerHTML = '';
  for (const id of ['brain', 'muscles', 'skull', 'scalp']) {
    const L = LAYERS[id];
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML =
      '<label class="chk"><input type="checkbox" id="on-' + id + '"' + (L.on ? ' checked' : '') + '>' +
      '<span class="dot" style="background:' + L.color + '"></span>' +
      '<span class="nm">' + L.label + '</span></label>' +
      '<input class="sl" type="range" id="op-' + id + '" min="0" max="100" value="' + Math.round(L.opacity * 100) +
      '" aria-label="' + L.label + ' opacity">';
    rows.appendChild(row);
    $('on-' + id).addEventListener('change', async e => {
      L.on = e.target.checked;
      if (L.on && !L.group) await load(id);
      applyLayer(id);
      if (L.on) fitVisible();
    });
    $('op-' + id).addEventListener('input', e => { L.opacity = e.target.value / 100; applyLayer(id); });
  }
  for (const b of document.querySelectorAll('[data-view]')) {
    b.addEventListener('click', () => setView(b.dataset.view));
  }
  if (innerWidth < 760) {
    $('panel').classList.add('closed');
    $('toggle').setAttribute('aria-expanded', 'false');
  }
  $('toggle').addEventListener('click', () => {
    const p = $('panel'); const open = p.classList.toggle('closed');
    $('toggle').setAttribute('aria-expanded', String(!open));
    if (!open && innerWidth < 760) foldBrowse(true);          // a phone has room for one panel at a time
  });
}

/* --------------------------------------------------------------- atlas */
const atlas = createAtlas({ root, invalidate, status, onChange: () => { drawShown(); } });
let dimmedForAtlas = false;

/** With a region inside it, the brain has to become glass or you see nothing. */
function dimBrain() {
  if (dimmedForAtlas) return;
  dimmedForAtlas = true;
  const L = LAYERS.brain;
  if (L.on && L.opacity > 0.3) {
    L.opacity = 0.16;
    const sl = $('op-brain'); if (sl) sl.value = 16;
    applyLayer('brain');
  }
}

function drawShown() {
  const box = $('atlas'), list = $('atlas-list');
  if (!box) return;
  const recs = [...atlas.shown.entries()];
  box.hidden = recs.length === 0;
  list.innerHTML = '';
  for (const [key, r] of recs) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML =
      '<span class="chk"><span class="dot" style="background:' + r.color + '"></span>' +
      '<span class="nm" title="' + r.name + '">' + r.name + '</span></span>' +
      '<input class="sl" type="range" min="0" max="100" value="' + Math.round(r.opacity * 100) +
      '" aria-label="' + r.name + ' opacity">' +
      '<button class="x" title="Remove">&times;</button>';
    row.querySelector('.sl').addEventListener('input', e => atlas.setOpacity(key, e.target.value / 100));
    row.querySelector('.x').addEventListener('click', () => atlas.remove(key));
    list.appendChild(row);
  }
  syncBrowse();
}

/* --------------------------------------------------- nodes and edges */
graph = createGraph3D({ root, camera, canvas, invalidate, tip: $('tip'), legend: $('graph-key') });

function syncGraph() {
  $('on-graph').checked = graph.state.on;
  $('graph-opts').hidden = !graph.state.on;
  for (const s of document.querySelectorAll('[data-g]')) s.value = graph.set[s.dataset.g];
}
async function showGraph(on) {
  if (on) dimBrain();
  try { await graph.toggle(on); }
  catch (e) { await graph.toggle(false); status('Could not load the nodes and edges. ' + e.message); }
  syncGraph();
}
function buildGraphMenu() {
  for (const s of document.querySelectorAll('[data-g]')) {
    for (const [v, t] of graph.MENUS[s.dataset.g]) s.add(new Option(t, v));
    s.addEventListener('change', () => graph.choose(s.dataset.g, s.value));
  }
  $('on-graph').addEventListener('change', e => showGraph(e.target.checked));
  $('op-graph').addEventListener('input', e => graph.setOpacity(e.target.value / 100));
  syncGraph();
}

/* ------------------------------------------------- browse: one list per kind
   Each category gets its own scrolling list on the right. A click on L or R
   puts that item on the brain; a second click takes it off again. */
const netKeys = new Map();                      // network id -> the keys it added
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function groupRows(items, kind) {
  const by = new Map();
  for (const r of items) {
    const k = kind === 'tract' ? r.tract : (r.ba ? 'ba' + r.ba : r.id.replace(/-[lr]$/, ''));
    if (!by.has(k)) by.set(k, { name: r.name, ba: r.ba, sides: [] });
    by.get(k).sides.push(r);
  }
  const rank = { left: 0, right: 1 };
  for (const g of by.values()) g.sides.sort((a, b) => (rank[a.side] ?? 2) - (rank[b.side] ?? 2));
  return [...by.values()];
}

function fillList(id, rows, kind, countId) {
  const el = $(id); if (!el) return;
  el.innerHTML = '';
  for (const g of rows) {
    const label = g.ba ? 'BA ' + g.ba + ' \u00b7 ' + g.name : g.name;
    const btns = g.sides.map(r => {
      const tag = r.side === 'left' ? 'L' : r.side === 'right' ? 'R' : '\u25cf';
      const t = label + (r.side ? ' (' + r.side + ')' : '');
      return '<button class="bb" data-kind="' + kind + '" data-id="' + r.id +
             '" data-color="' + (r.color || '#9fb6d8') + '" title="' + esc(t) + '">' + tag + '</button>';
    }).join('');
    const row = document.createElement('div');
    row.className = 'brow';
    row.innerHTML = '<span class="bname" title="' + esc(label) + '">' + esc(label) + '</span>' +
                    '<span class="bbtns">' + btns + '</span>';
    el.appendChild(row);
  }
  const c = $(countId); if (c) c.textContent = rows.length;
}

function foldBrowse(closed) {
  const tg = $('browse-toggle');
  $('browse').classList.toggle('closed', closed);
  $('browse').style.flex = closed ? 'none' : '';
  tg.setAttribute('aria-expanded', String(!closed));
  tg.title = closed ? 'Show the lists' : 'Hide the lists';
}

async function buildBrowse() {
  let ix;
  try { ix = await atlas.ready(); }
  catch (e) { status('Could not load the atlas list. ' + e.message); return; }

  fillList('br-areas',  groupRows(ix.regions.filter(r => r.ba),  'region'), 'region', 'c-areas');
  fillList('br-subs',   groupRows(ix.regions.filter(r => !r.ba), 'region'), 'region', 'c-subs');
  fillList('br-tracts', groupRows(ix.tracts, 'tract'),                      'tract',  'c-tracts');

  const nl = $('br-networks');
  if (nl) {
    nl.innerHTML = '';
    for (const nw of ix.networks) {
      const row = document.createElement('div');
      row.className = 'brow';
      row.innerHTML = '<span class="bname" title="' + esc(nw.name) + '">' + esc(nw.name) + '</span>' +
        '<span class="bbtns"><button class="bb" data-kind="network" data-id="' + nw.id +
        '" data-color="' + (nw.color || '#9fb6d8') + '" title="Open the whole network">+</button></span>';
      nl.appendChild(row);
    }
    const c = $('c-networks'); if (c) c.textContent = ix.networks.length;
  }

  fillList('br-lesions', (ix.lesions || []).filter(l => !l.hidden).map(l => ({ name: l.name, sides: [l] })), 'lesion', 'c-lesions');

  const body = $('browse-body');
  if (body) body.addEventListener('click', onBrowseClick);
  const tg = $('browse-toggle');
  if (tg) tg.addEventListener('click', () => foldBrowse(!$('browse').classList.contains('closed')));
  syncBrowse();
}

/* A lesion opens with every area and tract it touches, in red. */
const impacts = new Map();                      // lesion id -> how to undo it
async function openImpact(id) {
  dimBrain();
  impacts.set(id, await atlas.addImpact(id));
  fitVisible();
}

async function onBrowseClick(e) {
  const b = e.target.closest('.bb');
  if (!b) return;
  const { kind, id } = b.dataset;
  b.disabled = true;
  try {
    if (kind === 'network') {
      if (netKeys.has(id)) {
        for (const k of netKeys.get(id)) atlas.remove(k);
        netKeys.delete(id);
      } else {
        const before = new Set(atlas.shown.keys());
        dimBrain();
        await atlas.addNetwork(id);
        netKeys.set(id, [...atlas.shown.keys()].filter(k => !before.has(k)));
        fitVisible();
      }
    } else if (kind === 'lesion' && atlas.index.byLesion[id].hits) {
      if (impacts.has(id)) { impacts.get(id)(); impacts.delete(id); }
      else if (atlas.shown.has('lesion:' + id)) atlas.remove('lesion:' + id);
      else await openImpact(id);
    } else {
      const key = kind + ':' + id;
      if (atlas.shown.has(key)) atlas.remove(key);
      else { dimBrain(); await atlas.add(kind, id); fitVisible(); }
    }
  } catch (err) {
    status('Could not open that: ' + (err.message || err));
  } finally {
    b.disabled = false;
    syncBrowse();
  }
}

function syncBrowse() {
  for (const [nid, keys] of [...netKeys])          // forget a network taken off from "Showing"
    if (!keys.some(k => atlas.shown.has(k))) netKeys.delete(nid);
  for (const id of [...impacts.keys()])            // likewise a lesion removed by hand
    if (!atlas.shown.has('lesion:' + id)) impacts.delete(id);
  for (const b of document.querySelectorAll('#browse-body .bb')) {
    const { kind, id } = b.dataset;
    const on = kind === 'network' ? netKeys.has(id) : atlas.shown.has(kind + ':' + id);
    b.classList.toggle('on', on);
    const rec = atlas.shown.get(kind + ':' + id);
    b.style.background = on ? (rec ? rec.color : b.dataset.color) : '';
  }
}

/** ?network=cen  ?region=ba9-l,ba9-r  ?tract=slf-l  ?lesion=lesion-example  ?impact=lesion-example (with all it touches, in red)  ?graph=degree  &view=right  — open straight into a view. */
async function openFromURL() {
  const q = new URLSearchParams(location.search);
  const list = k => (q.get(k) || '').split(',').map(s => s.trim()).filter(Boolean);
  const jobs = [];
  if (q.get('graph')) { graph.preset(q.get('graph')); jobs.push(showGraph(true)); if (innerWidth < 760) foldBrowse(true); }
  for (const id of list('network')) jobs.push(atlas.addNetwork(id));
  for (const id of list('region')) jobs.push(atlas.add('region', id));
  for (const id of list('tract')) jobs.push(atlas.add('tract', id));
  for (const id of list('bundle')) jobs.push(atlas.add('bundle', id));
  for (const id of list('impact')) jobs.push(openImpact(id));
  for (const id of list('lesion')) jobs.push(atlas.add('lesion', id));
  if (!jobs.length) return;
  dimBrain();
  if (VIEWS[q.get('view')]) setView(q.get('view'));
  const res = await Promise.allSettled(jobs);
  const bad = res.filter(r => r.status === 'rejected');
  if (bad.length) status(bad[0].reason.message || 'Some items could not be opened');
  fitVisible();
}

/* ------------------------------------------------------------- the loads */
const loading = new Set();

async function load(id) {
  if (LAYERS[id].group || loading.has(id)) return;
  loading.add(id);
  const names = { brain: 'brain', muscles: 'soft tissue', skull: 'skull', scalp: 'head' };
  status('Loading the ' + names[id] + '…');
  try {
    const b = await bytes(id + '.mesh.gz');
    if (id === 'muscles') {
      const items = [];
      const part = (q, color) => {
        const g = meshGeometry(b.subarray(q.at, q.at + q.v * 6 + q.t * 12), q.v, q.t);
        g.translate(0, 0, -index.lift);                   // the tissue file is packed with its own offset
        items.push({ g, color });
      };
      for (const m of index.muscles) for (const q of m.parts) part(q, m.color);
      part(index.jaw, '#d8ccb0');
      addLayer(id, items);
    } else {
      const g = meshGeometry(b, index[id].vertices, index[id].triangles);
      addLayer(id, [{ g: LAYERS[id].fold ? tintByFold(g, LAYERS[id].color) : g }]);
    }
    applyLayer(id);
    status('');
  } catch (e) {
    status('Could not load the ' + names[id] + '. ' + e.message);
    LAYERS[id].on = false;
    const box = $('on-' + id); if (box) box.checked = false;
  } finally {
    loading.delete(id);
  }
}

(async function start() {
  resize();
  try {
    index = await (await fetch(BASE + 'index.json')).json();
  } catch (e) {
    status('Could not load the brain data. ' + e.message);
    return;
  }
  buildPanel();
  buildGraphMenu();
  place();
  await load('brain');
  fitVisible(true);
  canvas.style.cursor = 'grab';
  const cl = $('atlas-clear');
  if (cl) cl.addEventListener('click', () => { netKeys.clear(); atlas.clear(); });
  await buildBrowse();
  await openFromURL();
})();
