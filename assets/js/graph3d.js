/**
 * PSYCH 448 — the "Nodes and edges" layer of the 3D viewer.
 *
 * Each of the 82 regions is a ball at its own place in the brain and each of the
 * 492 links is a rod. What sets their size and color is picked from four small
 * menus. Everything is drawn with two instanced meshes, so a change is instant.
 */
import * as THREE from '../vendor/three-0.160.1/three.module.min.js';
import { loadGraph, unit, hot, cool, HOT_CSS, COOL_CSS, C, NODE, NODE_KIND, EDGE, EDGE_KIND, SHOW } from './graph-data.js?v=20270101';

const ORDER = 5;                                   // the same draw order as the atlas items
const opt = o => Object.entries(o).map(([k, m]) => [k, m.label]);
const MENUS = {
  nodeSize:  [...opt(NODE), ['same', 'Same']],
  nodeColor: [...opt(NODE), ...opt(NODE_KIND), ['same', 'Same']],
  edgeSize:  [...opt(EDGE), ['same', 'Same']],
  edgeColor: [...opt(EDGE), ...opt(EDGE_KIND), ['same', 'Same']],
  show:      opt(SHOW),
};
/** Ready-made settings for links from other pages: brain.html?graph=degree */
const PRESETS = {
  plain: 'same.same.same.same.all', degree: 'degree.degree.same.same.all', betweenness: 'betweenness.betweenness.betweenness.betweenness.all',
  club: 'degree.club.strength.club.club', hubs: 'degree.hub.same.mixing.all', groups: 'degree.group.strength.mixing.all', frontal: 'degree.frontal.strength.strength.frontal',
};

export function createGraph3D({ root, camera, canvas, invalidate, tip, legend, onState }) {
  const set = { nodeSize: 'degree', nodeColor: 'degree', edgeSize: 'strength', edgeColor: 'strength', show: 'all' };
  const group = new THREE.Group(); group.visible = false; root.add(group);
  let G = null, balls, rods, picked = -1, hover = -1, opacity = 1, radius = [], drawn = [];

  const mat = () => new THREE.MeshPhongMaterial({ shininess: 40, specular: 0x333333, transparent: true });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const at = i => new THREE.Vector3(...G.nodes[i].at);

  async function build() {
    if (G) return;
    const g = await loadGraph();
    if (G) return;
    G = g;
    balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), mat(), G.nodes.length);
    rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), mat(), G.edges.length);
    for (const m of [balls, rods]) { m.renderOrder = ORDER; m.frustumCulled = false; group.add(m); }
    fade();
  }

  function paint() {
    if (!G) return;
    const N = G.nodes, near = picked < 0 ? null : new Set([picked, ...N[picked].links]);
    const val = k => unit(N.map(NODE[k].v)), ev = k => unit(G.edges.map(EDGE[k].v));
    const ns = NODE[set.nodeSize] ? val(set.nodeSize) : N.map(() => .3);
    const nc = NODE[set.nodeColor] ? val(set.nodeColor).map(hot) : N.map(n => NODE_KIND[set.nodeColor] ? NODE_KIND[set.nodeColor].c(n) : C.plain);
    radius = ns.map(v => 1.7 + 5.3 * v);
    N.forEach((n, i) => {
      M.makeScale(radius[i], radius[i], radius[i]).setPosition(...n.at); balls.setMatrixAt(i, M);
      balls.setColorAt(i, col.set(near && !near.has(i) ? C.dim : nc[i]));
    });
    const es = EDGE[set.edgeSize] ? ev(set.edgeSize) : G.edges.map(() => .12);
    const ec = EDGE[set.edgeColor] ? ev(set.edgeColor).map(cool) : G.edges.map(e => EDGE_KIND[set.edgeColor] ? EDGE_KIND[set.edgeColor].c(e, N) : C.edge);
    drawn = G.edges.map(e => SHOW[set.show].f(e, N, G) && (!near || e[0] === picked || e[1] === picked));
    G.edges.forEach((e, k) => {
      const a = at(e[0]), d = at(e[1]).sub(a), len = d.length(), r = drawn[k] ? .16 + 1.15 * es[k] : 0;
      Q.setFromUnitVectors(UP, d.clone().divideScalar(len));
      M.compose(a.addScaledVector(d, .5), Q, new THREE.Vector3(r, drawn[k] ? len : 0, r)); rods.setMatrixAt(k, M);
      rods.setColorAt(k, col.set(ec[k]));
    });
    for (const m of [balls, rods]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    balls.computeBoundingSphere();
    key(); label(); invalidate();
  }

  function fade() {
    if (!G) return;
    for (const [m, k] of [[balls, 1], [rods, .9]]) {
      m.material.opacity = opacity * k;
      const solid = opacity > .35; if (m.material.depthWrite !== solid) { m.material.depthWrite = solid; m.material.needsUpdate = true; }
    }
    group.visible = state.on && opacity > .004;
    invalidate();
  }

  /* One line per scale, and nothing at all when a thing is plain. */
  function key() {
    const bar = (c, t) => '<span class="gk"><i style="background:' + c + '"></i>' + t + '</span>';
    const dots = k => '<span class="gk">' + k.map(([t, c]) => '<b style="background:' + c + '"></b>' + t).join(' ') + '</span>';
    const a = NODE[set.nodeColor] ? bar(HOT_CSS, 'Low to high ' + NODE[set.nodeColor].label.toLowerCase()) : NODE_KIND[set.nodeColor] ? dots(NODE_KIND[set.nodeColor].key) : '';
    const b = set.show === 'none' ? '' : EDGE[set.edgeColor] ? bar(COOL_CSS, 'Low to high edge ' + EDGE[set.edgeColor].label.toLowerCase()) : EDGE_KIND[set.edgeColor] ? dots(EDGE_KIND[set.edgeColor].key) : '';
    legend.innerHTML = a + b;
  }

  /* ------------------------------------------------------ pointing at a node */
  const ray = new THREE.Raycaster(), xy = new THREE.Vector2();
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    xy.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    camera.updateMatrixWorld(); ray.setFromCamera(xy, camera);
    const h = ray.intersectObject(balls)[0];
    return h ? h.instanceId : -1;
  }
  function label() {
    const i = hover >= 0 ? hover : picked;
    if (i < 0 || !group.visible) { tip.hidden = true; return; }
    const n = G.nodes[i], p = at(i).project(camera), r = canvas.getBoundingClientRect();
    const more = [set.nodeSize, set.nodeColor].filter((k, j, a) => NODE[k] && !['degree', 'betweenness'].includes(k) && a.indexOf(k) === j)
      .map(k => '<br>' + NODE[k].show(NODE[k].v(n)) + ' ' + NODE[k].say).join('');
    tip.innerHTML = '<strong>' + n.full + '</strong><br>Degree ' + n.degree + '<br>Betweenness ' + NODE.betweenness.show(n.betweenness) + more;
    tip.hidden = false;
    const w = tip.offsetWidth, x = (p.x + 1) / 2 * r.width, y = (1 - p.y) / 2 * r.height;
    tip.style.left = Math.max(8, Math.min(r.width - w - 8, x + 14)) + 'px';
    tip.style.top = Math.max(8, Math.min(r.height - tip.offsetHeight - 8, y - 20)) + 'px';
  }
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, one: e.isPrimary }; });
  canvas.addEventListener('pointermove', e => {
    if (!group.visible || e.buttons || e.pointerType === 'touch') return;
    const h = hit(e); if (h === hover) return;
    hover = h; canvas.style.cursor = h >= 0 ? 'pointer' : 'grab'; label();
  });
  canvas.addEventListener('pointerleave', () => { hover = -1; if (G) label(); });
  canvas.addEventListener('pointerup', e => {
    const d = down; down = null;
    if (!group.visible || !d || !d.one || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
    const h = hit(e); if (h < 0 && picked < 0) return;
    picked = h === picked ? -1 : h; paint();
  });

  const state = { on: false };
  return {
    MENUS, set, state,
    async toggle(on) { state.on = on; if (on) { await build(); paint(); } else { hover = picked = -1; if (G) label(); } fade(); if (!on) tip.hidden = true; onState && onState(); },
    choose(k, v) { if (MENUS[k].some(([id]) => id === v)) { set[k] = v; paint(); } },
    setOpacity(v) { opacity = v; fade(); label(); },
    /** "degree", or five choices: node size . node color . edge size . edge color . edges shown */
    preset(s) { String(PRESETS[s] || s).split('.').forEach((v, i) => { const k = Object.keys(MENUS)[i]; if (k && MENUS[k].some(([id]) => id === v)) set[k] = v; }); },
    /** Called after each drawn frame so the label stays on its ball. */
    follow() { if (!tip.hidden) label(); },
  };
}
