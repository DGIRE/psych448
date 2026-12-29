/**
 * PSYCH 448 — renders the regions, tracts and networks pages from
 * data/atlas/index.json, so the pages and the 3D viewer never disagree.
 */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = id => document.getElementById(id);
const put = (id, v) => { const n = el(id); if (n) n.textContent = v; };
const VIEW = 'brain.html';

function dl(pairs) {
  const rows = pairs.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  return rows ? `<dl>${rows}</dl>` : '';
}

/** Group the left/right halves of one thing back together. */
function pairUp(list, keyOf) {
  const m = new Map();
  for (const x of list) {
    const k = keyOf(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

function openRow(ids, label = 'Open in 3D') {
  const both = ids.map(x => x.id).join(',');
  const kind = ids[0].kind;
  let h = `<a class="open-link" href="${VIEW}?${kind}=${encodeURIComponent(both)}">${label} &rarr;</a>`;
  if (ids.length > 1) for (const x of ids) {
    const s = x.side === 'left' ? 'L' : x.side === 'right' ? 'R' : '·';
    h += `<a class="side-link" href="${VIEW}?${kind}=${encodeURIComponent(x.id)}" title="${esc(x.name)} ${s}">${s}</a>`;
  }
  return `<div class="open">${h}</div>`;
}

function regionsPage(ix) {
  const groups = new Map();
  for (const [, parts] of pairUp(ix.regions, r => (r.ba ? 'ba' + r.ba : r.id.replace(/-[lr]$/, '')))) {
    const a = parts[0];
    (groups.get(a.group) || groups.set(a.group, []).get(a.group)).push(parts);
  }
  const order = ['Prefrontal', 'Inferior frontal', 'Orbitofrontal', 'Motor', 'Cingulate', 'Insula',
                 'Parietal', 'Temporal', 'Occipital', 'Basal ganglia', 'Thalamus', 'Limbic'];
  const names = [...groups.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));

  el('chips').innerHTML = ['All', ...names]
    .map((g, i) => `<button class="chip" data-g="${esc(g)}" aria-pressed="${i === 0}">${esc(g)}</button>`).join('');

  const card = parts => {
    const a = parts[0], d = a.desc || {};
    const ids = parts.map(p => ({ id: p.id, side: p.side, name: p.name, kind: 'region' }));
    const vol = parts.map(p => p.mm3).filter(Boolean);
    return `<article class="item" data-g="${esc(a.group)}">
      <div class="top"><span class="swatch" style="background:${esc(a.color)}"></span>
        <h3>${esc(a.name)}</h3>
        <span class="code">${a.ba ? 'BA ' + a.ba : esc(a.group)}</span></div>
      ${d.aka ? `<p>${esc(d.aka)}</p>` : ''}
      ${d.function ? `<p>${esc(d.function)}</p>` : ''}
      ${dl([['Networks', d.networks], ['Tracts', d.tracts],
            ['Volume', vol.length ? vol.map(v => v.toLocaleString()).join(' / ') + ' mm³' : ''],
            ['Center', parts.map(p => '(' + p.center.join(', ') + ')').join('  ')],
            ['Source', a.source]])}
      ${openRow(ids)}</article>`;
  };
  el('items').innerHTML = names.flatMap(g => groups.get(g)
    .sort((x, y) => (x[0].ba || 999) - (y[0].ba || 999) || x[0].name.localeCompare(y[0].name))
    .map(card)).join('');

  el('chips').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    for (const c of el('chips').children) c.setAttribute('aria-pressed', String(c === b));
    const g = b.dataset.g;
    for (const it of el('items').children) it.style.display = (g === 'All' || it.dataset.g === g) ? '' : 'none';
  });
  put('n-regions', ix.regions.length);
  put('n-areas', new Set(ix.regions.filter(r => r.ba).map(r => r.ba)).size);
}

function tractsPage(ix) {
  const html = [];
  for (const [tid, parts] of pairUp(ix.tracts, t => t.tract)) {
    const a = parts[0], d = a.desc || ix.tract_info[tid] || {};
    const ids = parts.map(p => ({ id: p.id, side: p.side, name: p.name, kind: 'tract' }));
    html.push(`<article class="item">
      <div class="top"><span class="swatch" style="background:${esc(a.color)}"></span>
        <h3>${esc(d.name || a.name)}</h3><span class="code">${esc(tid.toUpperCase())}</span></div>
      ${d.function ? `<p>${esc(d.function)}</p>` : ''}
      ${dl([['Networks', d.networks], ['Frontal end', d.frontal], ['Other end', d.other],
            ['Drawn as', a.render === 'lines' ? 'Streamlines' : 'Mask surface'],
            ['Streamlines', a.render === 'lines'
                ? parts.map(p => p.streamlines.toLocaleString()).join(' / ') : null],
            ['Where they come from', a.source]])}
      ${openRow(ids)}</article>`);
  }
  el('items').innerHTML = html.join('');
  put('n-tracts', new Set(ix.tracts.map(t => t.tract)).size);
  put('n-bundles', Object.keys(ix.bundles).length);
  el('bundle-rows').innerHTML = Object.values(ix.bundles).map(b => `<tr>
      <td><b>${esc(b.id)}</b></td><td>${b.source_streamlines.toLocaleString()}</td>
      <td>${b.streamlines.toLocaleString()}</td><td>${b.points.toLocaleString()}</td>
      <td>${b.kb} KB</td>
      <td><a class="open-link" href="${VIEW}?bundle=${encodeURIComponent(b.id)}">Open &rarr;</a></td>
    </tr>`).join('');
}

function networksPage(ix) {
  const byId = Object.fromEntries(ix.regions.map(r => [r.id, r]));
  const tinfo = ix.tract_info || {};
  el('items').innerHTML = ix.networks.map(n => {
    const members = [...pairUp(n.regions.map(id => byId[id]).filter(Boolean),
                               r => (r.ba ? 'ba' + r.ba : r.id.replace(/-[lr]$/, '')))];
    const chips = members.map(([, parts]) => {
      const a = parts[0];
      return `<a class="side-link" href="${VIEW}?region=${encodeURIComponent(parts.map(p => p.id).join(','))}"
        title="${esc(a.name)}">${a.ba ? 'BA ' + a.ba : esc(a.name)}</a>`;
    }).join(' ');
    const tchips = n.tracts.map(t => `<a class="side-link"
        href="${VIEW}?tract=${encodeURIComponent(t + '-l,' + t + '-r')}"
        title="${esc((tinfo[t] || {}).name || t)}">${esc((tinfo[t] || {}).name || t)}</a>`).join(' ');
    return `<article class="item">
      <div class="top"><span class="swatch" style="background:${esc(n.color)}"></span>
        <h3>${esc(n.name)}</h3><span class="code">${n.regions.length} regions</span></div>
      ${n.function ? `<p>${esc(n.function)}</p>` : ''}
      ${dl([['Frontal', n.frontal], ['Outside frontal', n.outside], ['Tracts', n.tract_text]])}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${chips}</div>
      ${tchips ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${tchips}</div>` : ''}
      <div class="open"><a class="open-link" href="${VIEW}?network=${encodeURIComponent(n.id)}">Open the whole network &rarr;</a>
        <a class="side-link" href="${VIEW}?bundle=${encodeURIComponent(n.bundle)}">Streamlines only</a></div>
    </article>`;
  }).join('');
  put('n-networks', ix.networks.length);
}

(async function () {
  try {
    const ix = await (await fetch('data/atlas/index.json')).json();
    const page = document.body.dataset.page;
    if (page === 'regions') regionsPage(ix);
    else if (page === 'tracts') tractsPage(ix);
    else if (page === 'networks') networksPage(ix);
    else if (page === 'atlas') {
      put('n-regions', ix.regions.length);
      put('n-areas', new Set(ix.regions.filter(r => r.ba).map(r => r.ba)).size);
      put('n-tracts', new Set(ix.tracts.map(t => t.tract)).size);
      put('n-networks', ix.networks.length);
      put('n-bundles', Object.keys(ix.bundles).length);
      put('n-lines', Object.values(ix.bundles).reduce((a, b) => a + b.streamlines, 0).toLocaleString());
    }
  } catch (e) {
    const msg = document.createElement('p');
    msg.className = 'note';
    msg.textContent = 'The atlas index could not be loaded: ' + e.message;
    (el('items') || document.querySelector('.page-head .wrap') || document.body).appendChild(msg);
  }
})();
