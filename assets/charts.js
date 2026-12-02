/* Small SVG chart kit for the HSMA dashboard. No external libraries, so the page works offline. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const C = () => ({
    ink: css('--ink'), ink2: css('--ink-2'), grid: css('--grid'), axis: css('--axis'),
    accent: css('--accent'), accentInk: css('--accent-ink'), accentSoft: css('--accent-soft'),
    accentMid: css('--accent-mid'), context: css('--context'), context2: css('--context-2'),
    surface: css('--surface'), highlight: css('--highlight'), highlightLine: css('--highlight-line'),
    onFill: css('--on-fill'), onLight: css('--on-light'), onContext: css('--on-context'),
    inkSoft: css('--ink-soft'),
  });

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, x, y, str, attrs) {
    const t = el('text', Object.assign({ x, y }, attrs || {}), parent);
    t.textContent = str;
    return t;
  }
  function svgFor(container, height) {
    container.innerHTML = '';
    const w = Math.max(320, container.clientWidth || 640);
    const s = el('svg', { viewBox: `0 0 ${w} ${height}`, width: w, height, role: 'img' }, container);
    if (container.dataset.label) s.setAttribute('aria-label', container.dataset.label);
    return { s, w };
  }
  // bar with a 4px rounded data-end, square at the baseline (horizontal bars grow rightward)
  function hbarPath(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (w <= 0) return '';
    return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  }
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (w <= 0) return '';
    return `M${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x + r}Q${x},${y + h} ${x},${y + h - r}V${y + r}Q${x},${y} ${x + r},${y}Z`;
  }
  const measure = (() => {
    const cv = document.createElement('canvas').getContext('2d');
    return (str, size, weight) => {
      cv.font = `${weight || 400} ${size}px ${getComputedStyle(document.body).fontFamily}`;
      return cv.measureText(str).width;
    };
  })();

  // ---------- tooltip ----------
  let tip;
  function ensureTip() {
    if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
    return tip;
  }
  function showTip(evt, value, label, extra) {
    const t = ensureTip();
    t.innerHTML = '';
    const v = document.createElement('div'); v.className = 'v'; v.textContent = value; t.appendChild(v);
    if (label) { const l = document.createElement('div'); l.className = 'l'; l.textContent = label; t.appendChild(l); }
    if (extra) { const e = document.createElement('div'); e.className = 'l'; e.textContent = extra; t.appendChild(e); }
    let x, y;
    if (evt && evt.clientX !== undefined && evt.type !== 'focus') { x = evt.clientX; y = evt.clientY; }
    else { const r = evt.target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; }
    t.style.opacity = '1';
    const tw = t.offsetWidth, th = t.offsetHeight;
    let left = x + 14, top = y - th - 10;
    if (left + tw > window.innerWidth - 8) left = x - tw - 14;
    if (top < 8) top = y + 16;
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  function hideTip() { if (tip) tip.style.opacity = '0'; }
  function hover(node, fn, mark) {
    node.setAttribute('tabindex', '0');
    node.classList.add('hit');
    const on = (e) => { const [v, l, x] = fn(); showTip(e, v, l, x); if (mark) mark.classList.add('on'); };
    const off = () => { hideTip(); if (mark) mark.classList.remove('on'); };
    node.addEventListener('pointermove', on);
    node.addEventListener('focus', on);
    node.addEventListener('pointerleave', off);
    node.addEventListener('blur', off);
  }

  // ---------- formatters ----------
  const fmtInt = (v) => Math.round(v).toLocaleString('en-US');
  const fmtM = (v, d) => '$' + (v / 1e6).toFixed(d === undefined ? 0 : d) + 'M';
  const fmtRangeM = (lo, hi) => {
    const a = Math.round(lo / 1e6), b = Math.round(hi / 1e6);
    return a === b ? `$${a}M` : `$${a}–${b}M`;
  };
  const fmtMoney = (v) => '$' + v.toFixed(2);
  const fmtK = (v) => {
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(v % 1e6 === 0 ? 0 : 1) + 'M';
    if (Math.abs(v) >= 1e3) return Math.round(v / 1e3) + 'K';
    return String(v);
  };

  // ---------- 1. segmented bars (Effingham before/after) ----------
  function segmented(container, rows, opts) {
    const c = C();
    const labelW = Math.min(150, container.clientWidth * 0.24);
    const barH = 34, gapY = 30, top = 6;
    const H = top + rows.length * (barH + gapY) - gapY + 30;
    const { s, w } = svgFor(container, H);
    const x0 = labelW, x1 = w - 4, BW = x1 - x0;
    const max = Math.max(...rows.map((r) => r.parts.reduce((a, p) => a + p.value, 0)));
    rows.forEach((row, i) => {
      const y = top + i * (barH + gapY);
      text(s, 0, y + barH / 2 + 5, row.label, { fill: c.ink, 'font-size': 15, 'font-weight': 650 });
      if (row.note) text(s, 0, y + barH / 2 + 22, row.note, { fill: c.ink2, 'font-size': 12.5 });
      const total = row.parts.reduce((a, p) => a + p.value, 0);
      let x = x0;
      row.parts.forEach((p, j) => {
        const pw = (p.value / max) * BW;
        const gap = j < row.parts.length - 1 ? 2 : 0;
        const fill = c[p.color] || p.color;
        const mark = el('path', { d: roundRect(x, y, Math.max(0, pw - gap), barH, 4), fill, class: 'mark' }, s);
        const share = Math.round((p.value / total) * 100);
        const lab = p.inside || `${fmtInt(p.value)} ${p.short || ''}`.trim();
        const tw = measure(lab, 14, 600);
        if (tw + 16 < pw - gap) {
          const ink = p.light ? c.onContext : c.onFill;
          text(s, x + 8, y + barH / 2 + 5, lab, { fill: ink, 'font-size': 14, 'font-weight': 600 });
        }
        const hit = el('rect', { x, y: y - 2, width: Math.max(pw, 6), height: barH + 4, fill: 'transparent' }, s);
        hover(hit, () => [`${fmtInt(p.value)} students (${share}%)`, `${row.label}: ${p.name}`, p.tip || ''], mark);
        x += pw;
      });
    });
    if (opts && opts.axisNote) text(s, x0, H - 6, opts.axisNote, { fill: c.ink2, 'font-size': 12.5 });
  }

  // ---------- 2. line chart (SNAP trend) ----------
  function line(container, pts, opts) {
    const c = C();
    // trend lines are not money the line funds, so they can be drawn in ink instead of the accent
    const ink = opts.tone === 'ink' ? c.ink : c.accent, soft = opts.tone === 'ink' ? c.inkSoft : c.accentSoft;
    const H = opts.height || 300;
    const { s, w } = svgFor(container, H);
    const m = { l: 62, r: opts.right || 130, t: 16, b: 34 };
    const X = (i) => m.l + (i / (pts.length - 1)) * (w - m.l - m.r);
    const ymin = opts.ymin, ymax = opts.ymax;
    const Y = (v) => m.t + (1 - (v - ymin) / (ymax - ymin)) * (H - m.t - m.b);
    // grid + y ticks
    opts.yticks.forEach((v) => {
      el('line', { x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v), stroke: v === ymin ? c.axis : c.grid, 'stroke-width': 1 }, s);
      text(s, m.l - 8, Y(v) + 4, opts.yfmt(v), { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'end' });
    });
    // x ticks
    pts.forEach((p, i) => {
      if (p.tick) text(s, X(i), H - m.b + 20, p.tick, { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'middle' });
    });
    // annotation lines
    (opts.marks || []).forEach((mk) => {
      const i = pts.findIndex((p) => p.key === mk.key);
      if (i < 0) return;
      el('line', { x1: X(i), x2: X(i), y1: m.t, y2: H - m.b, stroke: c.axis, 'stroke-width': 1 }, s);
      text(s, X(i) + 6, H - m.b - 12, mk.label, { fill: c.ink2, 'font-size': 12.5 });
    });
    // area wash + line
    let d = '', a = '';
    pts.forEach((p, i) => { d += (i ? 'L' : 'M') + X(i) + ',' + Y(p.v); });
    a = d + `L${X(pts.length - 1)},${Y(ymin)}L${X(0)},${Y(ymin)}Z`;
    el('path', { d: a, fill: soft, stroke: 'none' }, s);
    el('path', { d, fill: 'none', stroke: ink, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, s);
    // end labels: first and last
    const first = pts[0], last = pts[pts.length - 1];
    [[0, first], [pts.length - 1, last]].forEach(([i, p]) => {
      el('circle', { cx: X(i), cy: Y(p.v), r: 4.5, fill: ink, stroke: c.surface, 'stroke-width': 2 }, s);
    });
    text(s, X(pts.length - 1) + 10, Y(last.v) + 4, opts.yfmtLong(last.v), { fill: c.ink, 'font-size': 14, 'font-weight': 650 });
    text(s, X(pts.length - 1) + 10, Y(last.v) + 21, last.label, { fill: c.ink2, 'font-size': 12.5 });
    // a rising line would run through a label set above its first point, so put that label below
    const firstY = pts.length > 1 && pts[1].v > first.v ? Y(first.v) + 22 : Y(first.v) - 10;
    text(s, X(0) + 8, firstY, `${opts.yfmtLong(first.v)}, ${first.label}`, { fill: c.ink, 'font-size': 13.5, 'font-weight': 600 });
    if (opts.deltaNote) text(s, X(pts.length - 1) + 10, Y(last.v) + 38, opts.deltaNote, { fill: c.ink2, 'font-size': 12.5 });
    if (opts.peakKey) {
      const pi = pts.findIndex((p) => p.key === opts.peakKey);
      if (pi > 0) {
        el('circle', { cx: X(pi), cy: Y(pts[pi].v), r: 4.5, fill: ink, stroke: c.surface, 'stroke-width': 2 }, s);
        text(s, X(pi), Y(pts[pi].v) - 12, opts.peakLabel, { fill: c.ink, 'font-size': 13.5, 'font-weight': 600, 'text-anchor': 'end' });
      }
    }
    // crosshair
    const cross = el('line', { x1: 0, x2: 0, y1: m.t, y2: H - m.b, stroke: c.ink2, 'stroke-width': 1, opacity: 0 }, s);
    const dot = el('circle', { r: 5, fill: ink, stroke: c.surface, 'stroke-width': 2, opacity: 0 }, s);
    const hit = el('rect', { x: m.l, y: m.t, width: w - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' }, s);
    hit.setAttribute('tabindex', '0');
    let fi = pts.length - 1;
    const at = (i, e) => {
      i = Math.max(0, Math.min(pts.length - 1, i));
      fi = i;
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('opacity', 1);
      dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(pts[i].v)); dot.setAttribute('opacity', 1);
      showTip(e, opts.yfmtLong(pts[i].v), pts[i].label, opts.tipExtra ? opts.tipExtra(pts[i], pts) : '');
    };
    hit.addEventListener('pointermove', (e) => {
      const r = s.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * w;
      at(Math.round(((px - m.l) / (w - m.l - m.r)) * (pts.length - 1)), e);
    });
    hit.addEventListener('focus', (e) => at(fi, e));
    hit.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { at(fi - 1, { target: hit }); e.preventDefault(); }
      if (e.key === 'ArrowRight') { at(fi + 1, { target: hit }); e.preventDefault(); }
    });
    const off = () => { cross.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); hideTip(); };
    hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off);
  }

  // ---------- 3. the reimbursement gap by ISP ----------
  function gap(container, R, opts) {
    const c = C();
    const H = 330;
    const { s, w } = svgFor(container, H);
    const m = { l: 56, r: 150, t: 18, b: 44 };
    const xmin = 25, xmax = 70, ymin = 0, ymax = 5.5;
    const X = (v) => m.l + ((v - xmin) / (xmax - xmin)) * (w - m.l - m.r);
    const Y = (v) => m.t + (1 - (v - ymin) / (ymax - ymin)) * (H - m.t - m.b);
    const fed = (isp) => { const cl = Math.min(1, 1.6 * isp / 100); return cl * R.free_lunch + (1 - cl) * R.paid_lunch; };
    [0, 1, 2, 3, 4, 5].forEach((v) => {
      el('line', { x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v), stroke: v === 0 ? c.axis : c.grid }, s);
      text(s, m.l - 8, Y(v) + 4, '$' + v.toFixed(2), { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'end' });
    });
    [25, 30, 40, 50, 60, 62.5, 70].forEach((v) => {
      if (v === 62.5) return;
      text(s, X(v), H - m.b + 18, v + '%', { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'middle' });
    });
    const axisTitle = w < 640 ? 'School\u2019s identified student percentage (ISP)' : 'Identified student percentage (ISP): share of students certified for free meals without an application';
    text(s, (m.l + w - m.r) / 2, H - 6, axisTitle, { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'middle' });
    // gap area between free rate and federal line
    let top = '', bot = '';
    const steps = 90;
    for (let k = 0; k <= steps; k++) {
      const isp = xmin + (k / steps) * (xmax - xmin);
      top += (k ? 'L' : 'M') + X(isp) + ',' + Y(R.free_lunch);
      bot = `L${X(isp)},${Y(fed(isp))}` + bot;
    }
    el('path', { d: top + bot.replace(/^L/, 'L') + 'Z', fill: c.highlight, stroke: 'none' }, s);
    // free-rate line
    el('line', { x1: X(xmin), x2: X(xmax), y1: Y(R.free_lunch), y2: Y(R.free_lunch), stroke: c.ink2, 'stroke-width': 1.5 }, s);
    text(s, X(xmax) + 8, Y(R.free_lunch) + 4, `Free rate $${R.free_lunch.toFixed(2)}`, { fill: c.ink, 'font-size': 13.5, 'font-weight': 600 });
    text(s, X(xmax) + 8, Y(R.free_lunch) + 20, 'what a free lunch earns', { fill: c.ink2, 'font-size': 12.5 });
    // federal line
    let d = '';
    for (let k = 0; k <= steps; k++) { const isp = xmin + (k / steps) * (xmax - xmin); d += (k ? 'L' : 'M') + X(isp) + ',' + Y(fed(isp)); }
    el('path', { d, fill: 'none', stroke: c.accent, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, s);
    text(s, X(xmax) + 8, Y(R.free_lunch) + 46, 'Federal payment', { fill: c.ink, 'font-size': 13.5, 'font-weight': 600 });
    text(s, X(xmax) + 8, Y(R.free_lunch) + 62, 'per CEP lunch', { fill: c.ink2, 'font-size': 12.5 });
    // threshold
    el('line', { x1: X(62.5), x2: X(62.5), y1: m.t, y2: H - m.b, stroke: c.axis }, s);
    text(s, X(62.5) - 6, Y(1.0), 'At 62.5% and above,', { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'end' });
    text(s, X(62.5) - 6, Y(1.0) + 16, 'every meal earns the free rate', { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'end' });
    // gap label
    text(s, X(25) + 10, Y(R.free_lunch) + 26, 'The gap HSMA', { fill: c.ink, 'font-size': 14, 'font-weight': 650 });
    text(s, X(25) + 10, Y(R.free_lunch) + 44, 'would pay', { fill: c.ink, 'font-size': 14, 'font-weight': 650 });
    // annotated points
    (opts.points || []).forEach((p) => {
      const fy = fed(p.isp);
      el('line', { x1: X(p.isp), x2: X(p.isp), y1: Y(fy), y2: Y(R.free_lunch), stroke: c.ink, 'stroke-width': 1 }, s);
      const ly = Y(fy) + (p.dy || 40);
      el('line', { x1: X(p.isp), x2: X(p.isp), y1: Y(fy) + 6, y2: ly - 14, stroke: c.ink2, 'stroke-width': 1 }, s);
      el('circle', { cx: X(p.isp), cy: Y(fy), r: 5, fill: c.accent, stroke: c.surface, 'stroke-width': 2 }, s);
      text(s, X(p.isp), ly, p.label, { fill: c.ink, 'font-size': 13, 'font-weight': 600, 'text-anchor': 'middle' });
      if (p.label2) text(s, X(p.isp), ly + 16, p.label2, { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'middle' });
    });
    // crosshair
    const cross = el('line', { y1: m.t, y2: H - m.b, stroke: c.ink2, opacity: 0 }, s);
    const hit = el('rect', { x: X(xmin), y: m.t, width: X(xmax) - X(xmin), height: H - m.t - m.b, fill: 'transparent' }, s);
    hit.setAttribute('tabindex', '0');
    let cur = 40;
    const at = (isp, e) => {
      isp = Math.max(25, Math.min(70, Math.round(isp)));
      cur = isp;
      cross.setAttribute('x1', X(isp)); cross.setAttribute('x2', X(isp)); cross.setAttribute('opacity', 1);
      const f = fed(isp), g = R.free_lunch - f;
      showTip(e, `${fmtMoney(f)} federal per lunch`, `ISP ${isp}%: ${Math.min(100, Math.round(isp * 1.6))}% of meals paid at the free rate`, g > 0.005 ? `Gap: ${fmtMoney(g)} per lunch` : 'No gap');
    };
    hit.addEventListener('pointermove', (e) => { const r = s.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * w; at(xmin + ((px - m.l) / (w - m.l - m.r)) * (xmax - xmin), e); });
    hit.addEventListener('focus', (e) => at(cur, e));
    hit.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { at(cur - 1, { target: hit }); e.preventDefault(); } if (e.key === 'ArrowRight') { at(cur + 1, { target: hit }); e.preventDefault(); } });
    const off = () => { cross.setAttribute('opacity', 0); hideTip(); };
    hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off);
  }

  // ---------- 4. ranked bars with optional ranges ----------
  function ranked(container, rows, opts) {
    const c = C();
    const barH = 22, rowH = opts.rowH || 46, top = 4;
    const H = top + rows.length * rowH + 26;
    const { s, w } = svgFor(container, H);
    const labelW = Math.min(opts.labelW || 260, w * 0.42);
    const x0 = labelW + 8, x1 = w - (opts.right || 120);
    const max = opts.max || Math.max(...rows.map((r) => r.hi || r.v));
    const X = (v) => x0 + (v / max) * (x1 - x0);
    (opts.ticks || []).forEach((v) => {
      el('line', { x1: X(v), x2: X(v), y1: top, y2: H - 22, stroke: v === 0 ? c.axis : c.grid }, s);
      text(s, X(v), H - 6, opts.tfmt(v), { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'middle' });
    });
    rows.forEach((r, i) => {
      const y = top + i * rowH + (rowH - barH) / 2;
      const strong = !!r.accent;
      const t1 = text(s, labelW, y + barH / 2 - (r.sub ? 2 : -5), r.label, { fill: c.ink, 'font-size': 14.5, 'font-weight': strong ? 700 : 500, 'text-anchor': 'end' });
      if (r.sub) text(s, labelW, y + barH / 2 + 14, r.sub, { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'end' });
      const fill = strong ? c.accent : c.context;
      const lo = r.lo !== undefined ? r.lo : r.v;
      const mark = el('path', { d: hbarPath(X(0), y, X(lo) - X(0), barH, 4), fill, class: 'mark' }, s);
      if (r.hi !== undefined && r.hi > lo) {
        el('path', { d: hbarPath(X(lo) + 2, y, X(r.hi) - X(lo) - 2, barH, 4), fill: strong ? c.accentMid : c.context2 }, s);
      }
      const end = X(r.hi !== undefined ? r.hi : r.v);
      text(s, end + 8, y + barH / 2 + 5, r.valueLabel, { fill: c.ink, 'font-size': 14, 'font-weight': strong ? 700 : 500 });
      const hit = el('rect', { x: 0, y: y - (rowH - barH) / 2 + 2, width: w, height: rowH - 4, fill: 'transparent' }, s);
      hover(hit, () => [r.valueLabel, r.label, r.tip || ''], mark);
      void t1;
    });
  }

  // ---------- 5. the cost ladder (waterfall with the $67M line) ----------
  function ladder(container, tiers, opts) {
    const c = C();
    const rowH = 58, barH = 24, top = 30;
    const H = top + tiers.length * rowH + 30;
    const { s, w } = svgFor(container, H);
    const labelW = Math.min(250, w * 0.34);
    const x0 = labelW + 10, x1 = w - 20;
    const max = 320e6;
    const X = (v) => x0 + (v / max) * (x1 - x0);
    [0, 50e6, 100e6, 150e6, 200e6, 250e6, 300e6].forEach((v) => {
      el('line', { x1: X(v), x2: X(v), y1: top - 6, y2: H - 26, stroke: v === 0 ? c.axis : c.grid }, s);
      text(s, X(v), H - 8, v === 0 ? '$0' : '$' + v / 1e6 + 'M', { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'middle' });
    });
    // reached zone
    const B = opts.budget;
    el('rect', { x: X(0), y: top - 6, width: X(B) - X(0), height: tiers.length * rowH + 2, fill: c.highlight, opacity: 0.9 }, s);
    let prevHi = 0;
    tiers.forEach((t, i) => {
      const y = top + i * rowH + (rowH - barH) / 2;
      text(s, labelW, y + 8, t.name, { fill: c.ink, 'font-size': 14.5, 'font-weight': t.tier <= 3 ? 700 : 500, 'text-anchor': 'end' });
      text(s, labelW, y + 25, t.sub, { fill: c.ink2, 'font-size': 12.5, 'text-anchor': 'end' });
      const a = prevHi, b = t.cum_hi;
      let mark;
      if (t.tier <= 3) {
        mark = el('path', { d: roundRect(X(a) + 1, y, X(b) - X(a) - 2, barH, 4), fill: c.accent, class: 'mark' }, s);
      } else if (a < B && b > B) {
        el('path', { d: roundRect(X(a) + 1, y, X(B) - X(a) - 1, barH, 4), fill: c.accentMid }, s);
        mark = el('path', { d: roundRect(X(B) + 1, y, X(b) - X(B) - 2, barH, 4), fill: c.context, class: 'mark' }, s);
      } else {
        mark = el('path', { d: roundRect(X(a) + 1, y, X(b) - X(a) - 2, barH, 4), fill: c.context, class: 'mark' }, s);
      }
      const lab = fmtRangeM(t.lo, t.hi);
      const lw = measure(lab, 13.5, 650);
      // keep the label clear of the budget line: if it would cross it, start just past the line
      let bx = X(b) + 8;
      if (bx < X(B) + 4 && bx + lw > X(B) - 4) bx = X(B) + 8;
      if (bx + lw < w) text(s, bx, y + barH / 2 + 5, lab, { fill: c.ink, 'font-size': 13.5, 'font-weight': 650 });
      else text(s, X(a) - 8, y + barH / 2 + 5, lab, { fill: c.ink, 'font-size': 13.5, 'font-weight': 650, 'text-anchor': 'end' });
      const hit = el('rect', { x: 0, y: top + i * rowH, width: w, height: rowH, fill: 'transparent' }, s);
      hover(hit, () => [`${lab} a year`, `${t.name}: ${fmtInt(t.sites)} schools, ${fmtInt(t.students)} students`, `Running total ${fmtRangeM(t.cum_lo, t.cum_hi)}`], mark);
      prevHi = b;
    });
    el('line', { x1: X(B), x2: X(B), y1: top - 14, y2: H - 26, stroke: c.highlightLine, 'stroke-width': 2 }, s);
    text(s, X(B) + 6, top - 14, opts.budgetLabel, { fill: c.ink, 'font-size': 13.5, 'font-weight': 700 });
  }

  // ---------- 6. one whole split into parts (tall segmented bar) ----------
  function share(container, parts) {
    const c = C();
    const H = 64;
    const { s, w } = svgFor(container, H);
    const total = parts.reduce((a, p) => a + p.v, 0);
    let x = 0;
    parts.forEach((p, i) => {
      const pw = (p.v / total) * w;
      const gapW = i < parts.length - 1 ? 2 : 0;
      const fill = c[p.color] || p.color;
      const mark = el('path', { d: roundRect(x, 4, Math.max(0, pw - gapW), 40, 4), fill, class: 'mark' }, s);
      const ink = p.light ? c.onContext : c.onFill;
      const lab = [p.inside, p.short].find((t) => t && measure(t, 15, 650) + 20 < pw);
      if (lab) text(s, x + 10, 29, lab, { fill: ink, 'font-size': 15, 'font-weight': 650 });
      const hit = el('rect', { x, y: 0, width: pw, height: 48, fill: 'transparent' }, s);
      hover(hit, () => [p.value, p.name, p.tip || ''], mark);
      x += pw;
    });
    text(s, 0, H - 2, '', {});
  }

  window.HSMAcharts = { segmented, line, gap, ranked, ladder, share, fmtInt, fmtM, fmtRangeM, fmtK, fmtMoney };
})();
