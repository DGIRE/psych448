/* Network film renderer.
 *
 * Draws one frontal network inside the standard head and brain and plays a fixed
 * 40 s choreography. Nothing animates on its own: Playwright sets the time, we
 * render that exact frame, it screenshots. That keeps every frame reproducible.
 *
 *   VID.ready            resolves when the scene is built
 *   VID.setTime(t)       draw the frame at t seconds
 *   VID.duration, .fps
 *
 * Colors follow the brief: frontal cortex red, other cortex blue, subcortical
 * green, tracts white but graded toward the color of whatever they run into.
 */
import * as THREE from '../vendor/three-0.160.1/three.module.min.js';

const Q = new URLSearchParams(location.search);
const NET = Q.get('network') || 'dan';
const W = +(Q.get('w') || 1920), H = +(Q.get('h') || 1080);

export const DUR = +(Q.get('dur') || 40), FPS = +(Q.get('fps') || 30);
const A_END = 12, B_END = 20, C_END = 30, D_END = 34;   // phase boundaries, seconds

const COLOR = { frontal: 0xe0443a, cortex: 0x3a7fe0, subcortical: 0x3fbf6f };
const WHITE = new THREE.Color(0xf4f7fb);

/* ------------------------------------------------------------------ helpers */
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3)/2;   // smooth in/out
const lerp = (a, b, t) => a + (b - a) * t;

async function gz(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' -> ' + r.status);
  const buf = await new Response(
    r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new Uint8Array(buf);
}

function meshGeometry(b, nv, nf, scale, origin) {
  const np = nv*3, nt = nf*3, pos = new Float32Array(np), idx = new Uint32Array(nt), t0 = np*2;
  for (let c = 0; c < 3; c++) {
    let q = 0;
    for (let i = 0; i < nv; i++) {
      const k = c*nv + i;
      q += (b[k] | (b[np + k] << 8)) << 16 >> 16;
      pos[i*3 + c] = q*scale + origin[c];
    }
  }
  const i32 = k => b[t0+k] | (b[t0+nt+k] << 8) | (b[t0+2*nt+k] << 16) | (b[t0+3*nt+k] << 24);
  for (let i = 0, a = 0; i < nf; i++) {
    a += i32(i);
    idx[i*3] = a; idx[i*3+1] = a + i32(nf+i); idx[i*3+2] = a + i32(2*nf+i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

function linePositions(b, scale) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ns = dv.getUint32(0, true), npt = dv.getUint32(4, true);
  const cnt = new Uint16Array(ns);
  for (let i = 0; i < ns; i++) cnt[i] = dv.getUint16(8 + i*2, true);
  const base = 8 + ns*2, pos = new Float32Array(npt*3);
  for (let c = 0; c < 3; c++) {
    const o = base + c*npt*2;
    let k = 0;
    for (let s = 0; s < ns; s++) {
      const n = cnt[s];
      let v = dv.getInt16(o + k*2, true);
      pos[k*3 + c] = v*scale;
      for (let j = 1; j < n; j++) { v += dv.getInt16(o + (k+j)*2, true); pos[(k+j)*3 + c] = v*scale; }
      k += n;
    }
  }
  let nseg = 0;
  for (let i = 0; i < ns; i++) nseg += cnt[i] - 1;
  const idx = new Uint32Array(nseg*2);
  let p = 0, q = 0;
  for (let s = 0; s < ns; s++) {
    const n = cnt[s];
    for (let j = 0; j < n - 1; j++) { idx[q++] = p + j; idx[q++] = p + j + 1; }
    p += n;
  }
  return { pos, idx };
}

/* ------------------------------------------------------------------- scene */
const stage = document.getElementById('stage');
stage.style.width = W + 'px'; stage.style.height = H + 'px';
document.documentElement.style.setProperty('--fs', (H/56).toFixed(2) + 'px');

const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.setClearColor(0x080b12, 0);
renderer.localClippingEnabled = true;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, W/H, 10, 4000);
camera.up.set(0, 0, 1);
scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x20242e, 0.72));
const key = new THREE.DirectionalLight(0xffffff, 0.92); scene.add(key);
const rim = new THREE.DirectionalLight(0x9fc4ff, 0.34); scene.add(rim);
scene.add(new THREE.AmbientLight(0xffffff, 0.14));

const root = new THREE.Group(); scene.add(root);

const CLIP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 115);   // keeps y > -constant
const shells = {}, netMeshes = [], netLines = [], labels = [];

function shellMat(hex, op) {
  return new THREE.MeshPhongMaterial({
    color: new THREE.Color(hex), shininess: 10, specular: 0x1b1b1b, side: THREE.FrontSide,
    transparent: true, opacity: op, depthWrite: false,
  });
}

/* ----------------------------------------------------- tract color gradient */
const GRID = 4;                                   // mm per cell
const LO = new THREE.Vector3(-84, -120, -80), HIEX = new THREE.Vector3(84, 84, 96);
const NX = Math.ceil((HIEX.x - LO.x)/GRID), NY = Math.ceil((HIEX.y - LO.y)/GRID), NZ = Math.ceil((HIEX.z - LO.z)/GRID);
const cellOf = (x, y, z) => {
  const i = Math.floor((x - LO.x)/GRID), j = Math.floor((y - LO.y)/GRID), k = Math.floor((z - LO.z)/GRID);
  if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return -1;
  return (k*NY + j)*NX + i;
};

/** Multi-source expansion out from every region vertex, so each cell knows the
 *  nearest region's group color and how far away it is. */
function buildField(groupOf) {
  const n = NX*NY*NZ;
  const col = new Int8Array(n).fill(-1), dist = new Uint16Array(n).fill(65535);
  let frontier = [];
  for (const m of netMeshes) {
    const g = m.userData.groupIdx, p = m.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const c = cellOf(p[i], p[i+1], p[i+2]);
      if (c >= 0 && dist[c] !== 0) { dist[c] = 0; col[c] = g; frontier.push(c); }
      else if (c >= 0 && col[c] === -1) col[c] = g;
    }
  }
  const MAXD = Math.ceil(40/GRID);
  for (let d = 0; d < MAXD && frontier.length; d++) {
    const next = [];
    for (const c of frontier) {
      const i = c % NX, j = Math.floor(c/NX) % NY, k = Math.floor(c/(NX*NY));
      for (const [di, dj, dk] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
        const a = i+di, b = j+dj, e = k+dk;
        if (a < 0 || b < 0 || e < 0 || a >= NX || b >= NY || e >= NZ) continue;
        const c2 = (e*NY + b)*NX + a;
        if (dist[c2] > d + 1) { dist[c2] = d + 1; col[c2] = col[c]; next.push(c2); }
      }
    }
    frontier = next;
  }
  return { col, dist };
}

function colorLines(posArr, field, groupColors) {
  const col = new Float32Array(posArr.length);
  const tmp = new THREE.Color();
  for (let i = 0; i < posArr.length; i += 3) {
    const c = cellOf(posArr[i], posArr[i+1], posArr[i+2]);
    let w = 0, g = -1;
    if (c >= 0 && field.col[c] >= 0) { g = field.col[c]; w = clamp01(1 - (field.dist[c]*GRID)/38); }
    if (g < 0) { col[i] = WHITE.r; col[i+1] = WHITE.g; col[i+2] = WHITE.b; continue; }
    tmp.copy(WHITE).lerp(groupColors[g], w*0.85);
    col[i] = tmp.r; col[i+1] = tmp.g; col[i+2] = tmp.b;
  }
  return col;
}

/* -------------------------------------------------------------------- build */
const GROUPS = ['frontal', 'cortex', 'subcortical'];
let index, net, focus = new THREE.Vector3(), netRadius = 90, headRadius = 150;

async function build() {
  index = await (await fetch('data/atlas/index.json')).json();
  net = index.networks.find(n => n.id === NET);
  if (!net) throw new Error('unknown network "' + NET + '"');
  const byRegion = Object.fromEntries(index.regions.map(r => [r.id, r]));
  const byTract  = Object.fromEntries(index.tracts.map(t => [t.id, t]));

  const sh = await (await fetch('data/brain-3d/index.json')).json();
  const SC = sh.meshScale, OR = sh.meshOrigin;
  for (const [id, hex, op] of [['scalp', 0xcbab9b, .11], ['skull', 0xe6e0d2, .15], ['brain', 0xaebbd0, .17]]) {
    const b = await gz(`data/brain-3d/${id}.mesh.gz`);
    const g = meshGeometry(b, sh[id].vertices, sh[id].triangles, SC, OR);
    const m = new THREE.Mesh(g, shellMat(hex, op));
    m.renderOrder = id === 'brain' ? 2 : 1;
    if (id === 'brain') m.material.clippingPlanes = [CLIP];
    shells[id] = m; root.add(m);
  }

  // regions
  for (const rid of net.regions) {
    const r = byRegion[rid]; if (!r) continue;
    const b = await gz(`data/atlas/regions/${rid}.mesh.gz`);
    const g = meshGeometry(b, r.vertices, r.triangles, index.meshScale, index.meshOrigin);
    const gi = Math.max(0, GROUPS.indexOf(r.group));
    const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({
      color: new THREE.Color(COLOR[GROUPS[gi]]), shininess: 26, specular: 0x242424,
      side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: true,
    }));
    m.renderOrder = 5; m.userData = { groupIdx: gi, meta: r };
    netMeshes.push(m); root.add(m);
  }

  const groupColors = GROUPS.map(g => new THREE.Color(COLOR[g]));
  const field = buildField();

  // tracts, colored by what they run into
  for (const tid of net.tracts) {
    const t = byTract[tid]; if (!t) continue;
    const b = await gz(`data/atlas/tracts/${tid}.lines.gz`);
    const { pos, idx } = linePositions(b, index.lineScale);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colorLines(pos, field, groupColors), 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.72, depthWrite: true,
    }));
    m.renderOrder = 5; m.userData = { meta: t };
    netLines.push(m); root.add(m);
  }

  // framing
  const box = new THREE.Box3();
  for (const o of [...netMeshes, ...netLines]) box.expandByObject(o);
  box.getCenter(focus);
  netRadius = Math.max(box.getSize(new THREE.Vector3()).length()/2, 55);
  const hbox = new THREE.Box3().expandByObject(shells.scalp);
  headRadius = hbox.getSize(new THREE.Vector3()).length()/2;

  buildLabels();
  document.getElementById('title').innerHTML =
    `<span class="k">PSYCH 448 &middot; Frontal networks</span>${net.name}` +
    `<span class="sub">${netMeshes.length} gray matter regions &middot; ` +
    `${new Set(netLines.map(l => l.userData.meta.tract)).size} white matter tracts, ` +
    `${netLines.reduce((a, l) => a + l.userData.meta.streamlines, 0).toLocaleString()} streamlines</span>`;
  document.getElementById('credit').innerHTML =
    'Brodmann areas and tractography in ICBM152 space<br>University of Washington';
}

/* ------------------------------------------------------------------- labels */
function buildLabels() {
  const svg = document.getElementById('leaders');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const seenT = new Set(), seenR = new Set();
  const pick = [];

  for (const l of netLines) {                      // one label per tract, left side
    const m = l.userData.meta;
    if (m.side === 'right' || seenT.has(m.tract)) continue;
    seenT.add(m.tract);
    pick.push({ obj: l, text: m.name, sub: 'White matter', kind: 'tract' });
  }
  const regs = netMeshes.slice().sort((a, b) => (b.userData.meta.volume || 0) - (a.userData.meta.volume || 0));
  for (const m of regs) {
    const r = m.userData.meta;
    if (r.side === 'right') continue;
    const key = r.ba || r.id.replace(/-[lr]$/, '');
    if (seenR.has(key)) continue;
    seenR.add(key);
    pick.push({ obj: m, text: r.name, sub: r.ba ? 'Brodmann area ' + r.ba : 'Subcortical',
                kind: r.group === 'frontal' ? 'frontal' : r.group === 'cortex' ? 'cortex' : 'sub' });
    if (seenR.size >= 5) break;
  }

  for (const p of pick.slice(0, 11)) {
    const g = p.obj.geometry;
    g.computeBoundingSphere();
    p.anchor = g.boundingSphere.center.clone();
    const el = document.createElement('div');
    el.className = 'lab ' + p.kind;
    el.innerHTML = `${p.text}<span class="sub">${p.sub}</span>`;
    document.getElementById('labels').appendChild(el);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', 'rgba(255,255,255,.55)');
    line.setAttribute('stroke-width', String(Math.max(1, H/900)));
    svg.appendChild(line);
    p.el = el; p.line = line;
    labels.push(p);
  }
}

let layoutDone = false;
function layoutLabels() {
  const v = new THREE.Vector3();
  const rows = labels.map(p => {
    v.copy(p.anchor).project(camera);
    return { p, sx: (v.x*0.5 + 0.5)*W, sy: (-v.y*0.5 + 0.5)*H };
  });
  const left = rows.filter(r => r.sx < W*0.52).sort((a, b) => a.sy - b.sy);
  const right = rows.filter(r => r.sx >= W*0.52).sort((a, b) => a.sy - b.sy);
  const place = (list, x, dir) => {
    const gap = H*0.077, top = H*0.14;
    list.forEach((r, i) => {
      r.tx = x; r.ty = top + i*gap;
      r.p.side = dir;
    });
  };
  place(left, W*0.040, -1);
  place(right, W*0.960, 1);
  for (const r of rows) { r.p.target = { x: r.tx, y: r.ty }; }
  layoutDone = true;
}

function drawLabels(t) {
  const start = D_END, span = DUR - D_END;
  const v = new THREE.Vector3();
  labels.forEach((p, i) => {
    const d = (t - (start + i*0.16)) / Math.max(0.1, span - 1.6);
    const prog = clamp01(d);
    if (prog <= 0) { p.el.style.opacity = 0; p.line.setAttribute('d', ''); return; }
    const e = ease(prog);
    v.copy(p.anchor).project(camera);
    // keep the anchor inside the frame: behind-camera points project to nonsense
    const inFront = v.z < 1;
    const ax = Math.max(W*0.04, Math.min(W*0.96, (v.x*0.5 + 0.5)*W));
    const ay = Math.max(H*0.06, Math.min(H*0.94, (-v.y*0.5 + 0.5)*H));
    const tx = lerp(ax, p.target.x, e), ty = lerp(ay, p.target.y, e);
    const mx = lerp(ax, tx, 0.62);
    p.line.setAttribute('d', inFront
      ? `M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${mx.toFixed(1)} ${ay.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}` : '');
    p.line.setAttribute('stroke', `rgba(255,255,255,${(0.2 + 0.4*e).toFixed(3)})`);
    const h = p.el.offsetHeight || 36;
    // anchor the box by the edge it grows from, so its width never has to be measured
    if (p.side > 0) { p.el.style.right = (W - tx) + 'px'; p.el.style.left = 'auto'; }
    else            { p.el.style.left = tx + 'px'; p.el.style.right = 'auto'; }
    p.el.style.top  = (ty - h/2) + 'px';
    p.el.style.opacity = (e*e).toFixed(3);
    p.el.style.transform = `scale(${(0.72 + 0.28*e).toFixed(3)})`;
    p.el.style.transformOrigin = p.side > 0 ? '100% 50%' : '0% 50%';
  });
}

/* ----------------------------------------------------------------- timeline */
function cameraAt(t) {
  const az0 = Math.PI;                                   // left lateral
  let az, el, rad;
  if (t <= A_END)       { az = az0 + 2*Math.PI*(t/A_END);                 el = 0.24; rad = headRadius*2.55; }
  else if (t <= B_END)  { az = az0 + 2*Math.PI + Math.PI*((t-A_END)/(B_END-A_END)); el = 0.24; rad = lerp(headRadius*2.55, headRadius*2.3, (t-A_END)/(B_END-A_END)); }
  else if (t <= C_END)  { az = az0 + 3*Math.PI + Math.PI*((t-B_END)/(C_END-B_END)); el = 0.24; rad = lerp(headRadius*2.3, netRadius*3.1, (t-B_END)/(C_END-B_END)); }
  else                  { const u = ease(clamp01((t-C_END)/(D_END-C_END)));
                          az = az0 + 4*Math.PI; el = lerp(0.24, 0.045, u); rad = lerp(netRadius*3.1, netRadius*2.62, u); }
  return { az, el, rad };
}

function setTime(t) {
  t = Math.max(0, Math.min(DUR, t));
  const { az, el, rad } = cameraAt(t);
  const cx = focus.x + rad*Math.cos(el)*Math.cos(az);
  const cy = focus.y + rad*Math.cos(el)*Math.sin(az);
  const cz = focus.z + rad*Math.sin(el);
  camera.position.set(cx, cy, cz);
  camera.lookAt(focus);
  camera.updateProjectionMatrix();
  key.position.set(cx + 120, cy + 60, cz + 220);
  rim.position.set(cx - 180, cy - 40, cz - 60);

  // head fades through phase B
  const fade = 1 - clamp01((t - A_END)/(B_END - A_END));
  const fe = ease(fade);
  shells.scalp.material.opacity = 0.11*fe;
  shells.skull.material.opacity = 0.15*fe;
  shells.scalp.visible = fe > 0.004;
  shells.skull.visible = fe > 0.004;

  // brain sections away back to front through phase C, then stays gone
  const cut = t <= B_END ? 0 : clamp01((t - B_END)/(C_END - B_END));
  const ce = ease(cut);
  CLIP.constant = -lerp(-118, 86, ce);
  shells.brain.material.opacity = 0.17*(1 - 0.25*ce);
  shells.brain.visible = ce < 0.999;

  if (t >= C_END && !layoutDone) layoutLabels();
  if (layoutDone) drawLabels(t); else labels.forEach(p => { p.el.style.opacity = 0; p.line.setAttribute('d',''); });

  renderer.render(scene, camera);
}

/* --------------------------------------------------------------------- boot */
const ready = build().then(() => {
  setTime(0);
  // settle the label layout once, using the final camera, so it never jumps
  const keep = layoutDone; setTime(D_END); layoutDone = keep || layoutDone; setTime(0);
  document.body.dataset.ready = '1';
  return true;
});

window.VID = { ready, setTime, duration: DUR, fps: FPS, get labels() { return labels.length; },
               get counts() { return { regions: netMeshes.length, tracts: netLines.length }; } };
