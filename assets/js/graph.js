/**
 * PSYCH 448 — the graph theory page.
 * Two pictures stay in view while the steps scroll by. Each step sets a state.
 * Every number on the practice network is worked out here, not typed in.
 */
import { loadGraph, unit, hot, cool, HOT_CSS, C, NODE, NODE_KIND, steps, efficiency, routeShare, route } from './graph-data.js?v=20270101';
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function el(parent, tag, at = {}, text) {
  const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]);
  if (text != null) e.textContent = text; parent.appendChild(e); return e;
}
const bar = (css, lo, hi) => lo + '<i style="background:' + css + '"></i>' + hi;
const dots = k => k.map(([t, c]) => '<span><b style="background:' + c + '"></b>' + t + '</span>').join('');
const press = (box, b) => { for (const x of box.querySelectorAll('.chip')) x.setAttribute('aria-pressed', String(x === b)); };

/** Turn a step on when it reaches the middle of the screen. */
function watch(box, go) {
  const all = [...box.querySelectorAll('.step')]; let now = null;
  const pick = () => {
    const small = innerWidth <= 860, line = innerHeight * (small ? .68 : .5); let best = all[0];
    for (const s of all) if (s.getBoundingClientRect().top < line) best = s;
    if (best === now) return; now = best;
    for (const s of all) s.classList.toggle('on', s === best);
    go(best.dataset.s);
  };
  addEventListener('scroll', pick, { passive: true }); addEventListener('resize', pick); pick();
}

/* =============================================== part 1: practice network */
/* The class network. Its layout is loosened a little so every node can be clicked. */
const LINKS = 'ab ad bc bd cd ch de df dg dh ef eg fg fi gh gi hj hk it iu jk jn kl kn ko lm ln lo lp no np nq nr ns op oq or os pq pr ps qr qs tu tv tw uv uw vw vx vy wx wy xy'.split(' ');
const XY = { a: [335, 34], b: [276, 76], c: [245, 152], d: [375, 140], e: [540, 112], f: [488, 174], g: [436, 226], h: [306, 222], i: [556, 270], j: [330, 308], k: [254, 318],
  l: [118, 292], m: [26, 250], n: [214, 372], o: [150, 396], p: [104, 444], q: [214, 448], r: [316, 440], s: [150, 508], t: [486, 342], u: [584, 350], v: [536, 398], w: [474, 450], x: [528, 510], y: [596, 476] };
(function practice() {
  const ids = Object.keys(XY), n = ids.length, E = LINKS.map(l => [ids.indexOf(l[0]), ids.indexOf(l[1])]), adj = ids.map(() => []);
  for (const [a, b] of E) { adj[a].push(b); adj[b].push(a); }
  const degree = adj.map(a => a.length), total = ids.map(() => 0), pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const s = routeShare(adj, a, b); pairs.push([a, b, s]); for (const [v, k] of s) total[v] += k; }
  const all = (n - 1) * (n - 2) / 2, between = total.map(t => t / all);
  const D = degree.indexOf(Math.max(...degree)), B = between.indexOf(Math.max(...between));

  const svg = $('toy'), ge = el(svg, 'g'), gn = el(svg, 'g', { class: 'can' }), cap = t => { $('toy-cap').innerHTML = t; }, key = t => { $('toy-key').innerHTML = t; };
  const lines = E.map(([a, b]) => el(ge, 'line', { class: 'ed', x1: XY[ids[a]][0], y1: XY[ids[a]][1], x2: XY[ids[b]][0], y2: XY[ids[b]][1] }));
  const balls = ids.map((id, i) => {
    const c = el(gn, 'circle', { class: 'nd', cx: XY[id][0], cy: XY[id][1], r: 15, tabindex: 0, role: 'button', 'aria-label': 'Node with ' + degree[i] + ' edges' });
    c.addEventListener('click', () => click(i)); c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(i); } });
    return c;
  });
  const texts = ids.map(id => el(gn, 'text', { class: 'nt', x: XY[id][0], y: XY[id][1] + .5, 'font-size': 13 }));
  let mode = '', sel = -1, ends = [], gone = new Set(), m = 'degree', anim = 0;

  function draw(o) {
    balls.forEach((c, i) => {
      c.setAttribute('r', o.r ? o.r(i) : 15); c.style.fill = o.fill ? o.fill(i) : C.plain; c.style.opacity = o.show && !o.show(i) ? .12 : 1;
      const t = o.text ? o.text(i) : ''; texts[i].textContent = t; texts[i].style.fill = '#0a0d15'; texts[i].style.opacity = o.show && !o.show(i) ? 0 : 1;
    });
    lines.forEach((l, k) => {
      const [a, b] = E[k], on = !o.edge || o.edge(a, b, k);
      l.style.opacity = on ? (o.lit && o.lit(a, b) ? 1 : o.soft ?? .75) : o.off ?? .1;
      l.style.stroke = o.lit && o.lit(a, b) ? C.gold : '#7f8ba3'; l.style.strokeWidth = o.lit && o.lit(a, b) ? 5 : 2.2;
    });
  }
  const scale = vals => { const u = unit(vals); return { fill: i => hot(u[i]), r: i => 15 + 8 * u[i] }; };
  const pc = v => v === 0 ? '0' : v < .005 ? '<1%' : (100 * v).toFixed(0) + '%';

  function show() {
    cancelAnimationFrame(anim); key('');
    const mine = (a, b) => a === sel || b === sel;
    if (mode === 'nodes') { draw({ off: 0, edge: () => false }); cap('25 nodes'); }
    if (mode === 'edges') { draw(sel < 0 ? {} : { edge: mine, lit: mine, show: i => i === sel || adj[sel].includes(i) }); cap(sel < 0 ? '25 nodes and 54 edges' : 'This node has <b>' + degree[sel] + '</b> edge' + (degree[sel] === 1 ? '' : 's') + '.'); }
    if (mode === 'degree') {
      draw({ ...scale(degree), text: i => degree[i], ...(sel < 0 ? {} : { lit: mine, soft: .18 }) }); key(bar(HOT_CSS, 'Fewer edges', 'More'));
      cap(sel < 0 ? 'Degree is written on each node.' : 'Degree <b>' + degree[sel] + '</b>: ' + degree[sel] + ' gold edge' + (degree[sel] === 1 ? '.' : 's.'));
    }
    if (mode === 'path') {
      const p = ends.length === 2 ? route(adj, ends[0], ends[1]) : ends, on = new Set(p), hop = new Set(p.slice(1).map((v, i) => Math.min(v, p[i]) + '-' + Math.max(v, p[i])));
      draw({ fill: i => ends.includes(i) ? '#fff' : on.has(i) ? C.gold : C.plain, lit: (a, b) => hop.has(Math.min(a, b) + '-' + Math.max(a, b)), soft: .25, text: i => on.has(i) && ends.length === 2 ? p.indexOf(i) : '' });
      const many = ends.length === 2 && [...routeShare(adj, ...ends).values()].some(v => v < 1);
      cap(ends.length < 2 ? 'Now click a second node.' : 'The shortest path takes <b>' + (p.length - 1) + '</b> step' + (p.length === 2 ? '' : 's') + '.' + (many ? ' Other paths tie with this one.' : ''));
    }
    if (mode === 'between') traffic();
    if (mode === 'hub') {
      const v = m === 'degree' ? degree : between, w = m === 'degree' ? D : B;
      draw({ ...scale(v), text: i => m === 'degree' ? v[i] : pc(v[i]) }); key(bar(HOT_CSS, m === 'degree' ? 'Fewer edges' : 'Fewer routes', 'More'));
      cap(m === 'degree' ? 'Most edges: <b>' + degree[D] + '</b>. But it is on only ' + pc(between[D]) + ' of routes.' : 'Most routes: <b>' + pc(between[B]) + '</b>. But it has only ' + degree[B] + ' edges.');
    }
    if (mode === 'lose') {
      const left = ids.map((_, i) => i).filter(i => !gone.has(i)); let parts = 0, big = 0; const seen = new Set(), part = {};
      for (const i of left) if (!seen.has(i)) { const d = steps(adj, i, gone), g = left.filter(j => d[j] < Infinity); g.forEach(j => { seen.add(j); part[j] = parts; }); parts++; big = Math.max(big, g.length); }
      const tone = [C.plain, '#f2a65a', '#8fd6b4', '#d79be0', '#e8e08a'];
      draw({ show: i => !gone.has(i), edge: (a, b) => !gone.has(a) && !gone.has(b), off: .05, fill: i => tone[(part[i] || 0) % 5] });
      const drop = 100 * (1 - efficiency(adj, gone) / efficiency(adj));
      cap(!gone.size ? 'Everything is connected. Click a node to remove it.' : (parts > 1 ? 'The network is in <b>' + parts + ' pieces</b>.' : 'Still in <b>one piece</b>.') + ' It is ' + drop.toFixed(0) + '% less efficient.');
    }
  }

  /* Send every pair along its shortest paths, a few at a time, and count. */
  function traffic() {
    const order = pairs.map((_, i) => i * 77 % pairs.length), sum = ids.map(() => 0), T = 7000, t0 = performance.now(); let done = 0, live = null;
    key(bar(HOT_CSS, 'Fewer routes', 'More'));
    (function tick(t) {
      const want = calm ? pairs.length : Math.min(pairs.length, Math.ceil((t - t0) / T * pairs.length));
      for (; done < want; done++) { const p = pairs[order[done]]; for (const [v, k] of p[2]) sum[v] += k; live = p; }
      const end = done === pairs.length, v = sum.map(s => s / all), u = v.map(x => x / between[B]), p = live && !end ? route(adj, live[0], live[1]) : [];
      const hop = new Set(p.slice(1).map((x, i) => Math.min(x, p[i]) + '-' + Math.max(x, p[i])));
      draw({ fill: i => hot(u[i]), r: i => 15 + 8 * u[i], text: i => end ? pc(v[i]) : '', lit: (a, b) => hop.has(Math.min(a, b) + '-' + Math.max(a, b)), soft: end ? .75 : .3 });
      cap(end ? 'The busiest node is on <b>' + pc(between[B]) + '</b> of all routes between other nodes.' : 'Pair ' + done + ' of ' + pairs.length);
      if (!end) anim = requestAnimationFrame(tick);
    })(t0);
  }

  function click(i) {
    if (mode === 'path') ends = ends.length === 2 ? [i] : ends[0] === i ? ends : [...ends, i];
    else if (mode === 'lose') gone.has(i) ? gone.delete(i) : gone.size < n - 1 && gone.add(i);
    else sel = sel === i ? -1 : i;
    show();
  }
  $('run').addEventListener('click', show);
  $('hubpick').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { m = b.dataset.m; press($('hubpick'), b); show(); } });
  $('cut-d').addEventListener('click', () => { gone = new Set([D]); show(); });
  $('cut-b').addEventListener('click', () => { gone = new Set([B]); show(); });
  $('cut-r').addEventListener('click', () => { gone = new Set(); show(); });
  watch(document.querySelector('#practice .steps'), s => { mode = s; sel = -1; gone = new Set(); ends = [ids.indexOf('m'), ids.indexOf('x')]; show(); });
})();

/* ======================================================== part 2: the brain */
(async function brain() {
  const svg = $('map'), cap = t => { $('map-cap').innerHTML = t; }, key = t => { $('map-key').innerHTML = t; };
  let G;
  try { G = await loadGraph(); } catch (e) { cap('Could not load the brain graph. ' + e.message); return; }
  const N = G.nodes, adj = N.map(a => a.links), by = id => N.findIndex(a => a.id === id), SF = [by('l-superiorfrontal'), by('r-superiorfrontal')];
  const pos = a => [a.at[0], -a.at[1]];
  const pic = el(svg, 'g'), tab = el(svg, 'g', { style: 'display:none' });
  el(pic, 'image', { href: 'assets/img/graph/glass-top.webp', x: -80, y: -80, width: 160, height: 192 });
  const ge = el(pic, 'g'), gn = el(pic, 'g', { class: 'can' });
  const lines = G.edges.map(e => { const a = pos(N[e[0]]), b = pos(N[e[1]]); return el(ge, 'line', { class: 'ed', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }); });
  const byZ = N.map((_, i) => i).sort((a, b) => N[a].at[2] - N[b].at[2]), balls = [];
  for (const i of byZ) {
    const [x, y] = pos(N[i]), c = balls[i] = el(gn, 'circle', { class: 'nd', cx: x, cy: y, r: 2, stroke: '#06070c', 'stroke-width': .35 });
    c.addEventListener('pointerenter', () => { over = i; say(); }); c.addEventListener('pointerleave', () => { over = -1; say(); }); c.addEventListener('click', () => click(i));
  }
  const tags = el(pic, 'g');

  let mode = '', over = -1, sel = -1, gone = new Set(), row = SF[1];
  const ms = k => { const u = unit(N.map(NODE[k].v)); return { fill: i => hot(u[i]), r: i => 1.6 + 4.6 * u[i] }; };
  function draw(o) {
    const near = sel < 0 || mode === 'lose' ? null : new Set([sel, ...adj[sel]]);
    balls.forEach((c, i) => { c.setAttribute('r', o.r ? o.r(i) : 2.3); c.style.fill = near && !near.has(i) ? C.dim : o.fill ? o.fill(i) : C.plain; c.style.opacity = gone.has(i) ? .9 : 1; });
    lines.forEach((l, k) => {
      const e = G.edges[k], on = near ? e[0] === sel || e[1] === sel : !o.edge || o.edge(e);
      l.style.opacity = on ? near ? .9 : o.op ? o.op(e) : .24 : o.off ?? 0; l.style.stroke = near ? C.gold : o.ec ? o.ec(e) : '#7f9bd6'; l.style.strokeWidth = near ? .7 : o.w ? o.w(e) : .32;
    });
  }
  function tag(list) {
    tags.textContent = '';
    for (const [id, dx, dy, t, anchor] of list) { const p = pos(N[by(id)]); el(tags, 'text', { x: p[0] + dx, y: p[1] + dy, 'font-size': 4.6, 'font-weight': 700, fill: '#fff', 'text-anchor': anchor || 'start', stroke: '#06070c', 'stroke-width': 1.1, 'paint-order': 'stroke', style: 'pointer-events:none' }, t); }
  }
  const line = { make: '82 regions and 492 edges, all drawn the same size', degree: 'Click a region to see its edges.', betweenness: 'Click a region to see its edges.', club: 'Gold lines join two club members. 35 of 66 possible links are there.',
    hubs: 'Orange lines run from connector hubs to regions in other groups.', lose: 'Click a region to remove it.' };
  function say() {
    const i = over >= 0 ? over : mode === 'lose' ? -1 : sel;
    if (mode === 'table') { cap('<b>' + N[row].full + '</b>: ' + N[row].degree + ' filled squares, so its degree is ' + N[row].degree + '.'); return; }
    cap(i < 0 ? line[mode] : '<b>' + N[i].full + '</b><br>' + N[i].degree + ' edges · on ' + NODE.betweenness.show(N[i].betweenness) + ' of shortest routes');
  }

  /* ---------------------------------------------------- the connection table */
  const order = [...N.keys()].sort((a, b) => N[a].side < N[b].side ? -1 : N[a].side > N[b].side ? 1 : a - b), cell = 156 / 82, x0 = -76, y0 = -66;
  el(tab, 'rect', { x: x0, y: y0, width: 156, height: 156, fill: '#0c101a' });
  const where = []; order.forEach((i, k) => { where[i] = k; });
  const hi = el(tab, 'rect', { x: x0, width: 156, height: cell, fill: C.gold, opacity: .22 }), marks = [];
  G.edges.forEach(e => { for (const [a, b] of [[e[0], e[1]], [e[1], e[0]]]) marks.push([a, el(tab, 'rect', { x: x0 + where[b] * cell, y: y0 + where[a] * cell, width: cell * .88, height: cell * .88 }), cool(.25 + .75 * e[2])]); });
  for (const [x, t] of [[x0 + 39, 'Left side'], [x0 + 117, 'Right side']]) el(tab, 'text', { x, y: y0 - 4, 'font-size': 5, fill: '#98a1b2', 'text-anchor': 'middle' }, t);
  el(tab, 'path', { d: `M${x0 + 78} ${y0}v156M${x0} ${y0 + 78}h156`, stroke: '#fff', 'stroke-width': .25, opacity: .35 });
  const net = el(tab, 'rect', { x: x0, y: y0, width: 156, height: 156, fill: 'transparent' });
  function setRow(i) { row = i; hi.setAttribute('y', y0 + where[i] * cell); for (const [a, r, c] of marks) r.style.fill = a === i ? C.gold : c; say(); }
  for (const t of ['pointermove', 'pointerdown']) net.addEventListener(t, e => { const r = net.getBoundingClientRect(), k = Math.min(81, Math.max(0, Math.floor((e.clientY - r.top) / r.height * 82))); if (order[k] !== row) setRow(order[k]); });
  setRow(row);

  /* ------------------------------------------------------------- each step */
  const top5 = [['l-superiorfrontal', -7, -4, 'Superior frontal', 'end'], ['r-superiorparietal', 7, 8, 'Superior parietal']];
  function show() {
    pic.style.display = mode === 'table' ? 'none' : ''; tab.style.display = mode === 'table' ? '' : 'none'; key(''); tag([]);
    if (mode === 'make') draw({});
    if (mode === 'degree' || mode === 'betweenness') {
      draw(ms(mode)); tag(top5); key(bar(HOT_CSS, mode === 'degree' ? 'Fewer edges' : 'Fewer routes', 'More'));
    }
    if (mode === 'club') {
      draw({ r: i => N[i].club ? 4.6 : 1.7, fill: i => NODE_KIND.club.c(N[i]), edge: e => N[e[0]].club && N[e[1]].club, ec: () => C.gold, op: () => .85, w: e => .6 + 1.3 * e[2], off: 0 });
      key(dots(NODE_KIND.club.key)); tag([['l-superiorfrontal', -7, -3, 'Superior frontal', 'end'], ['l-superiorparietal', -7, 6, 'Superior parietal', 'end'], ['r-put', 7, -4, 'Putamen'], ['r-hippo', 7, 3, 'Hippocampus'], ['r-precuneus', 0, 12, 'Precuneus', 'middle'], ['l-thal', -7, -4, 'Thalamus', 'end']]);
    }
    if (mode === 'hubs') {
      const far = e => N[e[0]].group !== N[e[1]].group && (N[e[0]].hub === 'connector' || N[e[1]].hub === 'connector');
      draw({ r: i => N[i].hub ? 4.8 : 1.7, fill: i => NODE_KIND.hub.c(N[i]), edge: far, ec: () => '#ff9d7a', op: () => .75, w: () => .5, off: .05 });
      key(dots(NODE_KIND.hub.key)); tag([['l-superiorfrontal', -7, -3, 'Superior frontal', 'end'], ['l-superiorparietal', -7, 6, 'Superior parietal', 'end'], ['r-put', 7, -4, 'Putamen'], ['r-precuneus', 0, 12, 'Precuneus', 'middle'], ['l-thal', -7, -4, 'Thalamus', 'end']]);
    }
    if (mode === 'lose') {
      const u = unit(N.map(a => a.degree)), cut = e => gone.has(e[0]) || gone.has(e[1]);
      draw({ r: i => 1.6 + 4.6 * u[i], fill: i => gone.has(i) ? '#ff3b1f' : C.plain, ec: e => cut(e) ? '#ff3b1f' : '#7f9bd6', op: e => cut(e) ? .5 : .22, w: e => cut(e) ? .45 : .32 });
      key(dots([['Lost', '#ff3b1f'], ['Still there', C.plain]]));
      const lost = G.edges.filter(cut).length, drop = gone.size ? 100 * (1 - efficiency(adj, gone) / G.efficiency) : 0;
      $('loss').innerHTML = '<div><b>' + lost + '</b><span>of 492 edges lost</span></div><div><b>' + drop.toFixed(1) + '%</b><span>less efficient' + (gone.size === 2 ? '. An average pair costs ' + G.pairDrop.toFixed(1) + '%' : '') + '</span></div>';
    }
    say();
  }
  function click(i) { if (mode === 'lose') { gone.has(i) ? gone.delete(i) : gone.add(i); } else sel = sel === i ? -1 : i; show(); }
  $('b-sf').addEventListener('click', () => { gone = new Set(SF); show(); });
  $('b-rand').addEventListener('click', () => { const a = Math.floor(Math.random() * 82); let b; do b = Math.floor(Math.random() * 82); while (b === a); gone = new Set([a, b]); show(); });
  $('b-reset').addEventListener('click', () => { gone = new Set(); show(); });

  for (const ol of document.querySelectorAll('[data-top]')) {
    const k = ol.dataset.top, list = [...N].sort((a, b) => b[k] - a[k]).slice(0, 5), u = unit(N.map(NODE[k].v));
    ol.innerHTML = list.map(a => '<li><span>' + a.full + '</span><u style="width:' + 100 * a[k] / list[0][k] + '%;background:' + hot(u[a.i]) + '"></u><span>' + NODE[k].show(a[k]) + '</span></li>').join('');
  }

  /* ------------------------------------------ two groups joined by one node */
  (function mini() {
    const s = $('mini'), P = [[30, 22], [130, 22], [30, 168], [130, 168], [80, 95], [190, 95], [300, 95], [250, 22], [350, 22], [250, 168], [350, 168]];
    for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 5], [5, 6], [6, 7], [6, 8], [6, 9], [6, 10], [7, 8], [7, 9], [8, 10], [9, 10]]) el(s, 'line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], stroke: '#7f8ba3', 'stroke-width': 2.4 });
    P.forEach((p, i) => el(s, 'circle', { cx: p[0], cy: p[1], r: i === 5 || i === 4 || i === 6 ? 15 : 11, fill: i === 5 ? C.red : i === 4 || i === 6 ? C.yellow : i < 5 ? '#8fb2f0' : '#8fd6b4', stroke: '#06070c', 'stroke-width': 2 }));
  })();

  /* ------------------------------------------------- busiest first or random */
  (function attack() {
    const s = $('attack'), X = k => 40 + k * 12, Y = v => 172 - v * 2.5, A = G.attack;
    for (const v of [0, 20, 40, 60]) { el(s, 'line', { x1: 40, x2: 280, y1: Y(v), y2: Y(v), stroke: '#fff', opacity: v ? .1 : .3 }); el(s, 'text', { x: 33, y: Y(v) + 4, 'font-size': 11, fill: '#98a1b2', 'text-anchor': 'end' }, v + '%'); }
    for (const k of [0, 5, 10, 15, 20]) el(s, 'text', { x: X(k), y: 188, 'font-size': 11, fill: '#98a1b2', 'text-anchor': 'middle' }, k);
    el(s, 'text', { x: 160, y: 205, 'font-size': 11, fill: '#98a1b2', 'text-anchor': 'middle' }, 'Regions removed'); el(s, 'text', { x: 2, y: 11, 'font-size': 11, fill: '#98a1b2' }, 'Efficiency lost');
    for (const [v, c, t] of [[A.busy, '#ff6a55', 'Busiest first'], [A.random, C.plain, 'At random']]) {
      el(s, 'path', { d: 'M' + v.map((y, k) => X(k) + ' ' + Y(y)).join('L'), fill: 'none', stroke: c, 'stroke-width': 2.5 });
      v.forEach((y, k) => { const d = el(s, 'circle', { cx: X(k), cy: Y(y), r: 6, fill: 'transparent' }); el(d, 'title', {}, t + ', ' + k + ' removed: ' + y + '% lost'); });
      el(s, 'text', { x: 287, y: Y(v[20]) + 4, 'font-size': 12, 'font-weight': 700, fill: '#d3d9e4' }, t);
    }
  })();

  watch(document.querySelector('#brain .steps'), s => { mode = s; sel = over = -1; gone = new Set(s === 'lose' ? SF : []); show(); });
})();
