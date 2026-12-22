import { money, pct, num, MON, DOWL, dayDate, fmtDay, fmtHour } from './charts';

export const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Distinct category colours (orange, crimson, green, blue, purple, teal), in segment order. */
export const SEGCOL = ['#f28e2b', '#c2335a', '#7cb518', '#2d9cdb', '#8e6bbf', '#14b8a6'];
export const dow = (day) => (dayDate(day).getUTCDay() + 6) % 7;
let MULTI = false; // true while several fiscal years are shown together (month labels then carry the year)
export const monthName = (m) => MONL[+m.slice(5) - 1] + (MULTI ? ' ' + m.slice(0, 4) : '');
export const monthShort = (m) => MON[+m.slice(5) - 1] + (MULTI ? " '" + m.slice(2, 4) : '');
export const fyOfDate = (d) => { const y = +d.slice(0, 4), m = +d.slice(5, 7), s = m >= 7 ? y : y - 1; return `FY${s}-${s + 1}`; };
export const fyShort = (fy) => 'FY' + fy.slice(-2);
/** Colour per fiscal year: the latest is always the accent, earlier years get distinct hues. */
export const fyColor = (i, n) => ['#e5421b', '#2d9cdb', '#7cb518', '#8e6bbf'][(n - 1 - i) % 4];
const fyStartDay = (fy) => Date.UTC(+fy.slice(2, 6), 6, 1) / 864e5;

/** fyKey: 'latest' | 'all' | a label such as 'FY2024-2025'. */
export function buildModel(p, fyKey = 'latest') {
  const yrs = p.years || [{ fy: p.fy, period: p.period, hostFile: p.hostFile, fileTotals: p.fileTotals, hostTypes: p.hostTypes, warnings: p.warnings || [] }];
  const fyOf = fyOfDate;
  const ALL = p.rows.map((r, i) => {
    const [y, m, d] = r[0].split('-').map(Number), day = Date.UTC(y, m - 1, d) / 864e5;
    return { i, date: r[0], hour: r[1], hrs: r[2], host: r[3], event: r[4], room: r[5] || '—', pay: r[6], status: r[7], res: r[8], gross: r[9], net: r[10], type: r[11], matched: r[12], day, dow: dow(day), m: r[0].slice(0, 7), disc: r[9] - r[10], fy: fyOf(r[0]) };
  });
  const fyList = [...new Set(ALL.map((b) => b.fy))].sort(), sel = fyKey === 'all' ? null : fyList.includes(fyKey) ? fyKey : fyList.at(-1) || null;
  const B = sel ? ALL.filter((b) => b.fy === sel) : ALL;
  const days = B.map((b) => b.day), minDay = days.length ? Math.min(...days) : 0, maxDay = days.length ? Math.max(...days) : 0;
  const FYSTART = B.length ? fyStartDay(sel || fyList[0]) : 0, curFYStart = B.length ? fyStartDay(sel || fyList.at(-1)) : 0, allMin = ALL.length ? Math.min(...ALL.map((b) => b.day)) : 0;
  const tg = {}; ALL.forEach((b) => (tg[b.type] = (tg[b.type] || 0) + b.gross));
  const SEGS = Object.keys(tg).sort((a, b) => tg[b] - tg[a]), MONTHS = [];
  if (B.length) for (let t = dayDate(FYSTART); t <= dayDate(maxDay); t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 1))) MONTHS.push(t.toISOString().slice(0, 7));
  MULTI = !sel && fyList.length > 1;
  const pick = yrs.filter((y) => !sel || y.fy === sel), sum = (k) => pick.some((y) => y.fileTotals?.[k] != null) ? pick.reduce((a, y) => a + (y.fileTotals?.[k] || 0), 0) : undefined;
  const hostFile = {}; pick.forEach((y) => Object.entries(y.hostFile || {}).forEach(([h, v]) => (hostFile[h] = (hostFile[h] || 0) + v)));
  const D = { ...p, years: yrs, fy: sel || (fyList.length > 1 ? `${fyShort(fyList[0])} – ${fyShort(fyList.at(-1))}` : fyList[0] || p.fy), period: sel ? pick[0]?.period || p.period : fyList.length > 1 ? `${(yrs[0].period || '').split(' – ')[0]} – ${(yrs.at(-1).period || '').split(' – ')[1] || ''}` : p.period,
    hostFile, fileTotals: { gross: sum('gross'), net: sum('net'), host: sum('host') }, warnings: pick.flatMap((y) => y.warnings || []) };
  return { D, B, ALL, SEGS, MONTHS, minDay, maxDay, FYSTART, curFYStart, allMin, fyList, sel };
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

/** Quarters (1-4) of the current fiscal year that have data. */
export function quartersAvailable({ maxDay, curFYStart }) {
  const e = dayDate(maxDay), s0 = dayDate(curFYStart);
  return Math.max(1, Math.min(4, Math.floor(((e.getUTCFullYear() - s0.getUTCFullYear()) * 12 + e.getUTCMonth() - s0.getUTCMonth()) / 3) + 1));
}
/** grain: year | quarter | month | week. q: 1-4 for a specific fiscal quarter (default: latest).
 *  The comparison window is the previous equivalent period, even when it falls in an earlier fiscal year. */
export function periodWindow(model, grain, q) {
  const { maxDay, curFYStart, allMin } = model, e = dayDate(maxDay), Y = e.getUTCFullYear(), M = e.getUTCMonth(), s0 = dayDate(curFYStart), Y0 = s0.getUTCFullYear(), M0 = s0.getUTCMonth();
  const fy = String(M0 >= 6 ? Y0 + 1 : Y0).slice(2), day = (y, m) => Date.UTC(y, m, 1) / 864e5;
  const done = (w) => ({ ...w, none: w.prev[1] < allMin, vs: w.prev[1] < allMin ? 'no earlier data loaded' : w.vs });
  if (grain === 'year' && !model.sel && model.fyList.length > 1) return done({ cur: [allMin, maxDay], prev: [allMin - 366, allMin - 1], step: 14, title: `${fyShort(model.fyList[0])}–${fyShort(model.fyList.at(-1))} combined`, vs: 'earlier years' });
  if (grain === 'year') { const ps = day(Y0 - 1, M0); return done({ cur: [curFYStart, maxDay], prev: [ps, ps + (maxDay - curFYStart)], step: 7, title: `FY${fy} full year`, vs: `FY${String(+fy - 1).padStart(2, '0')}` }); }
  if (grain === 'week') return done({ cur: [maxDay - 6, maxDay], prev: [maxDay - 13, maxDay - 7], step: 1, title: `${fmtDay(maxDay - 6)} – ${fmtDay(maxDay, true)}`, vs: 'the previous 7 days' });
  if (grain === 'month') return done({ cur: [day(Y, M), maxDay], prev: [day(Y, M - 1), day(Y, M) - 1], step: 1, title: `${MONL[M]} ${Y}`, vs: MONL[(M + 11) % 12] });
  const qq = Math.min(Math.max(1, q || quartersAvailable(model)), quartersAvailable(model)), cs = day(Y0, M0 + 3 * (qq - 1));
  return done({ cur: [cs, Math.min(maxDay, day(Y0, M0 + 3 * qq) - 1)], prev: [day(Y0, M0 + 3 * (qq - 2)), cs - 1], step: 7, title: `FY${fy} Q${qq}`, vs: qq > 1 ? `Q${qq - 1}` : `FY${String(+fy - 1).padStart(2, '0')} Q4` });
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
