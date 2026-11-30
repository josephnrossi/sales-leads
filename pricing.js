/* Gilman Sales Leads v4: Pricing tab. Reads same-origin pricing-data.json (a separate file; sales-leads-data.json is untouched).
   Public online prices only, each re-checked on its page. Cost ladders and freight are ESTIMATES. Freight is never added into product prices.
   Offline copy: IndexedDB sales-leads-app / meta / 'pricing-cache' (additive, never deleted). */
(() => {
  const FILE = 'pricing-data.json', LS = 'slaPricingAssume', LSF = 'slaPricingFreight';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
  const money = (v, d = 2) => v == null || !isFinite(v) ? '—' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = v => v == null ? '' : (v > 0 ? '+' : '') + v + '%';
  const med = a => { a = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const VIEWS = [['compare', 'Side by side'], ['alt', 'No direct competitor'], ['ladder', 'Cost ladder'], ['freight', 'Freight by region'], ['sources', 'Sources']];
  let D = null, offline = false, loading = null;
  const st = { seg: 'all', cat: 'all', gauge: 'all', size: 'all', color: 'all', view: 'compare', unver: false, filters: false };
  const A = () => { const base = {}; Object.entries(D.assumptions).forEach(([k, v]) => base[k] = v.value); try { return Object.assign(base, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return base; } };
  const F = () => { const p = D.freight.pallet, base = { sheets: p.sheets, lb: p.lb_per_sheet, wf: D.freight.weight_factor.value, size: p.w + 'x' + p.h, lift: false, resi: false };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(LSF) || '{}')); } catch (e) { return base; } };
  const save = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { /* private mode */ } };

  /* ---------- load (network first, then IndexedDB copy) ---------- */
  function idb() { return new Promise((res, rej) => { const r = indexedDB.open('sales-leads-app', 1);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' }); if (!db.objectStoreNames.contains('news')) db.createObjectStore('news', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  async function snap(payload) { try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction('meta', 'readwrite'); t.objectStore('meta').put({ id: 'pricing-cache', payload, fetchedAt: new Date().toISOString() }); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { /* ignore */ } }
  async function unsnap() { try { const db = await idb(); return await new Promise(res => { const q = db.transaction('meta').objectStore('meta').get('pricing-cache'); q.onsuccess = () => res(q.result && q.result.payload); q.onerror = () => res(null); }); } catch (e) { return null; } }
  function load() {
    if (loading) return loading;
    loading = (async () => {
      try { const r = await fetch(FILE + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const d = await r.json(); if (!d || d.schema !== 'gilman-pricing/1') throw new Error('bad schema'); D = d; offline = false; snap(d);
      } catch (e) { const s = await unsnap(); if (s) { D = s; offline = true; } }
      loading = null; render();
    })();
    return loading;
  }

  /* ---------- filtering ---------- */
  const catById = id => D.categories.find(c => c.id === id);
  const segName = id => (D.segments.find(s => s.id === id) || {}).name || id;
  const cats = () => D.categories.filter(c => (st.cat === 'all' || c.id === st.cat) && (st.seg === 'all' || (D.points.find(p => p.cat === c.id) || { segments: [] }).segments.includes(st.seg) || catSegs(c.id).includes(st.seg)));
  const catSegs = id => { const p = D.points.find(x => x.cat === id); return p ? p.segments : []; };
  const passSpec = p => (st.gauge === 'all' || p.gauge === st.gauge) && (st.size === 'all' || p.size === st.size) && (st.color === 'all' || p.color === st.color);
  const pts = (cat, all) => D.points.filter(p => p.cat === cat && passSpec(p) && (all || st.unver || p.verified));
  const packCls = p => p.pack === 1 ? 'single' : 'case';
  const specKey = p => p.gauge + '|' + p.size + '|' + p.color + '|' + packCls(p);
  const gaugeSort = g => { const x = { '.015': .015, '.020': .02, '.030': .03, '.040': .04, '.060': .06, '.080': .08, '1/8': .125, '3/16': .1875, '1/4': .25, '6mm': .236, '3/8': .375, '1/2': .5, '3/4': .75, '1': 1 }[g]; return x == null ? 9 : x; };
  const sizeSort = s => { const m = /^(\d+)x(\d+)$/.exec(s); return m ? m[1] * m[2] : 1e9; };
  const verBadge = p => p.verified ? `<details class="pvd"><summary class="pv pv-ok" title="${esc(p.evidence)}">✓ Verified <small>${esc(p.verified_on.slice(5).replace('-', '/'))}</small></summary><span class="sub">Matched on the page: ${esc(p.evidence)}</span></details>` : `<span class="pv pv-no" title="${esc(p.check)}">Unverified</span>`;
  const src = (u, l = 'Source ↗') => safeUrl(u) ? `<a class="src" href="${esc(u)}" target="_blank" rel="noopener">${l}</a>` : '';
  const fmtSize = s => s === 'n/a' ? '—' : s.replace('x', '×');
  const gauge = g => g === 'n/a' ? '—' : /^\./.test(g) || /mm$/.test(g) ? g : g + '″';

  /* ---------- pieces ---------- */
  function head() {
    const c = D.counts;
    return `<div class="pr-head"><div><h2>Competitive pricing <span class="vbadge">v4</span></h2>
      <p class="fine">Gilman vs. competitors and alternatives by category, segment, gauge, size and color. Public prices fetched ${esc(D.generated)}; every price re-checked on its page.</p></div></div>
      <dl class="kv pr-kv"><div><dt>Verified prices</dt><dd>${c.verified}<small>/${c.points}</small></dd></div><div><dt>Sources</dt><dd>${c.sources_verified}<small>/${c.sources}</small></dd></div><div><dt>Categories</dt><dd>${D.categories.length}</dd></div></dl>
      ${offline ? '<p class="fine pr-off">Showing the last saved pricing copy (offline).</p>' : ''}`;
  }
  function controls() {
    const all = D.points.filter(p => st.cat === 'all' || p.cat === st.cat);
    const uniq = (f, sorter) => [...new Set(all.map(f))].filter(v => v && v !== 'n/a' && v !== '?').sort((a, b) => sorter ? sorter(a) - sorter(b) : String(a).localeCompare(b));
    const opt = (vals, cur, lab, fmt = v => v) => `<option value="all">${lab}</option>` + vals.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(fmt(v))}</option>`).join('');
    const n = (st.gauge !== 'all') + (st.size !== 'all') + (st.color !== 'all') + (st.cat !== 'all') + st.unver;
    return `<div class="seg chips" id="prSeg" aria-label="Market segment">${[['all', 'All segments'], ...D.segments.map(s => [s.id, s.name])].map(([k, l]) => `<button type="button" data-seg="${k}" class="${st.seg === k ? 'on' : ''}" aria-pressed="${st.seg === k}">${esc(l)}</button>`).join('')}</div>
      <div class="seg chips pr-views" id="prView" role="tablist" aria-label="Pricing view">${VIEWS.map(([k, l]) => `<button type="button" role="tab" data-view="${k}" class="${st.view === k ? 'on' : ''}" aria-selected="${st.view === k}">${l}</button>`).join('')}</div>
      <div class="countrow"><button type="button" class="btn" id="prFBtn" aria-expanded="${st.filters}">Gauge · Size · Color${n ? ` <b>· ${n}</b>` : ''}</button>${n ? '<button type="button" class="lnk" id="prReset">Reset</button>' : ''}</div>
      <div class="filters" id="prFilters" ${st.filters ? '' : 'hidden'}>
        <label>Category<select id="prCat">${opt(D.categories.map(c => c.id), st.cat, 'All categories', id => catById(id).name)}</select></label>
        <label>Gauge<select id="prGauge">${opt(uniq(p => p.gauge, gaugeSort), st.gauge, 'All gauges', gauge)}</select></label>
        <label>Sheet size<select id="prSize">${opt(uniq(p => p.size, sizeSort), st.size, 'All sizes', fmtSize)}</select></label>
        <label>Color<select id="prColor">${opt(uniq(p => p.color), st.color, 'All colors')}</select></label>
        <button type="button" class="btn ${st.unver ? 'on' : ''}" id="prUnver" aria-pressed="${st.unver}">Show unverified</button>
      </div>`;
  }
  // like-for-like median for the current gauge/size/color filters (verified pairs only)
  const lfl = id => { const f = D.findings[id] || {}; const pid = x => D.points.find(p => p.id === x);
    const L = (f.like_for_like || []).filter(l => passSpec(pid(l.gilman)) && passSpec(pid(l.comp))).map(l => l.diff_pct);
    return L.length ? Math.round(med(L)) : null; };
  function segSnapshot() {
    if (st.seg === 'all' || st.view !== 'compare') return '';
    const rows = cats().map(c => { const m = lfl(c.id); return `<li><b>${esc(c.gilman)}</b> <span class="sub">${esc(c.name)}</span>${m != null ? `<span class="dl ${m <= 0 ? 'dl-g' : 'dl-r'}">${pct(m)} vs like-for-like</span>` : '<span class="dl">no like-for-like match</span>'}</li>`; }).join('');
    return `<section class="pr-card pr-snap"><h3>${esc(segName(st.seg))}: where Gilman stands</h3><ul class="snap">${rows}</ul><p class="fine">Median Gilman $/sq ft gap vs. the same gauge, size, color and pack type (single vs case), for the filters you picked. Negative = Gilman costs less.</p></section>`;
  }
  function compareCard(c) {
    const P = pts(c.id).sort((a, b) => gaugeSort(a.gauge) - gaugeSort(b.gauge) || sizeSort(a.size) - sizeSort(b.size) || a.color.localeCompare(b.color) || (packCls(a) > packCls(b) ? 1 : -1) || b.gilman - a.gilman || (a.per_sqft || 0) - (b.per_sqft || 0));
    const gil = {}; P.filter(p => p.gilman && p.verified).forEach(p => (gil[specKey(p)] = gil[specKey(p)] || []).push(p.per_sqft));
    const f = D.findings[c.id] || {};
    const sum = `<div class="pr-sum"><span><i>Gilman</i><b>${money(f.gilman_median_sqft)}</b>/sq ft · ${f.gilman_n || 0}</span><span><i>Competitors</i><b>${money(f.comp_median_sqft)}</b>/sq ft · ${f.comp_n || 0}</span>${lfl(c.id) != null ? `<span><i>Like-for-like</i><b class="${lfl(c.id) <= 0 ? 'g' : 'r'}">${pct(lfl(c.id))}</b></span>` : ''}</div>`;
    const rows = P.map(p => { const g = med(gil[specKey(p)] || []); const d = !p.gilman && g && p.per_sqft ? Math.round(100 * (g / p.per_sqft - 1)) : null;
      return `<tr class="${p.gilman ? 'gil' : ''}${p.verified ? '' : ' unv'}"><th scope="row"><b>${esc(p.brand)}</b> ${esc(p.product)}${p.gilman ? ' <span class="gtag">Gilman</span>' : ''}<span class="sub">${esc(p.seller)} · ${p.channel === 'retail' ? 'retail' : 'distributor'}</span></th>
        <td>${gauge(p.gauge)}</td><td>${fmtSize(p.size)}</td><td>${esc(p.color)}</td><td><b>${money(p.per_sqft)}</b></td>
        <td>${d == null ? (p.gilman ? '—' : '<span class="sub">no match</span>') : `<span class="dl ${d <= 0 ? 'dl-g' : 'dl-r'}">G ${pct(d)}</span>`}</td><td><b>${money(p.per_sheet)}</b></td><td>${money(p.price)}</td><td>${p.pack === 1 ? '1' : p.pack}</td><td>${verBadge(p)}${p.verified ? '' : `<span class="sub">${esc(p.check)}</span>`}</td><td>${src(p.url)}</td></tr>`; }).join('');
    return `<article class="pr-card" data-cat="${c.id}"><header><h3>${esc(c.name)}</h3><p class="fine"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.gilman)} ↗</a> · ${esc(c.spec)}</p>
      <div class="segtags">${catSegs(c.id).map(s => `<span>${esc(segName(s))}</span>`).join('')}</div></header>${sum}
      ${c.opp ? `<p class="pr-opp"><b>Finding:</b> ${esc(c.opp)}</p>` : ''}${c.gap ? `<p class="pr-gap">Missing: ${esc(c.gap)}</p>` : ''}
      ${P.length ? `<div class="tw" tabindex="0" role="region" aria-label="${esc(c.name)} price comparison"><table class="pt"><thead><tr><th scope="col">Product · seller</th><th>Gauge</th><th>Size</th><th>Color</th><th>$/sq ft</th><th title="Gilman $/sq ft vs this row, same gauge, size, color and pack type">vs Gilman</th><th>$/sheet</th><th>Price</th><th>Pack</th><th>Check</th><th>Link</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">No prices match these filters.</p>'}
      ${c.direct ? '' : `<p class="fine">${esc(c.alt_note || '')} <button type="button" class="lnk" data-goalt="${c.id}">See the side-by-side alternatives →</button></p>`}</article>`;
  }
  function altCard(id) {
    const c = catById(id), L = D.alternatives[id] || []; if (!c) return '';
    const byId = x => D.points.find(p => p.id === x);
    const rows = L.map(a => { const P = a.ids.map(byId).filter(p => p && (p.verified || st.unver));
      const sq = P.map(p => p.per_sqft).filter(Boolean), sh = P.map(p => p.per_sheet).filter(Boolean);
      const rng = v => v.length ? (Math.min(...v) === Math.max(...v) ? money(v[0]) : money(Math.min(...v)) + '–' + money(Math.max(...v))) : '—';
      const items = P.map(p => `<li>${esc(p.brand)} ${esc(p.product)} · ${gauge(p.gauge)} ${fmtSize(p.size)} ${esc(p.color)} · pack ${p.pack}: <b>${money(p.price)}</b> ${p.verified ? `<span class="pv pv-ok">✓ ${esc((p.verified_on || '').slice(5).replace('-', '/'))}</span>` : '<span class="pv pv-no">Unverified</span>'} ${src(p.url, 'Source ↗')}</li>`).join('');
      const g = /Gilman|ADHERE|Resilient ALIGN|MountCor Canvas/.test(a.option) && !/Bainbridge|Mixtiles|Command|Sintra|Gatorfoam|Blackcore|Fome-Cor|Self-adhesive/.test(a.option);
      return `<tr class="${g ? 'gil' : ''}"><th scope="row"><b>${esc(a.option)}</b><span class="sub">${esc(a.how)}</span></th><td>${rng(sh)}</td><td>${rng(sq)}</td><td class="pc">+ ${esc(a.pros)}</td><td class="pc">– ${esc(a.cons)}</td><td>${items ? `<details class="altd"><summary>${P.length} verified price${P.length > 1 ? 's' : ''} ▸</summary><ul class="alt-items">${items}</ul></details>` : '<span class="sub">No public price</span>'}</td></tr>`; }).join('');
    return `<article class="pr-card" data-alt="${id}"><header><h3>${esc(c.gilman)} — no direct competitor</h3><p class="fine">${esc(c.alt_note || '')}</p><div class="segtags">${catSegs(id).map(s => `<span>${esc(segName(s))}</span>`).join('')}</div></header>
      ${c.opp ? `<p class="pr-opp"><b>Opportunity:</b> ${esc(c.opp)}</p>` : ''}${c.gap ? `<p class="pr-gap">Missing: ${esc(c.gap)}</p>` : ''}
      <div class="tw" tabindex="0" role="region" aria-label="${esc(c.gilman)} alternatives"><table class="pt alt"><thead><tr><th scope="col">Option · how it's used</th><th>$/unit</th><th>$/sq ft</th><th>Pros</th><th>Cons</th><th>Verified prices</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="fine">$/unit = per sheet, tile, kit piece, pack or can as listed. Finished products (Mixtiles) include printing, so $/sq ft is not board-only.</p></article>`;
  }
  function ladder() {
    const a = A(), r = a.retail_gm / 100, dd = a.dist_gm / 100, m = a.mfg_gm / 100;
    const inp = k => { const s = D.assumptions[k]; return `<label class="as"><span>${esc(s.label)}</span><span class="asrow"><button type="button" class="ibtn" data-as="${k}" data-d="-1" aria-label="Lower">−</button><input type="number" inputmode="decimal" min="0" max="90" step="1" id="as-${k}" value="${a[k]}" aria-label="${esc(s.label)}"><button type="button" class="ibtn" data-as="${k}" data-d="1" aria-label="Raise">+</button></span>
      <span class="sub">${esc(s.why)}${s.low != null && s.sources.length ? ` Typical ${s.low}–${s.high}%.` : ''} ${s.sources.map(x => src(x.u, esc(x.t) + ' ↗')).join(' · ')}</span></label>`; };
    const step = p => { const e = p.per_sheet; const ret = p.channel === 'retail' ? e * (1 - r) : null; const dist = (ret != null ? ret : e) * (1 - dd); const mc = dist * (1 - m); const sf = p.w && p.h ? p.w * p.h / 144 : null;
      return { e, ret, dist, mc, dsf: sf ? dist / sf : null }; };
    const cards = cats().map(c => { const P = pts(c.id).filter(p => p.verified && p.per_sheet); if (!P.length) return '';
      const g = med(P.filter(p => p.gilman).map(p => step(p).dsf)), o = med(P.filter(p => !p.gilman).map(p => step(p).dsf));
      const rows = P.sort((x, y) => b(y) - b(x)).map(p => { const s = step(p); const w = v => v == null ? 0 : Math.max(3, Math.round(100 * v / s.e));
        return `<li class="${p.gilman ? 'gil' : ''}"><div class="ld-t"><b>${esc(p.brand)} ${esc(p.product)}</b><span class="sub">${gauge(p.gauge)} · ${fmtSize(p.size)} · ${esc(p.color)} · pack ${p.pack} · ${esc(p.seller)} (${p.channel})</span></div>
          <div class="ld"><span style="--w:100%"><i>${p.channel === 'retail' ? 'End-user price (retail)' : 'Listed price (distributor sell)'}</i><b>${money(s.e)}</b></span>${s.ret != null ? `<span style="--w:${w(s.ret)}%"><i>Retailer cost</i><b>${money(s.ret)}</b></span>` : ''}<span class="d" style="--w:${w(s.dist)}%"><i>Distributor cost = mfg price to distribution</i><b>${money(s.dist)}</b></span><span class="m" style="--w:${w(s.mc)}%"><i>Est. mfg cost of goods</i><b>${money(s.mc)}</b></span></div>
          <div class="ld-foot"><span class="sub">Est. mfg price to distribution: <b>${money(s.dsf, 3)}/sq ft</b></span>${verBadge(p)}${src(p.url, 'Source ↗')}</div></li>`; }).join('');
      function b(p) { return p.gilman ? 1 : 0; }
      return `<details class="pr-card ld-card" ${c === cats()[0] ? 'open' : ''}><summary><h3>${esc(c.name)}</h3><span class="sub">Est. mfg price to distribution, median: Gilman <b>${money(g, 3)}</b>/sq ft · competitors <b>${money(o, 3)}</b>/sq ft</span></summary><ul class="ldl">${rows}</ul></details>`; }).join('');
    return `<section class="pr-card"><h3>Back-calculated cost ladder <span class="est">ESTIMATE</span></h3>
      <p class="fine">Works back from each public price. Retail prices: end-user → retailer cost → distributor cost (= estimated manufacturer price to distribution) → estimated manufacturer cost. Distributor prices skip the retail step. Freight is not included. Change the margins to match what you know; they are saved on this device.</p>
      <div class="asg">${Object.keys(D.assumptions).map(inp).join('')}</div><button type="button" class="lnk" id="asReset">Reset to defaults</button></section>${cards || '<p class="empty">No verified prices match these filters.</p>'}`;
  }
  function freight() {
    const f = F(), Fr = D.freight; const [w, h] = f.size.split('x').map(Number); const sqft = w * h / 144 * f.sheets;
    const lb = f.sheets * f.lb + Fr.pallet.pallet_lb; const mult = (+f.wf || 1) * (1 + (f.lift ? Fr.accessorials.liftgate / 100 : 0) + (f.resi ? Fr.accessorials.residential / 100 : 0));
    const rows = Fr.regions.map(r => { const lo = r.low * mult, hi = r.high * mult, mid = r.mid * mult;
      return `<tr><th scope="row"><b>${esc(r.region)}</b><span class="sub">${esc(r.covers)}</span></th><td>~${r.miles.toLocaleString()}</td><td><b>${money(mid, 0)}</b><span class="sub">${money(lo, 0)}–${money(hi, 0)}</span></td><td><b>${money(mid / f.sheets)}</b><span class="sub">${money(lo / f.sheets)}–${money(hi / f.sheets)}</span></td><td><b>${money(mid / sqft, 3)}</b><span class="sub">${money(lo / sqft, 3)}–${money(hi / sqft, 3)}</span></td><td class="pc"><span class="sub">${r.sample_states.map(esc).join('<br>')}</span></td></tr>`; }).join('');
    const sizes = ['48x96', '60x120', '40x60', '32x40', '24x36'];
    return `<section class="pr-card"><h3>Freight by region <span class="est">ESTIMATE</span> <span class="sep">kept separate from product prices</span></h3>
      <p class="fine">One LTL pallet shipped from ${esc(Fr.origin)}. Ranges are the middle range paid for one pallet from the Northeast to sample states in each region (${esc(Fr.retrieved || '')}), adjusted for a heavier foam-board pallet.</p>
      <div class="fgrid">
        <label>Sheets per pallet<input type="number" inputmode="numeric" min="1" max="2000" id="frSheets" value="${f.sheets}"></label>
        <label>Sheet size<select id="frSize">${sizes.map(s => `<option value="${s}"${s === f.size ? ' selected' : ''}>${s.replace('x', '×')}</option>`).join('')}</select></label>
        <label>lb per sheet<input type="number" inputmode="decimal" min="0.1" max="60" step="0.1" id="frLb" value="${f.lb}"></label>
        <label>Weight factor<input type="number" inputmode="decimal" min="0.5" max="3" step="0.01" id="frWf" value="${f.wf}"></label>
        <button type="button" class="btn ${f.lift ? 'on' : ''}" id="frLift" aria-pressed="${f.lift}">+ Liftgate (${Fr.accessorials.liftgate}%)</button>
        <button type="button" class="btn ${f.resi ? 'on' : ''}" id="frResi" aria-pressed="${f.resi}">+ Residential (${Fr.accessorials.residential}%)</button>
      </div>
      <p class="fine">Pallet: ${f.sheets} sheets × ${f.size.replace('x', '×')} = ${Math.round(sqft).toLocaleString()} sq ft · about ${Math.round(lb).toLocaleString()} lb. ${esc(Fr.pallet.why)} ${src(Fr.pallet.src, 'Uline ↗')}</p>
      <div class="tw" tabindex="0" role="region" aria-label="Freight by region"><table class="pt fr"><thead><tr><th scope="col">Region</th><th>Miles</th><th>Per pallet</th><th>Per sheet</th><th>Per sq ft</th><th>Benchmark states (1 pallet)</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="fine">${esc(Fr.weight_factor.why)} ${esc(Fr.accessorials.why)} ${esc(Fr.multi.text)}</p>
      <ul class="cav">${Fr.caveats.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <p class="fine">Sources: ${Fr.sources.map(s => src(s.u, esc(s.t) + ' ↗')).join(' · ')}</p><button type="button" class="lnk" id="frReset">Reset freight inputs</button></section>`;
  }
  function sources() {
    const S = D.sources.map(s => `<li><b>${esc(s.seller)}</b> <span class="sub">${s.channel} · ${s.verified}/${s.n} prices verified${s.retrieved ? ' · fetched ' + esc(s.retrieved) : ''}</span>${src(s.url, 'Open page ↗')}</li>`).join('');
    const U = D.points.filter(p => !p.verified).map(p => `<li><b>${esc(p.seller)}</b> — ${esc(p.brand)} ${esc(p.product)} ${gauge(p.gauge)} ${fmtSize(p.size)}${p.price != null ? ' · listed ' + money(p.price) : ''}<span class="sub">Excluded from averages: ${esc(p.check)}</span>${src(p.url, '↗')}</li>`).join('');
    const M = Object.values(D.assumptions).flatMap(a => a.sources).concat(D.freight.sources).map(s => `<li>${src(s.u, esc(s.t) + ' ↗')}</li>`).join('');
    return `<section class="pr-card"><h3>How prices were checked</h3><p class="fine">Each page was fetched again on ${esc(D.generated)}. A price counts as Verified only when the page shows the same product, gauge, size, color, pack and price. Tap a ✓ badge to see the matched text.</p>
      <dl class="kv"><div><dt>Verified</dt><dd>${D.counts.verified}</dd></div><div><dt>Unverified</dt><dd>${D.counts.unverified}</dd></div><div><dt>Sources</dt><dd>${D.counts.sources}</dd></div></dl></section>
      <section class="pr-card"><h3>Unverified — not used in any average (${D.counts.unverified})</h3><ul class="rel">${U}</ul></section>
      <section class="pr-card"><h3>Price sources (${D.sources.length})</h3><ul class="rel">${S}</ul></section>
      <section class="pr-card"><h3>Markup and freight references</h3><ul class="rel">${M}</ul></section>`;
  }
  function legal() { return `<p class="notice">${esc(D.notice)}</p><p class="notice">${esc(D.data_note)}</p>`; }

  /* ---------- render ---------- */
  function render() {
    const el = $('#slPricing'); if (!el) return;
    if (!D) { el.innerHTML = '<p class="empty">Loading pricing…</p>'; load(); return; }
    let body = '';
    if (st.view === 'compare') body = segSnapshot() + (cats().map(compareCard).join('') || '<p class="empty">No categories in this segment.</p>');
    if (st.view === 'alt') body = ['resilient', 'adhere', 'canvas'].filter(id => cats().some(c => c.id === id)).map(altCard).join('') || '<p class="empty">No no-direct-competitor products in this segment. Try Wall Decor, Mounting or Framing.</p>';
    if (st.view === 'ladder') body = ladder();
    if (st.view === 'freight') body = freight();
    if (st.view === 'sources') body = sources();
    el.innerHTML = head() + controls() + `<div id="prBody">${body}</div>` + legal();
  }
  function rerender(keepScroll) { const y = window.scrollY; render(); if (keepScroll) window.scrollTo(0, y); }
  document.addEventListener('click', e => {
    if (!e.target.closest('#slPricing')) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.seg) { st.seg = b.dataset.seg; st.cat = 'all'; return rerender(true); }
    if (b.dataset.view) { st.view = b.dataset.view; return rerender(true); }
    if (b.dataset.goalt) { st.view = 'alt'; rerender(); const t = $(`[data-alt="${b.dataset.goalt}"]`); if (t) t.scrollIntoView({ block: 'start' }); return; }
    if (b.id === 'prFBtn') { st.filters = !st.filters; return rerender(true); }
    if (b.id === 'prReset') { Object.assign(st, { gauge: 'all', size: 'all', color: 'all', cat: 'all', unver: false }); return rerender(true); }
    if (b.id === 'prUnver') { st.unver = !st.unver; return rerender(true); }
    if (b.dataset.as) { const a = A(); a[b.dataset.as] = Math.max(0, Math.min(90, (+a[b.dataset.as] || 0) + (+b.dataset.d))); save(LS, a); return rerender(true); }
    if (b.id === 'asReset') { try { localStorage.removeItem(LS); } catch (err) { /* */ } return rerender(true); }
    if (b.id === 'frLift' || b.id === 'frResi') { const f = F(); f[b.id === 'frLift' ? 'lift' : 'resi'] = !f[b.id === 'frLift' ? 'lift' : 'resi']; save(LSF, f); return rerender(true); }
    if (b.id === 'frReset') { try { localStorage.removeItem(LSF); } catch (err) { /* */ } return rerender(true); }
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!t.closest || !t.closest('#slPricing')) return;
    const m = { prCat: 'cat', prGauge: 'gauge', prSize: 'size', prColor: 'color' }[t.id];
    if (m) { st[m] = t.value; return rerender(true); }
    if (/^as-/.test(t.id)) { const a = A(); a[t.id.slice(3)] = Math.max(0, Math.min(90, +t.value || 0)); save(LS, a); return rerender(true); }
    const fm = { frSheets: 'sheets', frSize: 'size', frLb: 'lb', frWf: 'wf' }[t.id];
    if (fm) { const f = F(); f[fm] = fm === 'size' ? t.value : Math.max(fm === 'sheets' ? 1 : 0.01, +t.value || 1); save(LSF, f); return rerender(true); }
  });
  window.SLPricing = { render, load, state: () => ({ ...st }), set: o => { Object.assign(st, o); render(); }, data: () => D };
})();
