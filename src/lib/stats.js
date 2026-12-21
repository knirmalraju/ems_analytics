import { money, pct, num, MON, DOWL, dayDate, fmtDay, fmtHour } from './charts';

export const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const SEGCOL = ['#e5421b', '#141414', '#f5ae96', '#9a9a95', '#5a5a56', '#c9c9c4'];
export const dow = (day) => (dayDate(day).getUTCDay() + 6) % 7;
export const monthName = (m) => MONL[+m.slice(5) - 1];
export const monthShort = (m) => MON[+m.slice(5) - 1];

export function buildModel(p) {
  const B = p.rows.map((r, i) => {
    const [y, m, d] = r[0].split('-').map(Number), day = Date.UTC(y, m - 1, d) / 864e5;
    return { i, date: r[0], hour: r[1], hrs: r[2], host: r[3], event: r[4], room: r[5] || '—', pay: r[6], status: r[7], res: r[8], gross: r[9], net: r[10], type: r[11], matched: r[12], day, dow: dow(day), m: r[0].slice(0, 7), disc: r[9] - r[10] };
  });
  const days = B.map((b) => b.day), minDay = days.length ? Math.min(...days) : 0, maxDay = days.length ? Math.max(...days) : 0, f = dayDate(minDay);
  const FYSTART = Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 1) / 864e5;
  const tg = {}; B.forEach((b) => (tg[b.type] = (tg[b.type] || 0) + b.gross));
  const SEGS = Object.keys(tg).sort((a, b) => tg[b] - tg[a]), MONTHS = [];
  if (B.length) for (let t = dayDate(FYSTART); t <= dayDate(maxDay); t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 1))) MONTHS.push(t.toISOString().slice(0, 7));
  return { D: p, B, SEGS, MONTHS, minDay, maxDay, FYSTART };
}

export function agg(a) {
  let gross = 0, net = 0, hrs = 0, tent = 0, zero = 0, cc = 0; const hs = new Set();
  for (const b of a) { gross += b.gross; net += b.net; hrs += b.hrs; hs.add(b.host); if (b.status === 'Tentative') tent++; if (!b.gross) zero++; if (b.pay === 'Credit Card') cc += b.gross; }
  const n = a.length;
  return { gross, net, disc: gross - net, rate: gross ? (gross - net) / gross : 0, n, hrs, clients: hs.size, avgLen: n ? hrs / n : 0, avgGross: n ? gross / n : 0, tent, zero, cc, ccShare: gross ? cc / gross : 0 };
}
export function byKey(a, fn) { const m = new Map(); for (const b of a) { const k = fn(b); (m.get(k) || m.set(k, []).get(k)).push(b); } return m; }
export const groups = (a, fn) => [...byKey(a, fn)].map(([name, rows]) => ({ ...agg(rows), name, rows }));
export const hostStats = (model, a) => groups(a, (b) => b.host).map((g) => ({ ...g, host: g.name, type: g.rows[0].type, months: model.MONTHS.map((m) => g.rows.filter((x) => x.m === m).reduce((s, x) => s + x.net, 0)) }));
export const inW = (a, w) => a.filter((b) => b.day >= w[0] && b.day <= w[1]);
export const bucket = (rows, w, step, fn) => { const g = Array.from({ length: Math.ceil((w[1] - w[0] + 1) / step) }, () => []); for (const b of rows) { const i = Math.floor((b.day - w[0]) / step); if (i >= 0 && i < g.length) g[i].push(b); } return g.map(fn); };
export const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const countByDay = (rows) => { const c = {}; rows.forEach((b) => (c[b.day] = (c[b.day] || 0) + 1)); return c; };

export function periodWindow({ maxDay }, grain) {
  const e = dayDate(maxDay), Y = e.getUTCFullYear(), M = e.getUTCMonth();
  if (grain === 'week') return { cur: [maxDay - 6, maxDay], prev: [maxDay - 13, maxDay - 7], step: 1, title: `${fmtDay(maxDay - 6)} – ${fmtDay(maxDay, true)}`, vs: 'the previous 7 days' };
  const span = grain === 'month' ? 1 : 3, cs = Date.UTC(Y, M - span + 1, 1) / 864e5, ps = Date.UTC(Y, M - 2 * span + 1, 1) / 864e5;
  let title, vs;
  if (grain === 'month') { title = `${MONL[M]} ${Y}`; vs = MONL[(M + 11) % 12]; }
  else {
    const aligned = (M - 6 + 12) % 3 === 2, q = Math.floor(((M - 6 + 12) % 12) / 3) + 1, fy = String(M >= 6 ? Y + 1 : Y).slice(2);
    title = aligned ? `FY${fy} Q${q}` : `${MON[dayDate(cs).getUTCMonth()]} – ${MON[M]} ${Y}`; vs = aligned ? `Q${q === 1 ? 4 : q - 1}` : 'the previous 3 months';
  }
  return { cur: [cs, maxDay], prev: [ps, cs - 1], step: grain === 'quarter' ? 7 : 1, title, vs };
}

export function streaks({ FYSTART, maxDay }, counts) {
  let longest = 0, run = 0;
  for (let d = FYSTART; d <= maxDay; d++) { if (dow(d) > 4) continue; if (counts[d]) longest = Math.max(longest, ++run); else run = 0; }
  return { longest, current: run };
}
export const weekdayOccurrences = ({ FYSTART, maxDay }) => [0, 1, 2, 3, 4, 5, 6].map((d) => { let c = 0; for (let x = FYSTART; x <= maxDay; x++) if (dow(x) === d) c++; return c; });

export const tipRow = (c, l, v, extra = '') => `<div class="tr"><span style="display:flex;gap:7px;align-items:center"><i style="background:${c}"></i><span>${l}<br><b>${v}</b></span></span>${extra}</div>`;

const csvCell = (v) => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function download(name, head, rows) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
export function exportCsv(model, rows, kind) {
  const two = (a) => [a.n, a.hrs.toFixed(2), a.gross.toFixed(2), a.net.toFixed(2), a.disc.toFixed(2), (a.rate * 100).toFixed(1)];
  const cols = ['Bookings', 'Hours', 'Gross', 'Net', 'Discount', 'Discount %'];
  if (kind === 'clients') download('ems-clients.csv', ['Client', 'Segment', ...cols], hostStats(model, rows).sort((a, b) => b.gross - a.gross).map((h) => [h.host, h.type, ...two(h)]));
  else if (kind === 'months') download('ems-monthly.csv', ['Month', ...cols], model.MONTHS.map((m) => [m, ...two(agg(rows.filter((b) => b.m === m)))]));
  else download('ems-bookings.csv', ['Date', 'Start', 'Hours', 'Client', 'Event', 'Room', 'Payment', 'Status', 'Res ID', 'Segment', 'Gross', 'Net'], rows.map((b) => [b.date, fmtHour(b.hour), b.hrs, b.host, b.event, b.room, b.pay, b.status, b.res, b.type, b.gross, b.net]));
}

export function insights(model) {
  const { B: rows, MONTHS, SEGS } = model, A = agg(rows), out = [];
  const ms = MONTHS.map((m) => ({ m, ...agg(rows.filter((b) => b.m === m)) })), sorted = [...ms].sort((a, b) => b.gross - a.gross), pk = sorted[0], lo = sorted.at(-1);
  out.push(['up', `${monthName(pk.m)} is the peak month: ${money(pk.gross)} gross (${pct(pk.gross / A.gross)} of the year). ${monthName(lo.m)} is the quietest at ${money(lo.gross)}.`, 1]);
  out.push(['alert', `Discounts remove ${pct(A.rate, 1)} of list price (${money(A.disc)}). Net revenue is ${money(A.net)}.`]);
  const sg = SEGS.map((t) => ({ t, ...agg(rows.filter((b) => b.type === t)) })).sort((a, b) => b.disc - a.disc)[0];
  out.push(['discounts', `${sg.t} carries the most discount: ${money(sg.disc)} (${pct(sg.rate)} off) across ${num(sg.n)} bookings.`]);
  const hs = hostStats(model, rows).sort((a, b) => b.net - a.net);
  out.push(['clients', `Top paying client is ${hs[0].host} at ${money(hs[0].net)} net. The top 10 deliver ${pct(hs.slice(0, 10).reduce((s, h) => s + h.net, 0) / (A.net || 1))} of net revenue.`, 1]);
  const free = hs.filter((h) => h.gross > 0 && h.net === 0).sort((a, b) => b.gross - a.gross);
  if (free.length) out.push(['alert', `${free.length} clients paid nothing despite ${money(free.reduce((s, h) => s + h.gross, 0))} list price. Largest: ${free.slice(0, 2).map((h) => h.host).join(', ')}.`]);
  const dw = DOWL.map((n, d) => ({ n, h: agg(rows.filter((b) => b.dow === d)).hrs })).sort((a, b) => b.h - a.h);
  out.push(['analytics', `${dw[0].n}s are busiest (${num(dw[0].h)}h). Weekends account for ${pct(agg(rows.filter((b) => b.dow > 4)).hrs / (A.hrs || 1))} of room hours.`]);
  const rm = groups(rows, (b) => b.room).sort((a, b) => b.hrs - a.hrs);
  out.push(['rooms', `${rm[0].name} is the most used room (${num(rm[0].hrs)}h); ${rm.at(-1).name} the least (${num(rm.at(-1).hrs)}h).`]);
  const tent = agg(rows.filter((b) => b.status === 'Tentative'));
  if (tent.n) out.push(['bulb', `${num(tent.n)} tentative bookings hold ${money(tent.gross)} of gross, ${pct(tent.gross / (A.gross || 1), 1)} of the total.`]);
  return out;
}
