/* Gilman Sales Leads v5: Fit tab (fit-data.json). Mines leads + new prospects against Gilman's website applications. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = u => /^https:\/\//.test(u || '');
  const link = (u, l) => safe(u) ? `<a class="src" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>` : '';
  let D = null, loading = false;
  const st = { brk: 'all', band: 'all', q: '', sort: 'fit', open: null };
  const BRK = [['all', 'All'], ['walldecor', 'Wall decor'], ['wallsoft', 'Wall graphics only'], ['letters3d', '3D letter cutting'], ['fabrication', 'Fabrication'],
    ['osc', 'Oscillating blade'], ['acrylic', 'Acrylic'], ['direct', 'Direct to market']];
  const inBrk = (r, b) => b === 'all' ? true : b === 'wallsoft' ? (r.uses.includes('walldecor') && !!r.flags.wall_soft) : b === 'osc' ? (r.flags.oscillating || r.flags.oscillating_unverified || r.flags.cutting_site)
    : b === 'acrylic' ? r.flags.acrylic : b === 'direct' ? r.flags.direct : b === 'walldecor' ? (r.uses.includes('walldecor') && !r.flags.wall_soft) : r.uses.includes(b);
  const BANDS = ['Strong', 'Good', 'Possible', 'Low'];

  async function load() {
    if (loading) return; loading = true;
    try {
      const res = await fetch('fit-data.json', { cache: 'no-cache' });
      if (res.ok) { D = await res.json(); try { localStorage.setItem('slaFitCache', JSON.stringify(D)); } catch (e) { /* */ } }
    } catch (e) { /* offline */ }
    if (!D) { try { D = JSON.parse(localStorage.getItem('slaFitCache') || 'null'); } catch (e) { D = null; } }
    loading = false; render();
  }

  const bandCls = b => ({ Strong: 'fb-s', Good: 'fb-g', Possible: 'fb-p', Low: 'fb-l' }[b] || 'fb-l');
  function meter(v, max, label) { return `<span class="fm" title="${esc(label)} ${v}/${max}"><i style="--w:${Math.round(100 * v / max)}%"></i></span>`; }
  function scoreBox(r) {
    return `<div class="fscore ${bandCls(r.band)}"><b>${r.fit}</b><small>/90</small><span>${esc(r.band)}</span></div>`;
  }
  function chips(r) {
    const c = [];
    const un = { walldecor: 'Wall decor', letters3d: '3D letters', fabrication: 'Fabrication' };
    r.uses.forEach(u => c.push(u === 'walldecor' && r.flags.wall_soft ? '<span class="fc fc-warn">Wall graphics only</span>' : `<span class="fc">${un[u]}</span>`));
    if (r.flags.oscillating) c.push('<span class="fc fc-ok">Cutting table ✓</span>');
    else if (r.flags.cutting_site) c.push('<span class="fc">Digital cutting (site)</span>');
    else if (r.flags.oscillating_unverified) c.push('<span class="fc fc-warn">Cutting table: not re-verified</span>');
    if (r.flags.acrylic) c.push('<span class="fc">Acrylic</span>');
    if (r.flags.direct) c.push('<span class="fc">Direct to market</span>');
    if (r.flags.resilient) c.push('<span class="fc fc-res">Sells Resilient</span>');
    if (r.origin === 'new prospect') c.push('<span class="fc fc-new">New prospect</span>');
    return `<div class="fchips">${c.join('')}</div>`;
  }
  function detail(r) {
    const P = D.scoring.fit.parts;
    const bars = P.map(p => `<div class="fbar"><span>${esc(p.label)}</span>${meter(r.parts[p.k], p.max)}<b>${r.parts[p.k]}<small>/${p.max}</small></b></div>`).join('');
    const cuts = r.cutters.length ? `<h4>Cutting tables in the lead data</h4><ul class="fcl">${r.cutters.map(k => `<li>${esc(k.brand)} ${esc(k.model)} · ${k.verified ? '<span class="pv pv-ok">✓ Verified</span>' : `<span class="pv pv-no">Not re-verified</span>`}${k.note ? `<span class="sub">${esc(k.note)}</span>` : ''} ${link(k.url, 'Source ↗')}</li>`).join('')}</ul>` : '';
    const claims = r.claims.map(c => `<li><b>${esc(c.claim)}</b><span class="fq">“${esc(c.quote)}”</span><span class="sub">${c.verified ? '<span class="pv pv-ok">✓ Verified ' + esc(r.verified_on.slice(5).replace('-', '/')) + '</span>' : ''} ${link(c.url, 'Source ↗')}</span></li>`).join('');
    return `<div class="fdet"><div class="fbars">${bars}<div class="fbar fres"><span>Resilient fit</span>${meter(r.resilient_fit, 100)}<b>${r.resilient_fit}<small>/100</small></b></div></div>
      <h4>Suggested Gilman products</h4><ul class="frec">${r.recommend.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${cuts}<h4>Verified evidence (${r.claims.length})</h4><ul class="fclaims">${claims || '<li class="sub">No page claims; listed for cutting-table evidence only.</li>'}</ul>
      <p class="fine">${esc(r.kind)} · ${r.origin === 'existing lead' ? `existing lead, Fit Score ${r.lead_score} (${esc(r.lead_badge)})` : 'new prospect, not in the lead list'} ${link(r.website, 'Website ↗')}${r.lead_id ? ` · <button type="button" class="lnk" data-lead="${esc(r.lead_id)}">Open lead card →</button>` : ''}</p></div>`;
  }
  function card(r) {
    const open = st.open === r.id;
    return `<article class="fcard ${open ? 'open' : ''}" data-id="${esc(r.id)}"><button type="button" class="fhead" data-open="${esc(r.id)}" aria-expanded="${open}">
      <span class="frank">${r.rank}</span>${scoreBox(r)}
      <span class="fmain"><b>${esc(r.name)}</b><span class="sub">${esc(r.kind)}${r.state ? ' · ' + esc(r.city) + ', ' + esc(r.state) : ''}</span>${chips(r)}</span>
      <span class="frf"><small>Resilient</small><b>${r.resilient_fit}</b></span><span class="fchev" aria-hidden="true">${open ? '▾' : '▸'}</span></button>
      ${open ? detail(r) : ''}</article>`;
  }
  function list() {
    const q = st.q.trim().toLowerCase();
    let L = D.companies.filter(r => inBrk(r, st.brk) && (st.band === 'all' || r.band === st.band) && (!q || (r.name + ' ' + r.kind + ' ' + r.why.join(' ')).toLowerCase().includes(q)));
    if (st.sort === 'resilient') L = [...L].sort((a, b) => b.resilient_fit - a.resilient_fit || b.fit - a.fit);
    else if (st.sort === 'name') L = [...L].sort((a, b) => a.name.localeCompare(b.name));
    const brkName = BRK.find(b => b[0] === st.brk)[1];
    return `<p class="fine fcount">${L.length} compan${L.length === 1 ? 'y' : 'ies'} · ${esc(brkName)}${st.brk === 'osc' ? ' (includes cutting tables reported but not re-verified, marked)' : ''}</p>
      ${L.map(card).join('') || '<p class="empty">No companies match.</p>'}`;
  }
  function caps() {
    return D.capabilities.map(g => `<section class="pr-card"><h3>${esc(g.group)}</h3><ul class="fclaims">${g.items.map(i => `<li>${esc(i.text)}<span class="sub">${link(i.url, 'Source ↗')}</span></li>`).join('')}</ul></section>`).join('')
      + `<section class="pr-card"><h3>What “Resilient” means here</h3><p>${esc(D.resilient_meaning)}</p></section>`;
  }
  function method() {
    const S = D.scoring;
    return `<section class="pr-card"><h3>${esc(S.fit.label)}</h3><ul class="fclaims">${S.fit.parts.map(p => `<li><b>${esc(p.label)} (max ${p.max})</b><span class="sub">${esc(p.how)}</span></li>`).join('')}</ul>
      <p class="fine">Bands: ${S.bands.map(b => `${b.name} ≥ ${b.min}`).join(' · ')}. Read left to right: score, band, then the four parts in each card.</p></section>
      <section class="pr-card"><h3>${esc(S.resilient.label)}</h3><p>${esc(S.resilient.how)}</p></section>`;
  }
  function audit() {
    const A = D.audit;
    return `<section class="pr-card"><h3>Red-team audit: process</h3><ol class="faud">${A.process.map(x => `<li>${esc(x)}</li>`).join('')}</ol></section>
      <section class="pr-card"><h3>Red-team audit: findings</h3><ul class="fclaims">${A.findings.map(f => `<li><b><span class="sev sev-${esc(f.sev)}">${esc(f.sev)}</span> ${esc(f.title)}</b><span class="sub">${esc(f.detail)}</span></li>`).join('')}</ul></section>
      <section class="pr-card"><h3>Existing leads left out (${A.excluded.length})</h3><ul class="fclaims">${A.excluded.map(x => `<li><b>${esc(x.name)}</b><span class="sub">${esc(x.reason)}</span></li>`).join('')}</ul></section>
      <section class="pr-card"><h3>Candidates not included</h3><ul class="fclaims">${A.not_included.map(x => `<li><b>${esc(x.name)}</b><span class="sub">${esc(x.reason)}</span></li>`).join('')}</ul></section>
      <section class="pr-card"><h3>What remains</h3><ul class="frec">${A.remaining.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
  }
  function head() {
    const c = D.counts;
    const kv = [['Rated', c.total], ['Wall decor', c.walldecor], ['3D letters', c.letters3d], ['Fabrication', c.fabrication], ['Cutting table ✓', c.oscillating], ['Acrylic', c.acrylic], ['Direct to market', c.direct]];
    return `<div class="pr-head"><h2>Application fit <span class="vbadge">v5</span></h2><p class="fine">Each company compared with what gilmanbrothers.com says its boards are used for and how they are fabricated, with a focus on Resilient. Public sources checked ${esc(D.generated)}.</p>
      <dl class="kv fkv">${kv.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
  }
  function controls() {
    return `<div class="seg chips" id="fitBrk" aria-label="Breakout">${BRK.map(([k, l]) => `<button type="button" data-brk="${k}" class="${st.brk === k ? 'on' : ''}" aria-pressed="${st.brk === k}">${esc(l)}</button>`).join('')}</div>
      <div class="fctl"><input type="search" id="fitQ" placeholder="Search companies" value="${esc(st.q)}" aria-label="Search companies">
      <select id="fitBand" aria-label="Fit band"><option value="all">All bands</option>${BANDS.map(b => `<option value="${b}"${st.band === b ? ' selected' : ''}>${b}</option>`).join('')}</select>
      <select id="fitSort" aria-label="Sort"><option value="fit"${st.sort === 'fit' ? ' selected' : ''}>Sort: Fit score</option><option value="resilient"${st.sort === 'resilient' ? ' selected' : ''}>Sort: Resilient fit</option><option value="name"${st.sort === 'name' ? ' selected' : ''}>Sort: Name</option></select></div>`;
  }
  function render() {
    const el = $('#slFit'); if (!el) return;
    if (!D) { el.innerHTML = '<p class="empty">Loading fit data…</p>'; load(); return; }
    const view = st.view || 'list';
    const tabs = `<div class="seg chips pr-views" id="fitView" role="tablist" aria-label="Fit view">${[['list', 'Companies'], ['caps', 'Gilman capabilities'], ['method', 'How fit is rated'], ['audit', 'Red-team audit']].map(([k, l]) => `<button type="button" role="tab" data-fview="${k}" class="${view === k ? 'on' : ''}" aria-selected="${view === k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if (view === 'list') body = controls() + `<div id="fitList">${list()}</div>`;
    if (view === 'caps') body = caps();
    if (view === 'method') body = method();
    if (view === 'audit') body = audit();
    el.innerHTML = head() + tabs + body + `<p class="notice">${esc(D.notice)}</p><p class="notice">${esc(D.data_note)}</p>`;
  }
  function rerender(keep) { const y = window.scrollY; render(); if (keep) window.scrollTo(0, y); }
  document.addEventListener('click', e => {
    if (!e.target.closest('#slFit')) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.brk) { st.brk = b.dataset.brk; st.open = null; return rerender(true); }
    if (b.dataset.fview) { st.view = b.dataset.fview; return rerender(); }
    if (b.dataset.open) { st.open = st.open === b.dataset.open ? null : b.dataset.open; return rerender(true); }
    if (b.dataset.lead && window.SalesLeads) { window.SalesLeads.openLead(b.dataset.lead); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'fitQ') { st.q = e.target.value; const l = $('#fitList'); if (l) l.innerHTML = list(); } });
  document.addEventListener('change', e => {
    if (e.target.id === 'fitBand') { st.band = e.target.value; rerender(true); }
    if (e.target.id === 'fitSort') { st.sort = e.target.value; rerender(true); }
  });
  window.SLFit = { render, load, state: () => ({ ...st }), data: () => D };
})();
