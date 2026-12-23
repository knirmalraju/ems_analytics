/* Tiny SVG chart kit — returns HTML strings. Hover text lives in data-tip attributes. */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const moneyK = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return s + '$' + (a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e4 ? Math.round(a / 1e3) + 'k' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'k' : Math.round(a)); };
const num = (n, d = 0) => (+n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], DOWL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayDate = (d) => new Date(d * 864e5);
const fmtDay = (d, y) => { const t = dayDate(d); return MON[t.getUTCMonth()] + ' ' + t.getUTCDate() + (y ? ', ' + t.getUTCFullYear() : ''); };
const fmtHour = (h) => { const hh = Math.floor(h), m = Math.round((h - hh) * 60); return ((hh + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (hh < 12 ? ' AM' : ' PM'); };

const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  analytics: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>',
  rooms: '<path d="M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17"/><path d="M3 21h18M12 12h.01"/><path d="M16 8h3a1 1 0 0 1 1 1v12"/>',
  discounts: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  bookings: '<rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M8 3v3M16 3v3M8 14h3"/>',
  reports: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l2 2 4-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21a2 2 0 0 0 4 0"/>', moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', up: '<path d="M7 17 17 7M8 7h9v9"/>', down: '<path d="M7 7l10 10M17 8v9H8"/>',
  check: '<path d="m5 12 5 5L20 7"/>', alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>', bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  chat: '<path d="M21 12a8.5 8.5 0 0 1-12.2 7.6L3.5 21l1.5-4.9A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>', send: '<path d="M21.5 2.5 10.5 13.5M21.5 2.5l-7 19-4-8.5-8.5-4z"/>', slides: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', chev: '<path d="m6 9 6 6 6-6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>', print: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7"/>',
};
const icon = (n, c = '') => `<svg class="ico ${c}" viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;

function niceMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }

function mono(pts) { // monotone cubic path through [x,y] points
  const n = pts.length; if (!n) return ''; if (n < 3) return 'M' + pts.map((p) => p.join(',')).join('L');
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (m[i] === 0) { t[i] = t[i + 1] = 0; } else { const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; } } }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) d += `C${pts[i][0] + dx[i] / 3},${pts[i][1] + (t[i] * dx[i]) / 3} ${pts[i + 1][0] - dx[i] / 3},${pts[i + 1][1] - (t[i + 1] * dx[i]) / 3} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  return d;
}

function spark(vals, { w = 96, h = 34, color = 'var(--ink2)', tip } = {}) {
  if (!vals.length) return '';
  const mx = Math.max(...vals), mn = Math.min(...vals), r = mx - mn || 1, n = vals.length;
  const pts = vals.map((v, i) => [2 + (i * (w - 4)) / Math.max(1, n - 1), h - 3 - ((v - mn) / r) * (h - 8)]);
  const d = mono(pts);
  const lp = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path class="sa" d="${d}L${w - 2},${h}L2,${h}Z" fill="${color}" fill-opacity=".08"/><path class="l" pathLength="1" d="${d}" style="stroke:${color}"/><circle class="ep" cx="${lp[0]}" cy="${lp[1]}" r="2.6" style="fill:${color}"/><circle class="ping" cx="${lp[0]}" cy="${lp[1]}" r="2.6" style="fill:${color}"/>${tip ? pts.map((p, i) => `<g class="hv"><rect x="${p[0] - (w - 4) / Math.max(1, n - 1) / 2}" y="0" width="${(w - 4) / Math.max(1, n - 1)}" height="${h}" fill="transparent" data-tip="${esc(tip(i))}"/><circle class="pt" cx="${p[0]}" cy="${p[1]}" r="3.2" fill="var(--card)" stroke="${color}" stroke-width="1.8"/></g>`).join('') : ''}</svg>`;
}

function miniBars(vals, { w = 70, h = 22, hi = -1, tips } = {}) {
  const mx = Math.max(...vals, 1), bw = w / vals.length;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${vals.map((v, i) => { const bh = Math.max(2, (v / mx) * h); return `<rect class="mb" style="--d:${i * 40}ms" x="${i * bw + 1}" y="${h - bh}" width="${bw - 2.5}" height="${bh}" rx="1.5" fill="${i === (hi < 0 ? vals.length - 1 : hi) ? 'var(--acc)' : 'var(--line2)'}"${tips ? ` data-tip="${esc(tips[i])}"` : ''}/>`; }).join('')}</svg>`;
}

function line({ labels, series, w = 760, h = 250, fmtY = moneyK, fmtV, tip, xEvery, labelPts = true }) {
  const named = series.filter((x) => x.name), lg = named.length ? 20 : 0;
  const pl = 44, pr = 16, pt = 14 + lg + (labelPts ? 10 : 0), pb = 26, n = labels.length, fv = fmtV || fmtY;
  const mx = niceMax(Math.max(1, ...series.flatMap((x) => x.vals.filter((v) => v != null))) * 1.04);
  const X = (i) => pl + (n < 2 ? (w - pl - pr) / 2 : (i * (w - pl - pr)) / (n - 1)), Y = (v) => pt + (h - pt - pb) * (1 - v / mx);
  let g = '', t = '';
  for (let k = 0; k <= 4; k++) { const v = (mx * k) / 4, y = Y(v); g += `<line x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}"/>`; t += `<text x="${pl - 8}" y="${y + 3.5}" text-anchor="end">${fmtY(v)}</text>`; }
  const need = Math.ceil((Math.max(...labels.map((l) => String(l).length)) * 6.4 + 8) / Math.max(1, (w - pl - pr) / Math.max(1, n - 1))), every = Math.max(xEvery || Math.ceil(n / 7), need, 1);
  labels.forEach((l, i) => { if (i % every === 0) t += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(l)}</text>`; });
  let paths = '', pills = '';
  series.forEach((s, si) => {
    const pts = s.vals.map((v, i) => (v == null ? null : [X(i), Y(v)])).filter(Boolean), d = mono(pts);
    if (s.area && pts.length) paths += `<defs><linearGradient id="ga${si}${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".22"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${pts[pts.length - 1][0]},${Y(0)}L${pts[0][0]},${Y(0)}Z" fill="url(#ga${si}${w})" class="ar"/>`;
    paths += `<path class="${s.dash ? 'ln2' : 'ln'}" ${s.dash ? '' : 'pathLength="1"'} d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.dash ? 1.4 : 2.2}" ${s.dash ? 'stroke-dasharray="4 4"' : ''} stroke-linecap="round"/>`;
    if (!s.dash && pts.length) {
      const lp = pts[pts.length - 1]; paths += `<circle class="ep" cx="${lp[0]}" cy="${lp[1]}" r="3.6" fill="${s.color}"/><circle class="ping" cx="${lp[0]}" cy="${lp[1]}" r="3.6" fill="${s.color}"/>`;
      if (labelPts) { // label the highest and the latest point
        const ok = s.vals.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0), top = ok.reduce((a, i) => (s.vals[i] > s.vals[a] ? i : a), ok[0]);
        new Set([top, ok[ok.length - 1]]).forEach((i) => {
          const txt = fv(s.vals[i]), wd = txt.length * 6.2 + 12; let x = Math.min(Math.max(X(i), pl + wd / 2), w - pr - wd / 2), y = s.area || si === 0 ? Y(s.vals[i]) - 17 : Y(s.vals[i]) + 7;
          y = Math.max(pt - 12, Math.min(y, h - pb - 16));
          pills += `<g class="pl"><rect x="${x - wd / 2}" y="${y}" width="${wd}" height="16" rx="8" fill="var(--card)" stroke="${s.color}" stroke-width="1.2"/><text x="${x}" y="${y + 11.5}" text-anchor="middle" style="fill:var(--ink);font-weight:700;font-size:10px">${txt}</text></g>`;
        });
      }
    }
  });
  let leg = '', lx = pl;
  named.forEach((s) => { leg += `<line x1="${lx}" x2="${lx + 16}" y1="9" y2="9" stroke="${s.color}" stroke-width="2.4" ${s.dash ? 'stroke-dasharray="4 3"' : ''} stroke-linecap="round"/><text x="${lx + 21}" y="12.5" style="fill:var(--ink2);font-weight:600">${esc(s.name)}</text>`; lx += s.name.length * 6.3 + 40; });
  const bw = (w - pl - pr) / Math.max(1, n - 1);
  let hv = '';
  for (let i = 0; i < n; i++) {
    hv += `<g class="hv"><rect x="${X(i) - bw / 2}" y="${pt}" width="${bw}" height="${h - pt - pb}" data-tip="${esc(tip(i))}"/><line class="xl" x1="${X(i)}" x2="${X(i)}" y1="${pt}" y2="${h - pb}"/>` +
      series.map((s) => (s.vals[i] == null ? '' : `<circle class="pt" cx="${X(i)}" cy="${Y(s.vals[i])}" r="4.2" fill="var(--card)" stroke="${s.color}" stroke-width="2"/>`)).join('') + '</g>';
  }
  return `<svg class="ch" viewBox="0 0 ${w} ${h}">${leg}<g class="grid">${g}</g>${t}${paths}${pills}${hv}</svg>`;
}

function bars({ labels, vals, w = 520, h = 210, target, targetLabel, tip, fmtY = (v) => num(v), fmtV, valueLabels = true, peak = true, hi, color }) {
  const pl = 34, pr = 6, pt = 22, pb = 24, n = labels.length, mx = niceMax(Math.max(1, ...vals, target || 0) * 1.05);
  const Y = (v) => pt + (h - pt - pb) * (1 - v / mx), cw = (w - pl - pr) / n, bw = Math.min(46, cw * 0.62);
  let g = '', t = '';
  for (let k = 0; k <= 3; k++) { const v = (mx * k) / 3, y = Y(v); g += `<line x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}"/>`; t += `<text x="${pl - 7}" y="${y + 3.5}" text-anchor="end">${fmtY(v)}</text>`; }
  const pk = hi != null ? hi : peak ? vals.indexOf(Math.max(...vals)) : -1;
  const b = vals.map((v, i) => { const x = pl + cw * i + (cw - bw) / 2, y = Y(v), bh = Math.max(2, h - pb - y); return `<rect class="bar ${i === pk ? 'peak' : ''}" x="${x}" y="${h - pb - bh}" width="${bw}" height="${bh}" rx="6" style="--d:${i * 55}ms;${color && i !== pk ? `fill:${color}` : ''}" data-tip="${esc(tip ? tip(i) : labels[i] + ': ' + fmtY(v))}"/><text x="${x + bw / 2}" y="${h - 7}" text-anchor="middle">${esc(labels[i])}</text>${valueLabels && n <= 16 && v > 0 ? `<text class="vl ${i === pk ? 'pk' : ''}" x="${x + bw / 2}" y="${h - pb - bh - 5}" text-anchor="middle">${(fmtV || fmtY)(v)}</text>` : ''}`; }).join('');
  let tl = '';
  if (target != null) { const y = Y(target); tl = `<line x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}" stroke="var(--dark)" stroke-dasharray="3 3" stroke-width="1.2"/><rect x="${pl}" y="${y - 20}" width="${(targetLabel || '').length * 6.4 + 16}" height="19" rx="6" fill="var(--dark)"/><text x="${pl + 8}" y="${y - 7}" style="fill:var(--main);font-weight:600">${esc(targetLabel || '')}</text>`; }
  return `<svg class="ch" viewBox="0 0 ${w} ${h}"><g class="grid">${g}</g>${t}${b}${tl}</svg>`;
}

function groupBars({ labels, a, b, w = 760, h = 250, fmtY = moneyK, tip, ca = 'var(--acc4)', cb = 'var(--acc)', colors, legend, valueLabels = true }) {
  valueLabels = valueLabels && labels.length <= 16;
  const n = labels.length, both = n <= 8, lg = legend ? 20 : 0, pl = 44, pr = 8, pt = 14 + lg + (valueLabels ? 8 : 0), pb = 26, mx = niceMax(Math.max(1, ...a, ...b) * 1.05);
  const Y = (v) => pt + (h - pt - pb) * (1 - v / mx), cw = (w - pl - pr) / n, bw = both ? Math.min(34, cw * 0.38) : Math.min(22, cw * 0.36);
  let g = '', t = '';
  for (let k = 0; k <= 4; k++) { const v = (mx * k) / 4, y = Y(v); g += `<line x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}"/>`; t += `<text x="${pl - 8}" y="${y + 3.5}" text-anchor="end">${fmtY(v)}</text>`; }
  const step = Math.max(1, Math.ceil((Math.max(...labels.map((l) => String(l).length)) * 6.4 + 8) / cw));
  const lab = (x, v, y) => (valueLabels && v > 0 ? `<text class="vl" x="${x}" y="${y - 5}" text-anchor="middle" style="font-size:9.5px">${fmtY(v)}</text>` : '');
  const body = labels.map((l, i) => { const x0 = pl + cw * i + cw / 2, ha = Math.max(1, h - pb - Y(a[i])), hb = Math.max(1, h - pb - Y(b[i])), c = colors ? colors[i % colors.length] : null;
    return `<g class="hv"><rect x="${pl + cw * i}" y="${pt}" width="${cw}" height="${h - pt - pb}" data-tip="${esc(tip(i))}"/><rect class="gb" style="--d:${i * 45}ms" x="${x0 - bw - 1.5}" y="${h - pb - ha}" width="${bw}" height="${ha}" rx="5" fill="${c || ca}" ${c ? 'fill-opacity=".38"' : ''}/><rect class="gb" style="--d:${i * 45 + 90}ms" x="${x0 + 1.5}" y="${h - pb - hb}" width="${bw}" height="${hb}" rx="5" fill="${c || cb}"/></g>${both ? lab(x0 - bw / 2 - 1.5, a[i], h - pb - ha) : ''}${lab(x0 + bw / 2 + 1.5, b[i], h - pb - hb)}${i % step === 0 ? `<text x="${x0}" y="${h - 7}" text-anchor="middle">${esc(l)}</text>` : ''}`; }).join('');
  const leg = legend ? `<rect x="${pl}" y="2" width="10" height="10" rx="3" fill="${colors ? '#8a8a85' : ca}" ${colors ? 'fill-opacity=".38"' : ''}/><text x="${pl + 15}" y="11" style="fill:var(--ink2);font-weight:600">${esc(legend[0])}</text><rect x="${pl + 24 + legend[0].length * 6.3}" y="2" width="10" height="10" rx="3" fill="${colors ? '#8a8a85' : cb}"/><text x="${pl + 39 + legend[0].length * 6.3}" y="11" style="fill:var(--ink2);font-weight:600">${esc(legend[1])}</text>` : '';
  return `<svg class="ch" viewBox="0 0 ${w} ${h}">${leg}<g class="grid">${g}</g>${t}${body}</svg>`;
}

function donut({ items, size = 170, center, fmt = moneyK, labels = true }) {
  const tot = items.reduce((a, b) => a + b.val, 0) || 1, R = 70, r = 48, cx = 95, cy = 95; let a0 = -Math.PI / 2, ring = '', out = '';
  items.forEach((it, k) => {
    const f = it.val / tot, am = a0 + f * Math.PI, a1 = a0 + f * Math.PI * 2 - (items.length > 1 ? 0.025 : 0), lg = a1 - a0 > Math.PI ? 1 : 0, p = (a, rr) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    if (f > 0.9995) ring += `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="${it.color}" stroke-width="${R - r}"/>`;
    else if (f > 0) ring += `<path d="M${p(a0, R)}A${R},${R} 0 ${lg} 1 ${p(a1, R)}L${p(a1, r)}A${r},${r} 0 ${lg} 0 ${p(a0, r)}Z" fill="${it.color}" data-tip="${esc(it.tip || it.label + ' · ' + pct(f, 1))}" class="dseg" style="cursor:pointer;--d:${k * 110}ms"/>`;
    if (f >= 0.07) { const [x, y] = p(am, (R + r) / 2); out += `<text class="dp" x="${x}" y="${y + 3.5}" text-anchor="middle">${Math.round(f * 100)}%</text>`; }
    if (labels && f > 0.02 && f < 0.9995) {
      const c = Math.cos(am), sn = Math.sin(am), [x1, y1] = p(am, R + 3), [x2, y2] = p(am, R + 11), tx = cx + (R + 15) * c, anchor = c > 0.2 ? 'start' : c < -0.2 ? 'end' : 'middle';
      const ty = sn < -0.6 ? cy + (R + 14) * sn - 12 : sn > 0.6 ? cy + (R + 14) * sn + 6 : cy + (R + 14) * sn - 3, nm = it.label.replace(/^SkySong /, ''), nm2 = nm.length > 15 ? nm.slice(0, 14) + '…' : nm;
      out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${it.color}" stroke-width="1.4"/><text class="dl" x="${tx}" y="${ty + 3}" text-anchor="${anchor}">${esc(nm2)}</text><text class="dv" x="${tx}" y="${ty + 15}" text-anchor="${anchor}">${fmt(it.val)}</text>`;
    }
    a0 += f * Math.PI * 2;
  });
  const vb = labels ? '-62 0 314 190' : '0 0 190 190', wd = labels ? (size * 314) / 190 : size;
  return `<svg class="dnw" viewBox="${vb}" width="${wd}" height="${size}" style="max-width:100%;height:auto"><g class="dn" style="transform-origin:95px 95px">${ring}</g>${out}${center ? `<text x="95" y="92" text-anchor="middle" style="font:700 20px var(--font);fill:var(--ink)">${center[0]}</text><text x="95" y="110" text-anchor="middle" style="font:500 11px var(--font);fill:var(--mute)">${center[1]}</text>` : ''}</svg>`;
}

const lvl = (v, mx) => (v <= 0 ? 0 : Math.min(4, 1 + Math.floor((v / mx) * 3.999)));

/** GitHub-style calendar. counts: {dayIdx: n}. Mondays on top. */
function calendar({ from, to, counts, cell = 11, gap = 3, tip, labels = true, w }) {
  const mx = Math.max(1, ...Object.values(counts)), dow0 = (dayDate(from).getUTCDay() + 6) % 7, start = from - dow0;
  const weeks = Math.ceil((to - start + 1) / 7), pl = labels ? 26 : 0, pt = labels ? 16 : 0, s = cell + gap;
  const W = pl + weeks * s, H = pt + 7 * s; let out = '', mlab = '', last = -1;
  for (let wk = 0; wk < weeks; wk++) for (let d = 0; d < 7; d++) {
    const day = start + wk * 7 + d; if (day < from || day > to) continue;
    const v = counts[day] || 0, m = dayDate(day).getUTCMonth();
    if (labels && d === 0 && m !== last && dayDate(day).getUTCDate() <= 7) { mlab += `<text x="${pl + wk * s}" y="10">${MON[m]}</text>`; last = m; }
    out += `<rect class="hcell lvl${lvl(v, mx)}" style="--d:${wk * 12 + d * 5}ms" data-day="${day}" x="${pl + wk * s}" y="${pt + d * s}" width="${cell}" height="${cell}" rx="${cell > 8 ? 3 : 2}" data-tip="${esc(tip(day, v))}"/>`;
  }
  const dl = labels ? [0, 2, 4].map((d) => `<text x="0" y="${pt + d * s + cell - 1}">${DOW[d]}</text>`).join('') : '';
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" style="max-width:${w || '100%'}">${mlab}${dl}${out}</svg>`;
}

/** Isometric 3-D bars of the same calendar data. */
function iso3d({ from, to, counts, tip }) {
  const mx = Math.max(1, ...Object.values(counts)), dow0 = (dayDate(from).getUTCDay() + 6) % 7, start = from - dow0, weeks = Math.ceil((to - start + 1) / 7);
  const cw = 7.2, ch = 3.6, maxH = 92, cells = [];
  for (let wk = 0; wk < weeks; wk++) for (let d = 0; d < 7; d++) { const day = start + wk * 7 + d; if (day < from || day > to) continue; cells.push({ wk, d, day, v: counts[day] || 0 }); }
  cells.sort((a, b) => a.wk + a.d - (b.wk + b.d) || a.d - b.d);
  const ox = 8 * cw + 6, oy = maxH + 6; let out = '', idx = 0;
  const shade = ['var(--heat0)', 'var(--heat1)', 'var(--heat2)', 'var(--heat3)', 'var(--heat4)'];
  for (const c of cells) {
    const x = ox + (c.wk - c.d) * cw, y = oy + (c.wk + c.d) * ch, hh = c.v ? 2 + (c.v / mx) * maxH : 0, col = shade[lvl(c.v, mx)], yt = y - hh;
    const top = `${x},${yt} ${x + cw},${yt + ch} ${x},${yt + 2 * ch} ${x - cw},${yt + ch}`;
    let sides = '';
    if (hh) sides = `<polygon points="${x - cw},${yt + ch} ${x},${yt + 2 * ch} ${x},${y + 2 * ch} ${x - cw},${y + ch}" fill="${col}" style="filter:brightness(.82)"/><polygon points="${x + cw},${yt + ch} ${x},${yt + 2 * ch} ${x},${y + 2 * ch} ${x + cw},${y + ch}" fill="${col}" style="filter:brightness(.68)"/>`;
    out += `<g class="hcell iso" data-tip="${esc(tip(c.day, c.v))}" data-dk="1" style="--d:${(idx++) * 3}ms">${sides}<polygon points="${top}" fill="${col}" stroke="var(--card)" stroke-width=".4"/></g>`;
  }
  const W = ox + (weeks + 1) * cw, H = oy + (weeks + 7) * ch + 6;
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" style="max-height:300px">${out}</svg>`;
}

/** Ribbon / flow chart: stages [{label,val}] */
function flow({ stages, w = 420, h = 230 }) {
  const n = stages.length, top = 34, bot = 26, mh = h - top - bot, cy = top + mh / 2, mx = Math.max(1, stages[0].val), pad = 36, sx = (w - pad * 2) / (n - 1);
  const H = (v) => Math.max(8, (v / mx) * mh * 0.96), X = (i) => pad + i * sx;
  let rib = '', lab = '';
  for (let i = 0; i < n - 1; i++) {
    const a = H(stages[i].val), b = H(stages[i + 1].val), x0 = X(i), x1 = X(i + 1), m = (x0 + x1) / 2;
    rib += `<path d="M${x0},${cy - a / 2}C${m},${cy - a / 2} ${m},${cy - b / 2} ${x1},${cy - b / 2}L${x1},${cy + b / 2}C${m},${cy + b / 2} ${m},${cy + a / 2} ${x0},${cy + a / 2}Z" fill="var(--acc)" opacity="${0.16 + 0.2 * i + 0.1}" data-tip="${esc(`<div class="th">${esc(stages[i].label)} → ${esc(stages[i + 1].label)}</div><div class="big2">${moneyK(stages[i].val)} → ${moneyK(stages[i + 1].val)}</div><div class="th">${pct(stages[i].val ? stages[i + 1].val / stages[i].val : 0)} carried through · ${moneyK(stages[i].val - stages[i + 1].val)} dropped</div>`)}"/>`;
  }
  stages.forEach((s, i) => {
    const x = X(i), hh = H(s.val); const txt = moneyK(s.val), tw = txt.length * 6.6 + 16;
    lab += `<line x1="${x}" x2="${x}" y1="${cy - hh / 2}" y2="${cy + hh / 2}" stroke="var(--acc)" stroke-width="2"/><g><rect x="${x - tw / 2}" y="${cy - 11}" width="${tw}" height="22" rx="11" fill="var(--card)" stroke="var(--line2)"/><text x="${x}" y="${cy + 4}" text-anchor="middle" class="flowlabel">${txt}</text></g>` +
      `<text x="${x}" y="${h - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" ${i === 0 ? `transform="translate(${-pad + 2},0)"` : i === n - 1 ? `transform="translate(${pad - 2},0)"` : ''}>${esc(s.label)}</text>` +
      (i ? `<text x="${x}" y="22" text-anchor="middle" style="fill:var(--mute)">${pct(s.val / mx)}</text>` : '');
  });
  return `<svg class="ch" viewBox="0 0 ${w} ${h}"><g class="fr">${rib}</g><g class="fl">${lab}</g></svg>`;
}

function heatTable({ rows, cols, get, fmt = (v) => num(v), rowLabel, colLabel, tip, cellH = 22, showVals = true }) {
  const sv = showVals && cols.length <= 12 && cellH >= 22;
  let mx = 0; const m = rows.map((r) => cols.map((c) => { const v = get(r, c); if (v > mx) mx = v; return v; }));
  return `<div class="heat" style="grid-template-columns:${rowLabel ? '120px ' : ''}repeat(${cols.length},1fr);gap:3px">` +
    (rowLabel ? '<div></div>' : '') + cols.map((c, ci) => `<div style="font-size:10.5px;color:var(--mute);text-align:center;white-space:nowrap">${ci % (cols.length > 14 ? 2 : 1) === 0 ? esc(colLabel(c)) : ''}</div>`).join('') +
    rows.map((r, ri) => (rowLabel ? `<div style="font-size:11.5px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;align-self:center">${esc(rowLabel(r))}</div>` : '') +
      cols.map((c, ci) => { const v = m[ri][ci], l = lvl(v, mx); return `<div class="c lvl${l}" style="aspect-ratio:auto;height:${cellH}px;--d:${(ri + ci) * 16}ms;${sv ? `display:grid;place-items:center;font:600 10px var(--font);color:${l >= 3 ? '#fff' : 'var(--ink2)'}` : ''}" data-tip="${esc(tip(r, c, v))}">${sv && v > 0 ? fmt(v) : ''}</div>`; }).join('')).join('') + '</div>';
}

export { esc, money, moneyK, num, pct, MON, DOW, DOWL, dayDate, fmtDay, fmtHour, icon, ICONS, spark, miniBars, line, bars, groupBars, donut, calendar, iso3d, flow, heatTable };
