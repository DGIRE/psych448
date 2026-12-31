/**
 * PSYCH 448 — atlas layer for the 3D viewer.
 *
 * Loads Brodmann regions, named white matter tracts and whole-network
 * streamline bundles, all in the same MNI millimetre frame as the brain.
 *
 *   regions  data/atlas/regions/<id>.mesh.gz   packed mesh, as the shells
 *   tracts   data/atlas/tracts/<id>.lines.gz   streamlines, in the tract's own color
 *            data/atlas/tracts/<id>.mesh.gz    a tract with no streamlines, as a mask surface
 *   bundles  data/atlas/bundles/<id>.lines.gz  polylines, direction-colored
 *   lesions  data/atlas/lesions/<id>.*.gz      the lesion example, and the streamlines it severs
 *
 * index.json gives each tract a `render` of "lines" or "mesh"; see linesGeometry().
 */
import * as THREE from '../vendor/three-0.160.1/three.module.min.js';

const BASE = 'data/atlas/';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

async function bytes(path) {
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(path + ': HTTP ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(
    new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Packed mesh -> geometry. Same layout as the brain, head and skull shells. */
function meshGeometry(b, nv, nf, scale, origin) {
  const np = nv * 3, nt = nf * 3, pos = new Float32Array(np), idx = new Uint32Array(nt), t0 = np * 2;
  for (let c = 0; c < 3; c++) {
    let q = 0;
    for (let i = 0; i < nv; i++) {
      const k = c * nv + i;
      q += (b[k] | (b[np + k] << 8)) << 16 >> 16;
      pos[i * 3 + c] = q * scale + origin[c];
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

/**
 * Streamlines -> line segments.
 *   uint32 count, uint32 points, uint16 points-per-line,
 *   then three int16 planes, delta-coded within each line, at `scale` mm.
 * Colored the way diffusion images normally are: red left-right,
 * green front-back, blue up-down.
 */
function linesGeometry(b, scale) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ns = dv.getUint32(0, true), npt = dv.getUint32(4, true);
  const cnt = new Uint16Array(ns);
  for (let i = 0; i < ns; i++) cnt[i] = dv.getUint16(8 + i * 2, true);
  const base = 8 + ns * 2, pos = new Float32Array(npt * 3);
  for (let c = 0; c < 3; c++) {
    const o = base + c * npt * 2;
    let k = 0;
    for (let s = 0; s < ns; s++) {
      const n = cnt[s];
      let v = dv.getInt16(o + k * 2, true);
      pos[k * 3 + c] = v * scale;
      for (let j = 1; j < n; j++) {
        v += dv.getInt16(o + (k + j) * 2, true);
        pos[(k + j) * 3 + c] = v * scale;
      }
      k += n;
    }
  }
  let nseg = 0;
  for (let i = 0; i < ns; i++) nseg += cnt[i] - 1;
  const idx = new Uint32Array(nseg * 2), col = new Float32Array(npt * 3);
  let p = 0, q = 0;
  for (let s = 0; s < ns; s++) {
    const n = cnt[s];
    for (let j = 0; j < n; j++) {
      const a = p + Math.max(0, j - 1), c2 = p + Math.min(n - 1, j + 1);
      const dx = pos[c2 * 3] - pos[a * 3], dy = pos[c2 * 3 + 1] - pos[a * 3 + 1], dz = pos[c2 * 3 + 2] - pos[a * 3 + 2];
      const L = Math.hypot(dx, dy, dz) || 1;
      col[(p + j) * 3] = 0.25 + 0.75 * Math.abs(dx) / L;
      col[(p + j) * 3 + 1] = 0.25 + 0.75 * Math.abs(dy) / L;
      col[(p + j) * 3 + 2] = 0.25 + 0.75 * Math.abs(dz) / L;
      if (j < n - 1) { idx[q++] = p + j; idx[q++] = p + j + 1; }
    }
    p += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** A short label that still says which side it is. */
function label(kind, meta, id) {
  const side = meta.side === 'left' ? ' L' : meta.side === 'right' ? ' R' : '';
  if (kind === 'region' && meta.ba) return 'BA ' + meta.ba + side + ' \u00b7 ' + meta.name;
  if (kind === 'bundle') return (meta.id || id) + ' streamlines';
  return (meta.name || id) + (side ? ' (' + side.trim() + ')' : '');
}

export function createAtlas(ctx) {
  const { root, invalidate, status, onChange } = ctx;
  let index = null;
  const shown = new Map();                       // key -> { kind, id, meta, obj, opacity }
  const cache = new Map();

  const load = (path, make) => {
    if (!cache.has(path)) cache.set(path, bytes(path).then(make).catch(e => { cache.delete(path); throw e; }));
    return cache.get(path);
  };

  async function ready() {
    if (!index) {
      index = await (await fetch(BASE + 'index.json', { cache: 'no-cache' })).json();
      index.byRegion = Object.fromEntries(index.regions.map(r => [r.id, r]));
      index.byTract = Object.fromEntries(index.tracts.map(t => [t.id, t]));
      index.byNetwork = Object.fromEntries(index.networks.map(n => [n.id, n]));
      index.byLesion = Object.fromEntries((index.lesions || []).map(l => [l.id, l]));
    }
    return index;
  }

  /* Everything the atlas adds shares one renderOrder and writes depth unless it is
     nearly see-through. That is what makes occlusion follow the geometry: with
     depth writing off, draw order alone decides, and a streamline in front of a
     region would still be painted over by it. ATLAS_ORDER sits above the head
     shells so the atlas stays visible inside the glass brain. */
  const ATLAS_ORDER = 5;
  const GLASS = 0.35;                       // at or below this an item lets things through
  const writesDepth = op => op > GLASS;

  function surfaceMaterial(color, opacity) {
    return new THREE.MeshPhongMaterial({
      color: new THREE.Color(color), shininess: 18, specular: 0x222222,
      side: THREE.DoubleSide, transparent: true, opacity,
      depthWrite: writesDepth(opacity),
    });
  }

  async function add(kind, id, opts = {}) {
    await ready();
    if (kind === 'bundle' && !index.bundles[id]) {     // accept ?bundle=cen as well as ?bundle=CEN
      const hit = Object.keys(index.bundles).find(k => k.toLowerCase() === String(id).toLowerCase());
      if (hit) id = hit;
    }
    const key = kind + ':' + id;
    if (shown.has(key)) return shown.get(key);
    let obj, meta, opacity;
    if (kind === 'region' || kind === 'tract' || kind === 'lesion') {
      meta = kind === 'region' ? index.byRegion[id] : kind === 'tract' ? index.byTract[id] : index.byLesion[id];
      if (!meta) throw new Error('unknown ' + kind + ' "' + id + '"');
      if (meta.render === 'lines') {
        // a named tract carries its own color so several can be told apart;
        // whole-network bundles stay direction-colored.
        opacity = opts.opacity ?? 0.7;
        const g = await load(`${kind}s/${id}.lines.gz`, b => linesGeometry(b, index.lineScale));
        obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
          color: new THREE.Color(opts.color || meta.color), transparent: true, opacity,
          depthWrite: writesDepth(opacity),
        }));
        obj.renderOrder = ATLAS_ORDER;
      } else {
        opacity = opts.opacity ?? (kind === 'tract' ? 0.78 : 0.92);
        const g = await load(`${kind}s/${id}.mesh.gz`,
          b => meshGeometry(b, meta.vertices, meta.triangles, index.meshScale, index.meshOrigin));
        obj = new THREE.Mesh(g, surfaceMaterial(opts.color || meta.color, opacity));
        obj.renderOrder = ATLAS_ORDER;
      }
    } else {
      meta = index.bundles[id];
      if (!meta) throw new Error('unknown bundle "' + id + '"');
      opacity = opts.opacity ?? 0.5;
      const g = await load(`bundles/${id}.lines.gz`, b => linesGeometry(b, index.lineScale));
      obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity, depthWrite: writesDepth(opacity),
      }));
      obj.renderOrder = ATLAS_ORDER;
    }
    root.add(obj);
    const rec = { kind, id, meta, obj, opacity, name: label(kind, meta, id),
                  color: opts.color || meta.color || '#9fb6d8' };
    shown.set(key, rec);
    invalidate();
    onChange && onChange();
    return rec;
  }

  function recolor(key, color) {
    const r = shown.get(key);
    if (!r || !color) return;
    r.obj.material.color.set(color);
    r.color = color;
    invalidate();
    onChange && onChange();
  }

  function remove(key) {
    const r = shown.get(key);
    if (!r) return;
    root.remove(r.obj);
    r.obj.material.dispose();
    shown.delete(key);
    invalidate();
    onChange && onChange();
  }

  function setOpacity(key, v) {
    const r = shown.get(key);
    if (!r) return;
    r.opacity = clamp(v, 0, 1);
    r.obj.material.opacity = r.opacity;
    r.obj.visible = r.opacity > 0.004;
    const solid = writesDepth(r.opacity);   // lines too: a faded tract stops hiding what is behind it
    if (r.obj.material.depthWrite !== solid) { r.obj.material.depthWrite = solid; r.obj.material.needsUpdate = true; }
    invalidate();
    onChange && onChange();
  }

  function clear() {
    for (const k of [...shown.keys()]) remove(k);
  }

  /** Everything a network is made of: its regions, its named tracts, its bundle. */
  async function addNetwork(nid, opts = {}) {
    await ready();
    const n = index.byNetwork[nid];
    if (!n) throw new Error('unknown network "' + nid + '"');
    status && status('Loading the ' + n.name + '…');
    const jobs = [];
    for (const rid of n.regions) jobs.push(add('region', rid, { opacity: 0.9 }));
    if (opts.tracts !== false) for (const t of n.tracts) {
      // a network may list a tract by its full id (atr-l) or by its base name (atr)
      if (index.byTract[t]) jobs.push(add('tract', t, { opacity: 0.55 }));
      else for (const s of ['l', 'r'])
        if (index.byTract[t + '-' + s]) jobs.push(add('tract', t + '-' + s, { opacity: 0.55 }));
    }
    if (opts.bundle !== false && n.bundle && (index.bundles || {})[n.bundle])
      jobs.push(add('bundle', n.bundle, { opacity: 0.5 }));
    const out = await Promise.allSettled(jobs);
    const bad = out.filter(o => o.status === 'rejected');
    status && status(bad.length ? bad.length + ' part(s) of the network did not load' : '');
    return n;
  }

  /**
   * A lesion with everything it touches: the areas it removes tissue from and every tract it
   * cuts, all red, listed under `hits` in index.json. The areas are glass so the lesion stays
   * visible inside them. Returns an undo, which also gives earlier items their color back.
   */
  const HIT = { region: { color: '#d81f26', opacity: 0.3 }, line: { color: '#ff3a30', opacity: 0.55 } };
  async function addImpact(id) {
    await ready();
    const L = index.byLesion[id];
    if (!L) throw new Error('unknown lesion "' + id + '"');
    status && status('Loading the lesion and what it touches\u2026');
    const mine = [], before = [];
    const jobs = ['lesion:' + id, ...(L.hits || [])].map(async key => {
      const [kind, item] = key.split(':'), look = kind === 'region' ? HIT.region : HIT.line;
      const old = shown.get(key);
      if (key === 'lesion:' + id) { if (!old) { mine.push(key); await add(kind, item); } return; }
      if (old) { before.push([key, old.color, old.opacity]); recolor(key, look.color); setOpacity(key, look.opacity); return; }
      mine.push(key);
      await add(kind, item, look);
    });
    const bad = (await Promise.allSettled(jobs)).filter(o => o.status === 'rejected');
    status && status(bad.length ? bad.length + ' part(s) of the lesion view did not load' : '');
    return () => {
      for (const k of mine) remove(k);
      for (const [k, c, o] of before) { recolor(k, c); setOpacity(k, o); }
    };
  }

  return { ready, add, addImpact, remove, setOpacity, clear, addNetwork, shown, get index() { return index; } };
}
