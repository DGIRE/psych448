/**
 * PSYCH 448 — the brain graph, shared by the 3D viewer and the graph theory page.
 *
 * data/atlas/graph.json holds the 82 regions and 492 links used in Lecture 11,
 * with every measure worked out ahead of time. This file says what each measure
 * is called, and how it turns into a size (0 to 1) and a color.
 */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function ramp(stops) {
  const s = stops.map(([t, h]) => [t, hex(h)]);
  return v => {
    v = clamp(v, 0, 1);
    for (let k = 1; k < s.length; k++) if (v <= s[k][0]) {
      const f = (v - s[k - 1][0]) / (s[k][0] - s[k - 1][0]);
      return '#' + s[k][1].map((c, i) => Math.round(s[k - 1][1][i] * (1 - f) + c * f).toString(16).padStart(2, '0')).join('');
    }
  };
}
/** The lecture's own scale: orange is low, red is middle, white is the most. */
const HOT = [[0, '#ffa500'], [.45, '#ff3b1f'], [.8, '#ffbeb4'], [1, '#ffffff']];
const COOL = [[0, '#2b4478'], [.5, '#4f8fe0'], [1, '#d3ecff']];
export const hot = ramp(HOT), cool = ramp(COOL);
const css = st => 'linear-gradient(90deg,' + st.map(([t, c]) => c + ' ' + t * 100 + '%').join(',') + ')';
export const HOT_CSS = css(HOT), COOL_CSS = css(COOL);

export const C = { plain: '#9db7e8', edge: '#5f7fc0', dim: '#4a566e', gold: '#ffd36b', red: '#ff6a55', yellow: '#ffe04a', frontal: '#ff6a55', rest: '#7389b3' };
export const GROUPS = [['Left side', '#3f74e8'], ['Midline', '#c99210'], ['Right front', '#12a596'], ['Right back', '#b0489a']];

const pct = v => (100 * v + 1e-9).toFixed(v < .0995 ? 1 : 0) + '%';
/** Node measures. `v` gives the raw value, `show` prints it. */
export const NODE = {
  degree:      { label: 'Degree',       say: 'links',                          v: n => n.degree,      show: v => v },
  betweenness: { label: 'Betweenness',  say: 'of shortest routes pass through', v: n => n.betweenness, show: pct },
  closeness:   { label: 'Closeness',    say: 'steps away on average',          v: n => n.closeness,   show: v => (1 / v).toFixed(1) },
  clustering:  { label: 'Clustering',   say: 'of its neighbors are linked',    v: n => n.clustering,  show: pct },
  mixing:      { label: 'Group mixing', say: 'spread across groups (0 to 1)',  v: n => n.mixing,      show: v => v.toFixed(2) },
};
export const NODE_KIND = {
  group:   { label: 'Group',        key: GROUPS,                                                   c: n => GROUPS[n.group][1] },
  hub:     { label: 'Hub type',     key: [['Connector', C.red], ['Provincial', C.yellow], ['Other', C.rest]], c: n => n.hub === 'connector' ? C.red : n.hub === 'provincial' ? C.yellow : C.rest },
  club:    { label: 'Rich club',    key: [['Member', C.gold], ['Other', C.rest]],                  c: n => n.club ? C.gold : C.rest },
  frontal: { label: 'Frontal lobe', key: [['Frontal', C.frontal], ['Other', C.rest]],              c: n => n.lobe === 'F' ? C.frontal : C.rest },
};
/** Edge measures. An edge is [a, b, strength, betweenness]. */
export const EDGE = {
  strength:    { label: 'Strength',    v: e => e[2] },
  betweenness: { label: 'Betweenness', v: e => e[3] },
};
export const EDGE_KIND = {
  mixing: { label: 'Groups', key: [['Same group', '#4565a5'], ['Between groups', '#ff9d7a']], c: (e, N) => N[e[0]].group === N[e[1]].group ? '#4565a5' : '#ff9d7a' },
  club:   { label: 'Rich club',         key: [['Member to member', C.gold], ['Other', '#4565a5']],       c: (e, N) => N[e[0]].club && N[e[1]].club ? C.gold : '#4565a5' },
};
export const SHOW = {
  all:     { label: 'All 492 edges',    f: () => true },
  strong:  { label: 'Strongest 100',    f: (e, N, G) => e[2] >= G.top100 },
  club:    { label: 'Rich club only',   f: (e, N) => N[e[0]].club && N[e[1]].club },
  frontal: { label: 'Frontal edges',    f: (e, N) => N[e[0]].lobe === 'F' || N[e[1]].lobe === 'F' },
  none:    { label: 'Nodes only',       f: () => false },
};

/** Stretch a list of values to 0..1. */
export function unit(vals) {
  const lo = Math.min(...vals), hi = Math.max(...vals), d = hi - lo || 1;
  return vals.map(v => (v - lo) / d);
}

let cache = null;
export function loadGraph() {
  return cache ||= fetch('data/atlas/graph.json', { cache: 'no-cache' }).then(r => {
    if (!r.ok) throw new Error('graph.json: HTTP ' + r.status);
    return r.json();
  }).then(G => {
    G.nodes.forEach((n, i) => { n.i = i; n.full = (n.side === 'L' ? 'Left ' : 'Right ') + n.name.toLowerCase(); n.links = []; });
    for (const e of G.edges) { G.nodes[e[0]].links.push(e[1]); G.nodes[e[1]].links.push(e[0]); }
    G.top100 = G.edges.map(e => e[2]).sort((a, b) => b - a)[99];
    return G;
  }).catch(e => { cache = null; throw e; });
}

/* ------------------------------------------------ the arithmetic, done live */
/** Steps from one node to every other (Infinity when there is no route). */
export function steps(adj, s, gone) {
  const d = adj.map(() => Infinity), q = [s]; d[s] = 0;
  for (let h = 0; h < q.length; h++) for (const w of adj[q[h]])
    if (d[w] === Infinity && !(gone && gone.has(w))) { d[w] = d[q[h]] + 1; q.push(w); }
  return d;
}
/** Global efficiency: the average of 1/steps over every pair. Lost nodes count as zero. */
export function efficiency(adj, gone = new Set()) {
  let t = 0; const n = adj.length;
  for (let s = 0; s < n; s++) if (!gone.has(s)) { const d = steps(adj, s, gone); for (let i = 0; i < n; i++) if (i !== s && d[i] < Infinity) t += 1 / d[i]; }
  return t / (n * (n - 1));
}
/** For one pair, the share of its shortest routes that uses each node in between. */
export function routeShare(adj, a, b) {
  const count = s => {
    const d = steps(adj, s), c = adj.map(() => 0); c[s] = 1;
    for (const v of adj.map((_, i) => i).filter(i => d[i] < Infinity).sort((x, y) => d[x] - d[y]))
      for (const w of adj[v]) if (d[w] === d[v] + 1) c[w] += c[v];
    return [d, c];
  };
  const [da, ca] = count(a), [db, cb] = count(b), out = new Map();
  for (let v = 0; v < adj.length; v++) if (v !== a && v !== b && da[v] + db[v] === da[b]) out.set(v, ca[v] * cb[v] / ca[b]);
  return out;
}
/** One shortest route, as a list of nodes. */
export function route(adj, a, b) {
  const d = steps(adj, b); if (d[a] === Infinity) return [];
  const p = [a]; while (p[p.length - 1] !== b) { const v = p[p.length - 1]; p.push(adj[v].find(w => d[w] === d[v] - 1)); }
  return p;
}
