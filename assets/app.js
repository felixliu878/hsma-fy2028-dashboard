(function () {
  'use strict';
  const D = window.HSMA, T = window.HSMA_TRENDS, K = window.HSMAcharts;
  const I = Object.fromEntries(D.cols.map((c, i) => [c, i]));
  const $ = (id) => document.getElementById(id);
  const fi = K.fmtInt;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---------- small DOM helpers (all data inserted with textContent) ----------
  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach((c) => n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return n;
  }
  function table(cols, rows) {
    const t = h('table');
    const thead = h('thead'); const tr = h('tr');
    cols.forEach((c) => tr.appendChild(h('th', { class: c.n ? 'n' : '', text: c.label })));
    thead.appendChild(tr); t.appendChild(thead);
    const tb = h('tbody');
    rows.forEach((r) => {
      const row = h('tr');
      r.forEach((v, i) => {
        const td = h('td', { class: cols[i].n ? 'n' : '' });
        if (v instanceof Node) td.appendChild(v); else td.textContent = v;
        row.appendChild(td);
      });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    return t;
  }
  const rangeK = (lo, hi) => {
    const f = (v) => v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? '$' + Math.round(v / 1e3) + 'K' : '$' + fi(v);
    if (!hi) return '$0';
    return f(lo) === f(hi) ? f(hi) : `${f(lo)}–${f(hi)}`;
  };

  // ---------- data prep ----------
  const eff = D.left_cep.filter((d) => d.district.startsWith('Effingham CUSD'));
  const effSum = eff.reduce((a, d) => ({ enr24: a.enr24 + d.enr24, enr26: a.enr26 + d.enr26, free: a.free + d.free26, red: a.red + d.reduced26, paid: a.paid + d.paid26 }), { enr24: 0, enr26: 0, free: 0, red: 0, paid: 0 });
  const t13 = D.t13;
  const isp = (claim) => claim === null ? null : Math.min(62.5, claim / 1.6);

  function renderCharts() {
    // 1. Effingham
    K.segmented($('chart-effingham'), [
      { label: '2023–24', note: 'in CEP', parts: [
        { name: 'All students ate free under CEP', value: effSum.enr24, color: 'context', inside: `All ${fi(effSum.enr24)} ate free` },
      ] },
      { label: '2025–26', note: 'out of CEP', parts: [
        { name: 'Eat free (certified free)', value: effSum.free, color: 'context', inside: `${fi(effSum.free)} free` },
        { name: 'Reduced price', value: effSum.red, color: 'context2', light: true, inside: fi(effSum.red) },
        { name: 'Full price', value: effSum.paid, color: 'accent', inside: `${fi(effSum.paid)} full price` },
      ] },
    ]);

    // 2. CEP schools trend
    const cep = T.cep.map((d, i) => ({ key: d[0], v: d[1], label: d[0], tick: (i % 2 === 0 && i < T.cep.length - 2) || i === T.cep.length - 1 ? d[0] : '' }));
    K.line($('chart-cep'), cep, {
      tone: 'ink', height: 280, ymin: 0, ymax: 2500, yticks: [0, 500, 1000, 1500, 2000, 2500], right: 120,
      yfmt: (v) => fi(v), yfmtLong: (v) => fi(v) + ' schools',
      deltaNote: '−47 from 2024–25', peakKey: '2024–25', peakLabel: '2,393 in 2024–25',
      tipExtra: (p, pts) => { const i = pts.indexOf(p); if (!i) return ''; const d = p.v - pts[i - 1].v; return `${d >= 0 ? '+' : '−'}${fi(Math.abs(d))} from the year before`; },
    });

    // 3. SNAP
    const snap = T.snap.map((d) => {
      const [y, m] = d[0].split('-').map(Number);
      return { key: d[0], v: d[1], label: `${MONTHS[m - 1]} ${y}`, tick: (m === 1 || m === 7) ? `${MON[m - 1]} ${y}` : '' };
    });
    const s0 = snap[0].v, sN = snap[snap.length - 1].v;
    K.line($('chart-snap'), snap, {
      tone: 'ink', height: 300, ymin: 0, ymax: 2000000, yticks: [0, 500000, 1000000, 1500000, 2000000],
      yfmt: (v) => v === 0 ? '0' : (v / 1e6) + 'M', yfmtLong: (v) => (v / 1e6).toFixed(2) + ' million',
      marks: [{ key: '2025-07', label: 'July 2025: H.R. 1 signed' }],
      deltaNote: `−${fi(Math.round((s0 - sN) / 1000) * 1000)} (−${Math.round((1 - sN / s0) * 100)}%)`,
      tipExtra: (p) => `${p.v < s0 ? '−' : '+'}${fi(Math.abs(s0 - p.v))} since January 2025`,
    });

    // 4. Reimbursement gap
    K.gap($('chart-gap'), D.rates, { points: [
      { isp: 59.05 / 1.6, label: 'Effingham High, 2023–24', label2: `ISP 37%: ${K.fmtMoney(0.5905 * D.rates.free_lunch + 0.4095 * D.rates.paid_lunch)} a lunch`, dy: 96 },
      { isp: 70.89 / 1.6, label: 'Champaign Central High, 2025–26', label2: `ISP 44%: ${K.fmtMoney(0.7089 * D.rates.free_lunch + 0.2911 * D.rates.paid_lunch)} a lunch`, dy: 40 },
    ] });

    // 5. Budget context
    K.ranked($('chart-budget'), [
      { label: 'SNAP benefit cost-share (H.R. 1)', sub: 'a year, once it starts', lo: 550, hi: 705, valueLabel: '$550–705M' },
      { label: 'Evidence-Based Funding increase', sub: 'K–12 formula, FY2027', v: 350, valueLabel: '$350M' },
      { label: 'SNAP administrative cost shift', sub: 'a year, from October 2026', v: 80, valueLabel: '$80M' },
      { label: 'HSMA, recommended', sub: 'first appropriation, FY2028', v: 67, valueLabel: '$67M', accent: true },
      { label: 'Per-meal line (not HSMA)', sub: 'FY2027: 11 cents a free meal', v: 26, valueLabel: '$26M' },
    ], { max: 720, ticks: [0, 200, 400, 600], tfmt: (v) => v === 0 ? '$0' : `$${v}M`, labelW: 270, right: 100 });

    // 6. Ladder
    const names = {
      1: ['Tier 1', 'In CEP, ISP 50–62.5%'], 2: ['Tier 2', 'In CEP, ISP 40–50%'], 3: ['Tier 3', 'In CEP, ISP below 40%'],
      4: ['Tier 4', 'Eligible for CEP, not in it'], 5: ['Tier 5', 'All other public schools'],
    };
    K.ladder($('chart-ladder'), D.tiers.map((t) => Object.assign({}, t, { name: names[t.tier][0], sub: `${names[t.tier][1]} · ${fi(t.sites)} schools` })), { budget: 67e6, budgetLabel: '$67 million reaches here' });

    // 7. Federal vs state share
    const fedMid = (t13.fed_lo + t13.fed_hi) / 2, stMid = (t13.state_lo + t13.state_hi) / 2;
    const fedPct = Math.round(t13.fed_share * 100);
    K.share($('chart-share'), [
      { v: fedMid, color: 'context', inside: `Federal reimbursement ${fedPct}%`, short: `Federal ${fedPct}%`, name: 'Federal reimbursement', value: `${K.fmtRangeM(t13.fed_lo, t13.fed_hi)} a year (${fedPct}%)`, light: true },
      { v: stMid, color: 'accent', inside: `State ${100 - fedPct}%`, short: `${100 - fedPct}%`, name: 'State share under HSMA', value: `${K.fmtRangeM(t13.state_lo, t13.state_hi)} a year (${100 - fedPct}%)` },
    ]);

    // 8. Regions
    const R = t13.regions, tot = Object.values(R).reduce((a, b) => a + b, 0);
    const order = ['Downstate', 'Collar counties', 'Chicago', 'Suburban Cook'];
    K.ranked($('chart-region'), order.map((k) => ({
      label: k, v: R[k], valueLabel: `${fi(R[k])} (${Math.round((R[k] / tot) * 100)}%)`, accent: k === 'Downstate' || k === 'Collar counties',
    })), { max: 250000, ticks: [0, 100000, 200000], tfmt: (v) => v === 0 ? '0' : (v / 1000) + 'K', labelW: 130, right: 120, rowH: 40 });
  }

  // ---------- static tables (table-view twins) ----------
  function renderTables() {
    $('table-left').appendChild(table(
      [{ label: 'School' }, { label: 'District' }, { label: 'County' }, { label: 'Students 2025–26', n: 1 }, { label: 'Full price', n: 1 }, { label: 'Reduced', n: 1 }],
      D.left_cep.map((d) => [d.site, d.district, d.county, fi(d.enr26), fi(d.paid26), fi(d.reduced26)])
    ));
    $('table-snap').appendChild(table(
      [{ label: 'Month' }, { label: 'People receiving SNAP', n: 1 }],
      T.snap.map((d) => { const [y, m] = d[0].split('-').map(Number); return [`${MONTHS[m - 1]} ${y}`, fi(d[1])]; })
    ));
    $('table-cep').appendChild(table(
      [{ label: 'School year' }, { label: 'Illinois schools in CEP', n: 1 }],
      T.cep.map((d) => [d[0], fi(d[1])])
    ));
    const names = { 1: 'In CEP, ISP 50–62.5%', 2: 'In CEP, ISP 40–50%', 3: 'In CEP, ISP below 40%', 4: 'Eligible for CEP, not in it (ISP ~30%)', 5: 'All other public schools' };
    $('table-ladder').appendChild(table(
      [{ label: 'Tier' }, { label: 'Schools in the tier' }, { label: 'Schools', n: 1 }, { label: 'Districts', n: 1 }, { label: 'Students', n: 1 }, { label: 'State cost/yr', n: 1 }, { label: 'Cumulative', n: 1 }],
      D.tiers.map((t) => [String(t.tier), names[t.tier], fi(t.sites), fi(t.sponsors), fi(t.students), K.fmtRangeM(t.lo, t.hi), K.fmtRangeM(t.cum_lo, t.cum_hi)])
    ));
  }

  // ---------- lookup ----------
  const rows = D.schools;
  const byDistrict = new Map();
  rows.forEach((r) => { const k = r[I.district]; if (!byDistrict.has(k)) byDistrict.set(k, []); byDistrict.get(k).push(r); });
  const STATUS = {
    0: ['Already free, fully federally paid', 't0'],
    1: ['Tier 1: funded by $67M', 't13'], 2: ['Tier 2: funded by $67M', 't13'], 3: ['Tier 3: funded by $67M', 't13'],
    4: ['Tier 4: eligible for CEP, not in it', 't4'], 5: ['Tier 5: not reached in FY2028', 't5'],
  };
  const LATER = {
    'Central High School|Champaign CUSD 4': 'Left CEP for 2026–27 (FOX Illinois); funded only if it returns',
    'Centennial High School|Champaign CUSD 4': 'Left CEP for 2026–27 (FOX Illinois); funded only if it returns',
  };
  function tierOk(r, f) {
    const t = r[I.tier];
    if (f === 'all') return true;
    if (f === '13') return t >= 1 && t <= 3;
    return String(t) === f;
  }
  function summarize(list) {
    const s = { schools: list.length, students: 0, t13n: 0, t13s: 0, lo: 0, hi: 0, flo: 0, fhi: 0, t0: 0, t4: 0, t5: 0, paying: 0 };
    list.forEach((r) => {
      const t = r[I.tier]; s.students += r[I.enrollment];
      if (t >= 1 && t <= 3) { s.t13n++; s.t13s += r[I.enrollment]; s.lo += r[I.state_lo]; s.hi += r[I.state_hi]; s.flo += r[I.fed_lo]; s.fhi += r[I.fed_hi]; }
      if (t === 0) s.t0++; if (t === 4) s.t4++; if (t === 5) s.t5++;
      if (t >= 4) s.paying += r[I.paying];
    });
    return s;
  }
  function tile(label, value, note) {
    return h('div', { class: 'tile' }, [h('p', { class: 'label', text: label }), h('p', { class: 'value', text: value }), h('p', { class: 'note', text: note || '' })]);
  }
  function plural(n, one, many) { return `${fi(n)} ${n === 1 ? one : many}`; }
  function sentence(s) {
    const parts = [];
    if (s.t13n) parts.push(`${plural(s.t13n, 'school is', 'schools are')} in tiers 1–3: the $67 million would pay their gap, about ${rangeK(s.lo, s.hi)} a year, on top of ${rangeK(s.flo, s.fhi)} in federal reimbursement.`);
    if (s.t0) parts.push(`${plural(s.t0, 'school already earns', 'schools already earn')} the free rate on every meal, so HSMA adds nothing there.`);
    if (s.t4) parts.push(`${plural(s.t4, 'school is', 'schools are')} eligible for CEP but not in it (tier 4). If they join, the law ranks them by ISP with other CEP schools for the $3–16 million left after tiers 1–3.`);
    if (s.t5) parts.push(`${plural(s.t5, 'school is', 'schools are')} in tier 5, which FY2028 would not reach.`);
    if (s.paying) parts.push(`In tiers 4–5, ${fi(s.paying)} students now pay full or reduced price.`);
    return parts.join(' ');
  }
  function renderLookup() {
    const q = $('q').value.trim().toLowerCase();
    const f = $('tierFilter').value;
    const out = $('lookup-result');
    out.innerHTML = '';
    let list, title;
    const exact = [...byDistrict.keys()].find((k) => k.toLowerCase() === q);
    if (exact) { list = byDistrict.get(exact); title = exact; }
    else if (q.length >= 2) {
      list = rows.filter((r) => [I.site, I.district, I.city, I.county].some((i) => (r[i] || '').toLowerCase().includes(q)));
      const ds = new Set(list.map((r) => r[I.district]));
      title = ds.size === 1 ? [...ds][0] : `${plural(list.length, 'school matches', 'schools match')} “${$('q').value.trim()}”`;
      if (ds.size === 1) list = byDistrict.get([...ds][0]).filter((r) => list.includes(r) || true);
    } else { list = rows; title = 'All Illinois schools in the ladder'; }
    list = list.filter((r) => tierOk(r, f));
    if (!list.length) { out.appendChild(h('p', { class: 'dline', text: 'No schools match. Try a district name such as “Peoria SD 150,” a city, or a county.' })); return; }
    const s = summarize(list);
    out.appendChild(h('p', { class: 'dname', text: title }));
    const first = list[0];
    if (exact || new Set(list.map((r) => r[I.district])).size === 1) out.appendChild(h('p', { class: 'dline', text: `${first[I.county]} County, ${first[I.region]}` }));
    const sum = h('div', { class: 'dsum' }, [
      tile('Schools', fi(s.schools), `${fi(s.students)} students`),
      tile('In schools the $67M fully funds', fi(s.t13s), s.t13n ? `students in ${plural(s.t13n, 'school', 'schools')}` : 'no schools in tiers 1–3'),
      tile('Estimated state HSMA payment', rangeK(s.lo, s.hi), 'a year, tiers 1–3 (author’s estimate)'),
      tile('Federal reimbursement there now', rangeK(s.flo, s.fhi), 'a year, same schools'),
    ]);
    out.appendChild(sum);
    out.appendChild(h('p', { class: 'dline', text: sentence(s) }));
    const sorted = list.slice().sort((a, b) => (a[I.tier] === 0) - (b[I.tier] === 0) || a[I.tier] - b[I.tier] || b[I.enrollment] - a[I.enrollment]).slice(0, 400);
    const multiDistrict = new Set(sorted.map((r) => r[I.district])).size > 1;
    const cols = [{ label: 'School' }];
    if (multiDistrict) cols.push({ label: 'District' });
    cols.push({ label: 'City' }, { label: 'Students', n: 1 }, { label: 'Status' }, { label: 'ISP', n: 1 }, { label: 'Federal now', n: 1 }, { label: 'State HSMA cost/yr', n: 1 });
    const trs = sorted.map((r) => {
      const st = STATUS[r[I.tier]];
      const tag = h('span', { class: 'tag ' + st[1], text: st[0] });
      const ip = isp(r[I.claim_pct]);
      const later = LATER[r[I.site] + '|' + r[I.district]];
      const cells = [later ? h('span', {}, [r[I.site], h('span', { class: 'flag', text: later })]) : r[I.site]];
      if (multiDistrict) cells.push(r[I.district]);
      const t = r[I.tier];
      let cost;
      if (t === 0) cost = '$0';
      else if (t <= 3) cost = rangeK(r[I.state_lo], r[I.state_hi]);
      else if (t === 4) cost = rangeK(r[I.state_lo], r[I.state_hi]) + ' if it joins';
      else cost = rangeK(r[I.state_lo], r[I.state_hi]) + ' (full program)';
      cells.push(r[I.city], fi(r[I.enrollment]), tag,
        ip === null ? '—' : (ip >= 62.5 ? '62.5%+' : ip.toFixed(1) + '%'),
        r[I.fed_lo] === null ? '—' : rangeK(r[I.fed_lo], r[I.fed_hi]), cost);
      return cells;
    });
    const wrap = h('div', { class: 'table-wrap' }, [table(cols, trs)]);
    out.appendChild(wrap);
    if (list.length > 400) out.appendChild(h('p', { class: 'small muted', text: `Showing the first 400 of ${fi(list.length)} schools. Narrow the search or download the CSV.` }));
  }
  function initLookup() {
    const chips = ['Effingham CUSD 40', 'Champaign CUSD 4', 'Taylorville CUSD 3', 'Springfield SD 186', 'Peoria SD 150', 'Rockford SD 205', 'Chicago Public Schools District 299'];
    const box = $('chips');
    box.appendChild(h('span', { class: 'muted', text: 'Try:' }));
    chips.forEach((c) => {
      const b = h('button', { type: 'button', text: c.replace(' District 299', '') });
      b.addEventListener('click', () => { $('q').value = c; renderLookup(); });
      box.appendChild(b);
    });
    let t;
    $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(renderLookup, 150); });
    $('tierFilter').addEventListener('change', renderLookup);
    renderLookup();
  }

  // ---------- nav highlight ----------
  function initNav() {
    const links = [...document.querySelectorAll('.topbar nav a')];
    const secs = links.map((a) => document.querySelector(a.getAttribute('href')));
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) { links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === '#' + e.target.id)); } });
    }, { rootMargin: '-40% 0px -55% 0px' });
    secs.forEach((s) => s && io.observe(s));
  }

  // draw once the web font is ready, so label widths are measured in the real typeface
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(renderCharts);
  renderTables();
  initLookup();
  initNav();
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderCharts, 150); });
  if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderCharts);
})();
