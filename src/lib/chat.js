/**
 * Question engine for the chat panel. Pure functions: it reads the loaded bookings, never calls a server.
 * Every number comes from the same helpers the dashboard pages use, and every sentence is a fixed template
 * with the figures filled in, so answers always match the charts and nothing is made up.
 *
 *   ask(text, model, last) -> reply   { text, slides, buttons, deck, state, action }
 *
 * A "slide" is a plain description (title, kpis, table, chart, bullets) that is shown as a preview in the chat
 * and turned into a real PowerPoint slide by deck.js.
 */
import { money, num, pct, MON, DOWL, dayDate, fmtDay, fmtHour } from './charts';
import { agg, groups, fyOfDate, fyShort, MONL } from './stats';

const D = (y, m) => Date.UTC(y, m, 1) / 864e5;
const yy = (y) => String(y).slice(2);
let seq = 0;
const uid = () => 's' + Date.now().toString(36) + (seq++).toString(36);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---------- periods ---------- */
const mkFY = (s) => ({ kind: 'fy', s, d0: D(s, 6), d1: D(s + 1, 6) - 1, months: 12, label: `FY${yy(s + 1)}`, range: `Jul ${s} – Jun ${s + 1}` });
const mkFQ = (s, q) => {
  while (q < 1) { q += 4; s--; } while (q > 4) { q -= 4; s++; }
  const m0 = 6 + 3 * (q - 1);
  return { kind: 'fq', s, q, d0: D(s, m0), d1: D(s, m0 + 3) - 1, months: 3, label: `FY${yy(s + 1)} Q${q}`, range: `${MON[m0 % 12]}–${MON[(m0 + 2) % 12]} ${s + (m0 >= 12 ? 1 : 0)}` };
};
const mkCQ = (y, q) => {
  while (q < 1) { q += 4; y--; } while (q > 4) { q -= 4; y++; }
  const m0 = 3 * (q - 1);
  return { kind: 'cq', y, q, d0: D(y, m0), d1: D(y, m0 + 3) - 1, months: 3, label: `Q${q} ${y}`, range: `${MON[m0]}–${MON[m0 + 2]} ${y}` };
};
const mkM = (y, m) => {
  while (m < 0) { m += 12; y--; } while (m > 11) { m -= 12; y++; }
  return { kind: 'm', y, m, d0: D(y, m), d1: D(y, m + 1) - 1, months: 1, label: `${MONL[m]} ${y}`, range: '' };
};
const mkAll = (model) => ({ kind: 'all', d0: model.allMin, d1: model.maxDay, months: 0, label: model.fyList.length > 1 ? `${fyShort(model.fyList[0])}–${fyShort(model.fyList.at(-1))}` : fyShort(model.fyList[0] || 'FY00'), range: '' });
const prevOf = (P) => (P.kind === 'fy' ? mkFY(P.s - 1) : P.kind === 'fq' ? mkFQ(P.s, P.q - 1) : P.kind === 'cq' ? mkCQ(P.y, P.q - 1) : P.kind === 'm' ? mkM(P.y, P.m - 1) : null);

const WORDQ = { first: 1, second: 2, third: 3, fourth: 4, '1st': 1, '2nd': 2, '3rd': 3, '4th': 4 };
const MONIDX = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11, may: 4 };
const full = (x) => (x < 100 ? 2000 + x : x);

/** Finds the period a sentence talks about. Returns { P, explicit } or { ambiguous } when "Q2 of 2026" could be fiscal or calendar. */
export function parsePeriod(text, model) {
  const t = ' ' + text.toLowerCase().replace(/[’]/g, "'") + ' ';
  const { maxDay, fyList } = model, md = dayDate(maxDay), maxY = md.getUTCFullYear(), maxM = md.getUTCMonth();
  const lastFY = fyList.length ? +fyList.at(-1).slice(2, 6) : maxY - 1;
  let m, q = null;
  if ((m = t.match(/\bq\s?([1-4])\b/))) q = +m[1];
  else if ((m = t.match(/\b(first|second|third|fourth|1st|2nd|3rd|4th)\s+quarter\b/))) q = WORDQ[m[1]];
  else if ((m = t.match(/\bquarter\s+([1-4])\b/))) q = +m[1];
  let fyEnd = null;
  if ((m = t.match(/\b(?:fy|fiscal(?:\s+year)?)\s*'?(\d{4}|\d{2})(?:\s*[-–/]\s*(?:fy)?\s*(\d{4}|\d{2}))?\b/))) fyEnd = full(+(m[2] || m[1]));
  const cal = /\bcalendar\b/.test(t), yr = !fyEnd && (m = t.match(/\b(20\d\d)\b/)) ? +m[1] : null;
  let mon = null;
  if ((m = t.match(/\b(january|february|march|april|june|july|august|september|october|november|december|sept|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/))) mon = MONIDX[m[1]];
  else if (/\b(?:in|for|of|during|since|month of)\s+may\b|\bmay\s+20\d\d\b/.test(t)) mon = 4;
  const ex = (P, extra = {}) => ({ P, explicit: true, ...extra });

  if (/\b(all years|all time|all data|every year|across all|all fiscal years|combined)\b/.test(t)) return ex(mkAll(model));
  if (fyEnd && q) return ex(mkFQ(fyEnd - 1, q));
  if (fyEnd) return ex(mkFY(fyEnd - 1));
  if (q) {
    if (yr && cal) return ex(mkCQ(yr, q));
    if (yr) return { ambiguous: { q, year: yr } };
    return ex(mkFQ(lastFY, q));
  }
  if (mon != null) return ex(mkM(yr || (mon <= maxM ? maxY : maxY - 1), mon));
  const fyIdx = Math.floor(((maxY * 12 + maxM) - (lastFY * 12 + 6)) / 3) + 1;
  if (/\b(previous|prior)\s+quarter\b/.test(t)) return ex(mkFQ(lastFY, fyIdx - 1));
  if (/\b(this|last|latest|current|recent)\s+quarter\b/.test(t)) return ex(mkFQ(lastFY, fyIdx));
  if (/\b(previous|prior)\s+month\b/.test(t)) return ex(mkM(maxY, maxM - 1));
  if (/\b(this|last|latest|current|recent)\s+month\b/.test(t)) return ex(mkM(maxY, maxM));
  if (/\b(previous|prior)\s+(fiscal\s+)?year\b/.test(t)) return ex(mkFY(lastFY - 1));
  if (/\b(this|last|latest|current)\s+(fiscal\s+)?year\b/.test(t)) return ex(mkFY(lastFY));
  if (yr) return ex(mkFY(yr - 1), { assumed: `“${yr}” is read as fiscal year FY${yy(yr)} (Jul ${yr - 1} – Jun ${yr}).` });
  return { P: mkFY(lastFY), explicit: false };
}

/* ---------- other things a sentence can name ---------- */
function segOf(t, segs) {
  let best = null;
  for (const s of segs) {
    const low = s.toLowerCase(), base = low.replace(/^skysong\s+/, ''), last = base.split(' ').at(-1), forms = new Set([low, base, base + 's', base.replace(/s$/, '')]);
    if (last.length > 4) forms.add(last);
    for (const f of forms) if (new RegExp(`\\b${esc(f)}\\b`).test(t) && (!best || f.length > best.len)) best = { s, len: f.length };
  }
  return best?.s || null;
}
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['the', 'and', 'for', 'all', 'our', 'any', 'this', 'that', 'year', 'month', 'quarter', 'data', 'fiscal', 'sales', 'revenue', 'booking', 'bookings', 'client', 'clients', 'customer', 'customers', 'how', 'much', 'many', 'did', 'does', 'was', 'were', 'what', 'tell', 'show', 'give', 'about', 'with', 'from', 'than', 'have', 'has', 'net', 'gross', 'total', 'paid', 'pay', 'spent', 'make', 'made', 'events', 'event', 'hours', 'room', 'rooms']);
const hostsOf = (rows) => [...new Set(rows.map((b) => b.host))];
function findClientExact(t, rows) {
  const nt = ' ' + norm(t) + ' ';
  let best = null;
  for (const h of hostsOf(rows)) { const n = norm(h); if (n.length >= 4 && nt.includes(' ' + n + ' ') && (!best || n.length > best.length)) best = n; }
  return best ? hostsOf(rows).filter((h) => norm(h) === best) : null;
}
function searchClients(t, rows, segs) {
  const stripped = ' ' + t.toLowerCase()
    .replace(/\b(?:fy|fiscal(?:\s+year)?)\s*'?\d{2,4}(?:\s*[-–/]\s*(?:fy)?\s*\d{2,4})?/g, ' ').replace(/\bq\s?[1-4]\b/g, ' ').replace(/\b20\d\d\b/g, ' ')
    .replace(/\b(january|february|march|april|june|july|august|september|october|november|december)\b/g, ' ') + ' ';
  const m = stripped.match(/\b(?:about|client|customer|host|organi[sz]ation|for|from|by|with)\s+(.+)$/);
  if (!m) return [];
  const words = norm(m[1]).split(' ').filter((w) => w.length >= 3 && !STOP.has(w) && !/^(in|during|over|since)$/.test(w));
  if (!words.length || words.join(' ').length < 3) return [];
  if (segOf(words.join(' '), segs)) return [];
  const bynet = {}; rows.forEach((b) => (bynet[b.host] = (bynet[b.host] || 0) + b.net));
  return hostsOf(rows).filter((h) => { const n = norm(h); return words.every((w) => n.includes(w)); }).sort((a, b) => bynet[b] - bynet[a]);
}
function findRoom(t, rows) {
  const rooms = [...new Set(rows.map((b) => b.room))].filter((r) => r && r !== '—');
  const nt = norm(t); let best = null;
  for (const r of rooms) {
    const base = norm(r).replace(/^skysong\s+/, ''), code = base.split(' ').find((w) => /\d/.test(w) && w.length >= 3);
    if ((nt.includes(base) || (code && new RegExp(`\\b${esc(code)}\\b`).test(nt))) && (!best || base.length > best.base.length)) best = { r, base };
  }
  return best?.r || null;
}

/* ---------- context for one question ---------- */
function ctxOf(model, P, seg, args = {}) {
  const rows = model.ALL.filter((b) => !seg || b.type === seg), end = Math.min(P.d1, model.maxDay), partial = P.d1 > model.maxDay;
  const cur = rows.filter((b) => b.day >= P.d0 && b.day <= end), prevP = prevOf(P);
  let prev = null, Ap = null, pp = null;
  if (prevP && prevP.d0 >= model.allMin) {
    pp = { ...prevP, d1: partial ? prevP.d0 + (end - P.d0) : prevP.d1 };
    prev = rows.filter((b) => b.day >= pp.d0 && b.day <= pp.d1);
    if (prev.length) Ap = agg(prev); else prev = null;
  }
  return { model, rows, seg, P, cur, prev, A: agg(cur), Ap, prevP: Ap ? prevP : null, partial, end, ...args };
}
const scopeOf = (c) => `${c.P.label}${c.seg ? ' · ' + c.seg : ''}`;
const rangeOf = (c) => `${fmtDay(c.P.d0, true)} – ${fmtDay(c.end, true)}`;
const footOf = (c) => `${scopeOf(c)} · ${rangeOf(c)}${c.partial ? ' (data so far)' : ''}`;

/* ---------- wording helpers ---------- */
const dlt = (a, b, good = true, kind = 'pct') => {
  if (b == null || !isFinite(b)) return null;
  if (kind === 'pts') { const d = (a - b) * 100; return { text: `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`, dir: Math.abs(d) < 0.05 ? 'flat' : d > 0 ? 'up' : 'down', good }; }
  if (!b) return a ? { text: 'new', dir: 'up', good } : null;
  const c = (a - b) / Math.abs(b);
  return { text: `${c >= 0 ? '+' : '−'}${Math.abs(c * 100).toFixed(Math.abs(c) < 0.1 ? 1 : 0)}%`, dir: Math.abs(c) < 0.0005 ? 'flat' : c > 0 ? 'up' : 'down', good };
};
const vs = (a, b, label) => {
  if (!b || !label) return '';
  const c = (a - b) / Math.abs(b);
  return Math.abs(c) < 0.005 ? `, flat vs ${label}` : `, ${c > 0 ? 'up' : 'down'} ${Math.abs(c * 100).toFixed(Math.abs(c) < 0.1 ? 1 : 0)}% vs ${label}`;
};
const share = (a, b) => (b ? pct(a / b, a / b < 0.1 ? 1 : 0) : '0%');
const slide = (o) => ({ id: uid(), kind: 'content', bullets: [], ...o });

/* ---------- slide builders ---------- */
function sSummary(c) {
  const { A, Ap } = c, pl = c.prevP?.label, tent = agg(c.cur.filter((b) => b.status === 'Tentative'));
  const bullets = [
    `Net revenue was ${money(A.net)}${vs(A.net, Ap?.net, pl)}.`,
    `Gross sales were ${money(A.gross)} across ${num(A.n)} bookings from ${num(A.clients)} clients${vs(A.gross, Ap?.gross, pl)}.`,
    `Discounts removed ${pct(A.rate, 1)} of list price (${money(A.disc)})${Ap ? (Math.abs(A.rate - Ap.rate) < 0.0005 ? ', unchanged' : `, ${A.rate > Ap.rate ? 'up' : 'down'} ${Math.abs((A.rate - Ap.rate) * 100).toFixed(1)} points`) + ' vs ' + pl : ''}.`,
  ];
  if (tent.n) bullets.push(`${num(tent.n)} tentative booking${tent.n === 1 ? ' holds' : 's hold'} ${money(tent.gross)} of gross sales.`);
  return slide({
    title: `Revenue summary · ${scopeOf(c)}`, vs: pl, takeaway: bullets[0], bullets: bullets.slice(1), href: '/', hrefLabel: 'Open Overview', foot: footOf(c),
    kpis: [
      { label: 'Gross sales', value: money(A.gross), delta: Ap && dlt(A.gross, Ap.gross) },
      { label: 'Net revenue', value: money(A.net), delta: Ap && dlt(A.net, Ap.net) },
      { label: 'Discount rate', value: pct(A.rate, 1), delta: Ap && dlt(A.rate, Ap.rate, false, 'pts') },
      { label: 'Bookings', value: num(A.n), delta: Ap && dlt(A.n, Ap.n) },
      { label: 'Room hours', value: num(A.hrs), delta: Ap && dlt(A.hrs, Ap.hrs) },
      { label: 'Clients', value: num(A.clients), delta: Ap && dlt(A.clients, Ap.clients) },
    ],
  });
}

function sTrend(c) {
  const { cur, P, end, model } = c, A = c.A, weekly = P.kind === 'm', bk = [];
  if (weekly) for (let d = P.d0; d <= end; d += 7) bk.push({ a: d, b: Math.min(d + 6, end), label: fmtDay(d) });
  else {
    const s = dayDate(P.kind === 'all' ? model.allMin : P.d0), e = dayDate(end), cross = s.getUTCFullYear() !== e.getUTCFullYear();
    for (let y = s.getUTCFullYear(), m = s.getUTCMonth(); D(y, m) <= end; m++) { if (m > 11) { m = 0; y++; } bk.push({ a: D(y, m), b: Math.min(D(y, m + 1) - 1, end), label: MON[m] + (cross ? ` '${yy(y)}` : ''), long: `${MONL[m]} ${y}` }); }
  }
  const data = bk.map((x) => ({ ...x, ...agg(cur.filter((b) => b.day >= x.a && b.day <= x.b)) })), unit = weekly ? 'week' : 'month';
  const pk = [...data].sort((a, b) => b.net - a.net)[0], lo = [...data].sort((a, b) => a.net - b.net)[0], bullets = [];
  bullets.push(`${weekly ? 'The week of ' + pk.label : pk.long || pk.label} was the strongest ${unit}: ${money(pk.net)} net (${share(pk.net, A.net)} of the total).`);
  if (data.length > 1) bullets.push(`${weekly ? 'The week of ' + lo.label : lo.long || lo.label} was the quietest at ${money(lo.net)} net.`);
  if (data.length >= 3) { const f = data[0], l = data.at(-1); bullets.push(`Net revenue ${l.net >= f.net ? 'rose' : 'fell'} from ${money(f.net)} in ${f.label} to ${money(l.net)} in ${l.label}.`); }
  return slide({
    title: `${weekly ? 'Weekly' : 'Monthly'} revenue · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/analytics', hrefLabel: 'Open Analytics', foot: footOf(c),
    chart: { type: data.length > 14 ? 'line' : 'bar', labels: data.map((x) => x.label), series: [{ name: 'Gross', values: data.map((x) => Math.round(x.gross)) }, { name: 'Net', values: data.map((x) => Math.round(x.net)) }], fmt: 'money' },
    table: data.length <= 14 ? { head: [cap(unit), 'Bookings', 'Gross', 'Net', 'Discount %'], align: ['left', 'right', 'right', 'right', 'right'], rows: data.map((x) => [x.label, num(x.n), money(x.gross), money(x.net), pct(x.rate, 1)]) } : null,
  });
}

function sSegments(c) {
  const { cur, A } = c, g = groups(cur, (b) => b.type).sort((a, b) => b.net - a.net), top = g[0], rate = [...g].sort((a, b) => b.rate - a.rate)[0];
  const bullets = [`${top.name} led with ${money(top.net)} net revenue, ${share(top.net, A.net)} of the total.`];
  if (g[1]) bullets.push(`${g[1].name} followed with ${money(g[1].net)} (${share(g[1].net, A.net)}).`);
  if (g.length > 1) bullets.push(`${rate.name} has the highest discount rate at ${pct(rate.rate, 1)}.`);
  return slide({
    title: `Revenue by segment · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/', hrefLabel: 'Open Overview', foot: footOf(c),
    chart: { type: 'doughnut', labels: g.map((x) => x.name.replace(/^SkySong /, '')), series: [{ name: 'Net revenue', values: g.map((x) => Math.round(x.net)) }], fmt: 'money' },
    table: { head: ['Segment', 'Bookings', 'Gross', 'Net', 'Discount %', 'Share of net'], align: ['left', 'right', 'right', 'right', 'right', 'right'], rows: g.map((x) => [x.name, num(x.n), money(x.gross), money(x.net), pct(x.rate, 1), share(x.net, A.net)]) },
  });
}

const METRIC = { net: ['net revenue', (x) => money(x)], gross: ['gross sales', (x) => money(x)], n: ['bookings', (x) => num(x)], hrs: ['room hours', (x) => num(x) + 'h'] };
function sClients(c) {
  const { cur, A } = c, metric = c.metric || 'net', [ml, mf] = METRIC[metric], N = c.n || 5, g = groups(cur, (b) => b.host).sort((a, b) => b[metric] - a[metric]), top = g.slice(0, N), tot = A[metric] || 1;
  const bullets = [`${top[0].name} was the top client by ${ml} with ${mf(top[0][metric])}${metric === 'net' ? ` (${share(top[0].net, A.net)} of net revenue)` : ''}.`];
  bullets.push(`The top ${top.length} clients delivered ${pct(top.reduce((s, x) => s + x[metric], 0) / tot)} of ${ml}.`);
  const rep = g.filter((x) => x.n > 1).length;
  bullets.push(`${num(rep)} of ${num(g.length)} clients booked more than once.`);
  return slide({
    title: `Top ${top.length} clients by ${ml} · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/clients', hrefLabel: 'Open Clients', foot: footOf(c),
    chart: { type: 'bar', horizontal: true, labels: top.map((x) => (x.name.length > 30 ? x.name.slice(0, 29) + '…' : x.name)), series: [{ name: cap(ml), values: top.map((x) => Math.round(metric === 'hrs' ? x.hrs * 10 : x[metric]) / (metric === 'hrs' ? 10 : 1)) }], fmt: metric === 'n' ? 'num' : metric === 'hrs' ? 'hours' : 'money' },
    table: { head: ['Client', 'Segment', 'Bookings', 'Net', 'Share of net'], align: ['left', 'left', 'right', 'right', 'right'], rows: top.map((x) => [x.name, x.rows[0].type.replace(/^SkySong /, ''), num(x.n), money(x.net), share(x.net, A.net)]) },
  });
}

function sRooms(c) {
  const { cur, A } = c, N = c.n || 8, g = groups(cur, (b) => b.room).sort((a, b) => (c.asc ? a.hrs - b.hrs : b.hrs - a.hrs)), top = g.slice(0, N), byHrs = [...g].sort((a, b) => b.hrs - a.hrs);
  const bullets = [];
  if (c.asc) bullets.push(`${top[0].name} was the least used room with ${num(top[0].hrs)} hours across ${num(top[0].n)} bookings.`);
  else bullets.push(`${top[0].name} was the busiest room with ${num(top[0].hrs)} hours across ${num(top[0].n)} bookings (${share(top[0].hrs, A.hrs)} of all room hours).`);
  if (g.length > 1) bullets.push(c.asc ? `The busiest room, ${byHrs[0].name}, logged ${num(byHrs[0].hrs)} hours.` : `The least used room, ${byHrs.at(-1).name}, logged ${num(byHrs.at(-1).hrs)} hours.`);
  if (g.length > 3) bullets.push(`The three busiest rooms account for ${share(byHrs.slice(0, 3).reduce((s, x) => s + x.hrs, 0), A.hrs)} of room hours.`);
  return slide({
    title: `${c.asc ? 'Least used' : 'Busiest'} rooms · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/rooms', hrefLabel: 'Open Rooms', foot: footOf(c),
    chart: { type: 'bar', horizontal: true, labels: top.map((x) => x.name.replace(/^SkySong /, '')), series: [{ name: 'Room hours', values: top.map((x) => Math.round(x.hrs)) }], fmt: 'hours' },
    table: { head: ['Room', 'Hours', 'Bookings', 'Net', 'Share of hours'], align: ['left', 'right', 'right', 'right', 'right'], rows: top.map((x) => [x.name.replace(/^SkySong /, ''), num(x.hrs), num(x.n), money(x.net), share(x.hrs, A.hrs)]) },
  });
}

function sDays(c) {
  const { cur, A } = c, byD = DOWL.map((day, d) => ({ day, ...agg(cur.filter((b) => b.dow === d)) })), best = [...byD].sort((a, b) => b.hrs - a.hrs)[0];
  const hrC = {}; cur.forEach((b) => { const h = Math.floor(b.hour); hrC[h] = (hrC[h] || 0) + 1; });
  const hrs = Object.entries(hrC).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => +h).sort((a, b) => a - b), wk = agg(cur.filter((b) => b.dow > 4));
  const bullets = [`${best.day}s are the busiest day with ${num(best.hrs)} room hours (${share(best.hrs, A.hrs)} of the total).`];
  if (hrs.length) bullets.push(`Most bookings start at ${hrs.map(fmtHour).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`);
  bullets.push(`Weekends make up ${share(wk.hrs, A.hrs)} of room hours.`);
  return slide({
    title: `Busiest days and times · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/analytics', hrefLabel: 'Open Analytics', foot: footOf(c),
    chart: { type: 'bar', labels: DOWL.map((d) => d.slice(0, 3)), series: [{ name: 'Room hours', values: byD.map((x) => Math.round(x.hrs)) }], fmt: 'hours' },
    table: { head: ['Day', 'Bookings', 'Room hours', 'Net'], align: ['left', 'right', 'right', 'right'], rows: byD.map((x, i) => [DOWL[i], num(x.n), num(x.hrs), money(x.net)]) },
  });
}

function sDiscounts(c) {
  const { cur, A, Ap } = c, g = groups(cur, (b) => b.type).sort((a, b) => b.disc - a.disc), waived = cur.filter((b) => b.gross > 0 && b.net === 0), wa = agg(waived), pl = c.prevP?.label;
  const bullets = [`Discounts removed ${pct(A.rate, 1)} of list price: ${money(A.disc)} of ${money(A.gross)} gross${Ap ? `, ${A.rate > Ap.rate ? 'up' : 'down'} ${Math.abs((A.rate - Ap.rate) * 100).toFixed(1)} points vs ${pl}` : ''}.`];
  if (g.length > 1) bullets.push(`${g[0].name} carries the most discount: ${money(g[0].disc)} (${pct(g[0].rate)} off its list price).`);
  if (waived.length) bullets.push(`${num(waived.length)} bookings (${money(wa.gross)} list price) were fully waived.`);
  const hc = groups(cur, (b) => b.host).sort((a, b) => b.disc - a.disc).slice(0, 3).filter((x) => x.disc > 0);
  if (hc.length) bullets.push(`Largest discounts went to ${hc.map((x) => `${x.name} (${money(x.disc)})`).join(', ')}.`);
  return slide({
    title: `Discounts · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/discounts', hrefLabel: 'Open Discounts', foot: footOf(c),
    chart: g.length > 1 ? { type: 'bar', labels: g.map((x) => x.name.replace(/^SkySong /, '')), series: [{ name: 'Discount rate', values: g.map((x) => +x.rate.toFixed(4)) }], fmt: 'pct' } : null,
    table: { head: ['Segment', 'Gross', 'Discount', 'Net', 'Rate'], align: ['left', 'right', 'right', 'right', 'right'], rows: g.map((x) => [x.name, money(x.gross), money(x.disc), money(x.net), pct(x.rate, 1)]) },
  });
}

function sCompare(c1, c2) {
  const a = c1.A, b = c2.A, row = (l, x, y, f) => [l, f(x), f(y), (dlt(x, y) || { text: '—' }).text];
  const bullets = [`Net revenue: ${money(a.net)} in ${c1.P.label} vs ${money(b.net)} in ${c2.P.label}${b.net ? ` (${dlt(a.net, b.net).text})` : ''}.`, `Gross sales: ${money(a.gross)} vs ${money(b.gross)}${b.gross ? ` (${dlt(a.gross, b.gross).text})` : ''}.`, `Bookings: ${num(a.n)} vs ${num(b.n)}${b.n ? ` (${dlt(a.n, b.n).text})` : ''}. Discount rate: ${pct(a.rate, 1)} vs ${pct(b.rate, 1)}.`];
  return slide({
    title: `${c1.P.label} vs ${c2.P.label}${c1.seg ? ' · ' + c1.seg : ''}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/', hrefLabel: 'Open Overview', foot: `${c1.P.label}: ${rangeOf(c1)} · ${c2.P.label}: ${rangeOf(c2)}${c1.partial ? ' (first period is partial)' : ''}`,
    chart: { type: 'bar', labels: ['Gross', 'Net'], series: [{ name: c1.P.label, values: [Math.round(a.gross), Math.round(a.net)] }, { name: c2.P.label, values: [Math.round(b.gross), Math.round(b.net)] }], fmt: 'money' },
    table: {
      head: ['Metric', c1.P.label, c2.P.label, 'Change'], align: ['left', 'right', 'right', 'right'],
      rows: [row('Gross sales', a.gross, b.gross, money), row('Net revenue', a.net, b.net, money), [ 'Discount rate', pct(a.rate, 1), pct(b.rate, 1), (dlt(a.rate, b.rate, false, 'pts') || { text: '—' }).text], row('Bookings', a.n, b.n, num), row('Room hours', a.hrs, b.hrs, num), row('Clients', a.clients, b.clients, num)],
    },
  });
}

function sYears(c) {
  const g = groups(c.cur, (b) => b.fy).sort((a, b) => (a.name < b.name ? -1 : 1)), bullets = [];
  if (g.length > 1) { const l = g.at(-1), p = g.at(-2); bullets.push(`${fyShort(l.name)} net revenue was ${money(l.net)}${vs(l.net, p.net, fyShort(p.name))}.`, `${fyShort(l.name)} had ${num(l.n)} bookings${vs(l.n, p.n, fyShort(p.name))}.`); }
  return slide({
    title: `Fiscal years compared · ${scopeOf(c)}`, takeaway: bullets[0] || 'Fiscal years compared.', bullets: bullets.slice(1), href: '/', hrefLabel: 'Open Overview', foot: footOf(c),
    chart: { type: 'bar', labels: g.map((x) => fyShort(x.name)), series: [{ name: 'Gross', values: g.map((x) => Math.round(x.gross)) }, { name: 'Net', values: g.map((x) => Math.round(x.net)) }], fmt: 'money' },
    table: { head: ['Year', 'Bookings', 'Gross', 'Net', 'Discount %', 'Room hours'], align: ['left', 'right', 'right', 'right', 'right', 'right'], rows: g.map((x) => [fyShort(x.name), num(x.n), money(x.gross), money(x.net), pct(x.rate, 1), num(x.hrs)]) },
  });
}

function sQuality(c) {
  const fys = new Set([fyOfDate(dayDate(c.P.d0).toISOString().slice(0, 10)), fyOfDate(dayDate(c.end).toISOString().slice(0, 10))]);
  const warn = (c.model.D.years || []).filter((y) => c.P.kind === 'all' || fys.has(y.fy)).flatMap((y) => y.warnings || []);
  const matched = c.cur.filter((b) => b.matched).length / (c.cur.length || 1), bullets = [`${pct(matched, 1)} of bookings in this period matched a client record in the Gross by Host file.`];
  if (warn.length) warn.slice(0, 5).forEach((w) => bullets.push(w)); else bullets.push('No data-quality warnings were found in the source files.');
  if (warn.length > 5) bullets.push(`…and ${warn.length - 5} more on the Reports page.`);
  return slide({ title: `Data notes · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/reports', hrefLabel: 'Open Reports', foot: footOf(c) });
}

function sClient(c, host) {
  const rows = c.cur.filter((b) => b.host === host), A = agg(rows), rm = groups(rows, (b) => b.room).sort((a, b) => b.hrs - a.hrs)[0], last = [...rows].sort((a, b) => b.day - a.day);
  const bullets = [`${host} made ${num(A.n)} booking${A.n === 1 ? '' : 's'} for ${num(A.hrs)} room hours and paid ${money(A.net)} net (${money(A.gross)} gross).`];
  bullets.push(`Segment: ${rows[0].type}. Most used room: ${rm.name.replace(/^SkySong /, '')} (${num(rm.hrs)}h).`);
  bullets.push(`First booking in this period: ${fmtDay(Math.min(...rows.map((b) => b.day)), true)}; latest: ${fmtDay(last[0].day, true)}.`);
  return slide({
    title: `${host} · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/clients', hrefLabel: 'Open Clients', foot: footOf(c),
    kpis: [{ label: 'Gross sales', value: money(A.gross) }, { label: 'Net revenue', value: money(A.net) }, { label: 'Discount rate', value: pct(A.rate, 1) }, { label: 'Bookings', value: num(A.n) }, { label: 'Room hours', value: num(A.hrs) }, { label: 'Share of all net', value: share(A.net, c.A.net) }],
    table: { head: ['Date', 'Event', 'Room', 'Gross', 'Net'], align: ['left', 'left', 'left', 'right', 'right'], rows: last.slice(0, 6).map((b) => [fmtDay(b.day, true), (b.event || '—').slice(0, 34), b.room.replace(/^SkySong /, ''), money(b.gross), money(b.net)]) },
  });
}

function sRoom(c, room) {
  const rows = c.cur.filter((b) => b.room === room), A = agg(rows), byD = DOWL.map((day, d) => ({ day, ...agg(rows.filter((b) => b.dow === d)) })), best = [...byD].sort((a, b) => b.hrs - a.hrs)[0], tc = groups(rows, (b) => b.host).sort((a, b) => b.hrs - a.hrs);
  const bullets = [`${room} was booked ${num(A.n)} times for ${num(A.hrs)} hours and earned ${money(A.net)} net.`, `${best.day}s are its busiest day (${num(best.hrs)}h).`];
  if (tc[0]) bullets.push(`Biggest user: ${tc[0].name} with ${num(tc[0].hrs)} hours.`);
  return slide({
    title: `${room.replace(/^SkySong /, '')} · ${scopeOf(c)}`, takeaway: bullets[0], bullets: bullets.slice(1), href: '/rooms', hrefLabel: 'Open Rooms', foot: footOf(c),
    kpis: [{ label: 'Room hours', value: num(A.hrs) }, { label: 'Bookings', value: num(A.n) }, { label: 'Gross sales', value: money(A.gross) }, { label: 'Net revenue', value: money(A.net) }, { label: 'Avg booking', value: A.n ? num(A.hrs / A.n, 1) + 'h' : '—' }, { label: 'Clients', value: num(A.clients) }],
    chart: { type: 'bar', labels: DOWL.map((d) => d.slice(0, 3)), series: [{ name: 'Room hours', values: byD.map((x) => Math.round(x.hrs)) }], fmt: 'hours' },
  });
}

const titleSlide = (c) => slide({ kind: 'title', title: 'SkySong EMS analytics', subtitle: scopeOf(c), note: `${rangeOf(c)}${c.partial ? ' (data so far)' : ''} · ${num(c.A.n)} bookings · ${num(c.A.clients)} clients`, bullets: [] });

/** The standard report. */
export function standardDeck(c) {
  const out = [titleSlide(c), sSummary(c), sTrend(c)];
  if (!c.seg && new Set(c.cur.map((b) => b.type)).size > 1) out.push(sSegments(c));
  out.push(sClients({ ...c, n: 8, metric: 'net' }), sRooms({ ...c, n: 8, asc: false }), sDays(c), sDiscounts(c));
  if (c.P.kind === 'all' && c.model.fyList.length > 1) out.splice(3, 0, sYears(c));
  out.push(sQuality(c));
  return out;
}

/* ---------- intents ---------- */
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15 };
const DECK = /\b(ppt|pptx|powerpoint|power point|deck|slides?|presentation)\b/;
const INTENTS = [
  ['compare', /\b(compare|comparison|versus|vs\.?|against|difference between|compared (to|with))\b/],
  ['trend', /\b(month by month|monthly|by month|each month|per month|trend|over time|weekly|week by week)\b/],
  ['clients', /\b(top|biggest|largest|best|highest|leading|main)\b.*\b(clients?|customers?|hosts?|organi[sz]ations?|payers?)\b|\b(clients?|customers?)\b.*\b(top|biggest|largest|most)\b|\bwho\b.*\b(pays?|paid|books?|booked|spends?|spent)\b/],
  ['rooms', /\b(rooms?|spaces?|venues?)\b/],
  ['days', /\b(weekday|weekdays|day of (the )?week|busiest day|busy day|which day|what day|peak hours?|busiest (time|hour)|time of day|weekends?)\b/],
  ['discounts', /\b(discounts?|waive[ds]?|waivers?|free bookings?)\b/],
  ['segments', /\b(segments?|mix|breakdown|split|categories|customer types?)\b/],
  ['quality', /\b(warnings?|data quality|mismatch|unmatched|errors?)\b/],
  ['clientsAny', /\b(clients?|customers?|hosts?)\b/],
  ['summary', /\b(revenue|sales|gross|net|income|earn(ed|ings)?|how much|total|summary|summari[sz]e|overview|performance|kpis?|numbers|bookings?|events?|reservations?|how many)\b/],
];
const detect = (t) => INTENTS.find(([, re]) => re.test(t))?.[0] || null;

export function examples(model) {
  if (!model.ALL.length) return [];
  const md = dayDate(model.maxDay), lastFY = +model.fyList.at(-1).slice(2, 6), idx = Math.floor(((md.getUTCFullYear() * 12 + md.getUTCMonth()) - (lastFY * 12 + 6)) / 3) + 1, Q = mkFQ(lastFY, idx).label, F = mkFY(lastFY).label;
  const out = [`Create a PPT for ${Q}`, `Revenue summary for ${Q}`, `Top 5 clients in ${F}`, `Which room is busiest?`, `Monthly revenue for ${F}`, `Discount rate by segment`];
  if (model.fyList.length > 1) out.splice(3, 0, `Compare ${F} with ${mkFY(lastFY - 1).label}`);
  return out;
}

const HELP = 'I answer questions from your loaded booking data and can build a PowerPoint from it. Everything runs in your browser, and my numbers come from the same calculations as the dashboard.\n\n**Try asking**\n• Revenue, sales or a summary for a quarter, month or year\n• Top clients, or how one client did (“How did General Dynamics do?”)\n• Busiest rooms, weekdays and start times\n• Discounts and discount rate by segment\n• Compare two periods (“Compare FY26 with FY25”)\n• “Create a PPT for FY26 Q4”\n\nYou can add a segment (“for ASU”) or a period (“in March 2026”, “Q2”, “all years”).';

const noData = (c) => ({
  text: `There are no bookings${c.seg ? ' for ' + c.seg : ''} in **${c.P.label}** (${fmtDay(c.P.d0, true)} – ${fmtDay(c.P.d1, true)}). The loaded data covers ${fmtDay(c.model.allMin, true)} – ${fmtDay(c.model.maxDay, true)}.`,
  buttons: c.model.fyList.map((f) => ({ label: fyShort(f), send: `Summary for ${fyShort(f)}` })),
});

function follow(c, intent) {
  const s = c.seg ? ` for ${c.seg}` : '', L = c.P.label, all = [
    ['deck', { label: 'Create a PPT for this period', send: `Create a PPT for ${L}${s}` }], ['clients', { label: 'Top clients', send: `Top 5 clients in ${L}${s}` }],
    ['trend', { label: 'Monthly trend', send: `Monthly revenue for ${L}${s}` }], ['rooms', { label: 'Busiest rooms', send: `Which room is busiest in ${L}${s}?` }], ['discounts', { label: 'Discounts', send: `Discount rate in ${L}${s}` }],
  ];
  return all.filter(([k]) => k !== intent).slice(0, 3).map((x) => x[1]);
}

function run(intent, P, seg, args, model, notes) {
  const c = ctxOf(model, P, seg, args);
  if (!c.cur.length) return noData(c);
  const state = { intent, P, seg, args }, tail = [];
  if (c.partial) tail.push(`Data for this period runs through ${fmtDay(c.end, true)}.`);
  if (notes?.assumed) tail.push(notes.assumed);
  if (notes?.defaulted) tail.push(`You did not name a period, so I used ${P.label} (${rangeOf(c)}).`);
  const note = tail.join(' ');
  const head = `**${scopeOf(c)}** · ${rangeOf(c)}\n`;
  const reply = (sl) => ({ head, text: head + [sl.takeaway, ...sl.bullets].map((x) => '• ' + x).join('\n'), slides: [sl], buttons: follow(c, intent), state, note });

  if (intent === 'deck') {
    const slides = standardDeck(c);
    const intro = `I built a **${slides.length}-slide deck** for **${scopeOf(c)}** (${rangeOf(c)}). It is in your deck below: review, reorder or rename the slides, then download.\n`;
    return { intro, text: intro + slides.map((s, i) => `${i + 1}. ${s.title}`).join('\n'), deck: { slides, name: `SkySong EMS ${P.label}${seg ? ' ' + seg : ''}`.replace(/[^A-Za-z0-9 ._-]/g, '') }, buttons: [{ label: 'Download PPT', action: 'download' }, { label: 'Summary for this period', send: `Revenue summary for ${P.label}${seg ? ' for ' + seg : ''}` }], state, note };
  }
  if (intent === 'summary') return reply(sSummary(c));
  if (intent === 'trend') return reply(sTrend(c));
  if (intent === 'segments') return reply(sSegments(c));
  if (intent === 'clients') return reply(sClients(c));
  if (intent === 'rooms') return reply(sRooms(c));
  if (intent === 'days') return reply(sDays(c));
  if (intent === 'discounts') return reply(sDiscounts(c));
  if (intent === 'quality') return reply(sQuality(c));
  if (intent === 'years') return reply(sYears(c));
  if (intent === 'client') {
    const alt = args.alts || [];
    if (!c.cur.some((b) => b.host === args.client)) return { text: `**${args.client}** had no bookings in ${scopeOf(c)}.`, buttons: P.kind === 'all' ? [] : [{ label: 'Show all years', send: `How did ${args.client} do in all years?` }] };
    const r = reply(sClient(c, args.client));
    if (alt.length) r.buttons = alt.slice(0, 3).map((h) => ({ label: h.length > 34 ? h.slice(0, 33) + '…' : h, send: `How did ${h} do in ${P.label}?` }));
    return r;
  }
  if (intent === 'room') {
    if (!c.cur.some((b) => b.room === args.room)) return { text: `**${args.room}** had no bookings in ${scopeOf(c)}.`, buttons: P.kind === 'all' ? [] : [{ label: 'Show all years', send: `How is ${args.room} doing in all years?` }] };
    return reply(sRoom(c, args.room));
  }
  return null;
}

function compareReply(model, P1, P2, seg) {
  if (P1.d0 < P2.d0) [P1, P2] = [P2, P1];
  const c1 = ctxOf(model, P1, seg), c2 = ctxOf(model, P2, seg);
  if (!c1.cur.length) return noData(c1);
  if (!c2.cur.length) return noData(c2);
  const sl = sCompare(c1, c2), head = `**${sl.title}**\n`;
  return { head, text: head + [sl.takeaway, ...sl.bullets].map((x) => '• ' + x).join('\n'), slides: [sl], buttons: follow(c1, 'compare'), state: { intent: 'compare', P: P1, seg, args: { P2 } }, note: c1.partial ? `Data for ${P1.label} runs through ${fmtDay(c1.end, true)}, so the comparison is partly complete.` : '' };
}

/** last: the state of the previous answer, so "what about Q3?" can reuse it. */
export function ask(input, model, last) {
  const raw = input.trim(), t = raw.toLowerCase().replace(/[’]/g, "'");
  if (!model.ALL.length) return { text: 'No data is loaded yet. Open Settings and upload the Excel files first.' };
  if (!t) return null;
  if (/^(hi|hello|hey|thanks|thank you|thx|good (morning|afternoon|evening))\b[\s!.]*$/.test(t)) return { local: true, text: /^th/.test(t) ? 'You are welcome. Ask another question or build a deck whenever you like.' : 'Hello. Ask me about revenue, clients, rooms or discounts, or ask me to create a PPT.', buttons: examples(model).slice(0, 4).map((e) => ({ label: e, send: e })) };
  if (/\b(help|what can you|what do you do|examples?|how (do|can) i use)\b/.test(t) && !DECK.test(t)) return { local: true, text: HELP, buttons: examples(model).map((e) => ({ label: e, send: e })) };
  if (/\b(clear|empty|reset)\b.*\b(deck|slides?|ppt)\b/.test(t)) return { local: true, text: 'Cleared your deck.', action: 'clearDeck' };
  if (/\b(clear|reset|delete)\b.*\b(chat|conversation|messages?)\b/.test(t)) return { local: true, text: '', action: 'clearChat' };
  if (/\badd\b.*\b(this|that|it|answer|slide)\b.*\b(deck|ppt|presentation|slides?)\b|\badd to (the |my )?(deck|ppt)\b/.test(t)) return { local: true, text: last?.slides?.length ? 'Added to your deck.' : 'There is nothing to add yet. Ask a question first.', action: last?.slides?.length ? 'addLast' : undefined };
  if (/\b(download|save|export|get)\b.*\b(ppt|pptx|powerpoint|deck|slides?|presentation|it)\b/.test(t) && !/\b(create|make|build|generate|prepare)\b/.test(t) && !parsePeriod(raw, model).explicit) return { local: true, text: 'Preparing your PowerPoint…', action: 'download' };

  const pr = parsePeriod(raw, model);
  if (pr.ambiguous) {
    const { q, year } = pr.ambiguous, strip = raw.replace(/\bq\s?[1-4]\b/i, '').replace(/\b20\d\d\b/, '').replace(/\b(of|in)\s*(?=\s|$)/gi, '').replace(/\s+/g, ' ').trim();
    const f = mkFQ(year - 1, q), k = mkCQ(year, q);
    return { local: true, text: `“Q${q} of ${year}” can mean two different periods. Which one do you want?`, buttons: [{ label: `FY${yy(year)} Q${q} · ${f.range}`, send: `${strip} FY${yy(year)} Q${q}` }, { label: `Calendar Q${q} ${year} · ${k.range}`, send: `${strip} calendar Q${q} ${year}` }] };
  }
  const deck = DECK.test(t) && /\b(create|make|build|generate|prepare|give|need|want|can you|could you|please|for|on|of)\b|^(a |an )?(ppt|deck|powerpoint)/.test(t);
  let intent = deck ? 'deck' : detect(t), args = {}, seg = null, notes = { assumed: pr.assumed, defaulted: !pr.explicit };
  const segs = model.SEGS;

  if (!deck) {
    const room = findRoom(t, model.ALL), exact = findClientExact(t, model.ALL);
    if (room && intent !== 'compare') { intent = 'room'; args.room = room; }
    else if (exact) { intent = 'client'; args.client = exact[0]; }
    else if (['summary', 'clientsAny', null].includes(intent) || (intent === 'clients' && !/\b(top|biggest|largest|best|highest|leading|main|most)\b/.test(t))) {
      const hits = searchClients(raw, model.ALL, segs);
      if (hits.length) { intent = 'client'; args.client = hits[0]; args.alts = hits.slice(1); }
    }
  }
  if (intent !== 'client') seg = segOf(t, segs);
  if (intent === 'clientsAny') intent = 'clients';
  if (intent === 'segments' && seg) intent = 'summary';
  const P = pr.P;

  if ((intent === 'client' || intent === 'room') && !pr.explicit) { notes.defaulted = false; return withAll(run(intent, mkAll(model), null, args, model, notes)); }

  if (intent === 'clients') {
    const n = t.match(/\btop\s+(\d{1,2})\b|\b(\d{1,2})\s+(?:top|biggest|largest|best)\b/), w = t.match(/\b(?:top|biggest|largest|best)\s+(one|two|three|four|five|six|seven|eight|nine|ten|fifteen)\b/);
    args.n = Math.min(15, +(n?.[1] || n?.[2]) || NUMW[w?.[1]] || 5);
    args.metric = /\bhours\b/.test(t) ? 'hrs' : /\b(bookings|events|most booked|most often)\b/.test(t) ? 'n' : /\bgross\b/.test(t) ? 'gross' : 'net';
  }
  if (intent === 'rooms') { args.asc = /\b(least|lowest|quiet|quietest|underused|under-used|worst|fewest)\b/.test(t); args.n = 10; }

  if (intent === 'compare') {
    const parts = raw.split(/\b(?:vs\.?|versus|against|compared (?:to|with)|and|with|to)\b/i), found = parts.map((p) => parsePeriod(p, model)).filter((x) => x.explicit && x.P);
    let P1 = found[0]?.P, P2 = found[1]?.P;
    if (!P1) { if (/\bsegments?\b/.test(t)) intent = 'segments'; else { intent = 'summary'; } }
    else {
      if (!P2 || P2.d0 === P1.d0) P2 = prevOf(P1);
      if (!P2) { intent = 'summary'; }
      else {
        return compareReply(model, P1, P2, seg);
      }
    }
  }

  if (!intent) {
    if (last && (pr.explicit || seg)) {
      const li = last.intent === 'compare' ? 'summary' : last.intent;
      return run(li, pr.explicit ? P : last.P, seg ?? last.seg, last.args || {}, model, { ...notes, defaulted: false });
    }
    return { text: 'I did not catch that. I can answer questions about revenue, clients, rooms, days and times, discounts and segments, compare periods, and build a PowerPoint. Try one of these:', buttons: examples(model).map((e) => ({ label: e, send: e })) };
  }
  return run(intent, P, seg, args, model, notes) || { text: 'I could not work that out. Try rephrasing, or ask for help.' };
}

// A client asked about without a period covers every loaded year.
function withAll(r) { if (r?.text) r.note = 'Covering all loaded years because you did not name a period.'; return r; }

/* ---------- optional AI helpers (see ai.js). The AI never calculates: it only picks the query and words the result. ---------- */
const clampI = (x, a, b) => Math.min(b, Math.max(a, Math.round(+x) || a));
/** Facts about the loaded data that the AI needs to read a question (no bookings, no client names). */
export function aiContext(model) {
  return {
    fiscalYears: model.fyList.map((f) => `${fyShort(f)} = Jul ${f.slice(2, 6)} – Jun ${f.slice(7)}`),
    dataRange: `${fmtDay(model.allMin, true)} – ${fmtDay(model.maxDay, true)}`,
    segments: model.SEGS,
    rooms: [...new Set(model.ALL.map((b) => b.room))].filter((r) => r && r !== '—'),
  };
}
function perOf(o, model) {
  if (!o || !o.type) return null;
  const md = dayDate(model.maxDay), maxY = md.getUTCFullYear(), maxM = md.getUTCMonth(), lastFY = +model.fyList.at(-1).slice(2, 6), idx = Math.floor(((maxY * 12 + maxM) - (lastFY * 12 + 6)) / 3) + 1;
  const fyS = (+o.fy_end_year || lastFY + 1) - 1, qn = clampI(o.quarter, 1, 4);
  switch (o.type) {
    case 'fy': return mkFY(fyS);
    case 'fq': return mkFQ(fyS, qn);
    case 'cq': return +o.year ? mkCQ(+o.year, qn) : null;
    case 'month': { const m = clampI(o.month, 1, 12) - 1; return mkM(+o.year || (m <= maxM ? maxY : maxY - 1), m); }
    case 'all': return mkAll(model);
    case 'latest_quarter': return mkFQ(lastFY, idx);
    case 'latest_month': return mkM(maxY, maxM);
    case 'latest_year': return mkFY(lastFY);
    default: return null;
  }
}
function findHosts(phrase, rows) {
  const words = norm(String(phrase || '')).split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
  if (!words.length) return [];
  const net = {}; rows.forEach((b) => (net[b.host] = (net[b.host] || 0) + b.net));
  return hostsOf(rows).filter((h) => { const n = norm(h); return words.every((w) => n.includes(w)); }).sort((a, b) => net[b] - net[a]);
}
/** Runs a query the AI produced. Returns null when it does not make sense, so the built-in rules can answer instead. */
export function runStructured(q, model) {
  if (!q || typeof q !== 'object' || !model.ALL.length) return null;
  const intent = String(q.intent || ''), seg = model.SEGS.includes(q.segment) ? q.segment : null, lastFY = +model.fyList.at(-1).slice(2, 6);
  let P = perOf(q.period, model); const explicit = !!P; if (!P) P = mkFY(lastFY);
  const notes = { defaulted: !explicit }, args = {};
  if (intent === 'compare') { const P2 = perOf(q.compare_with, model) || prevOf(P); return P2 ? compareReply(model, P, P2, seg) : null; }
  if (intent === 'client' || intent === 'room') {
    if (intent === 'client') { const hits = findHosts(q.client, model.ALL); if (!hits.length) return null; args.client = hits[0]; args.alts = hits.slice(1); }
    else { const rooms = [...new Set(model.ALL.map((b) => b.room))], room = rooms.find((r) => r === q.room) || findRoom(String(q.room || ''), model.ALL); if (!room) return null; args.room = room; }
    if (!explicit) { notes.defaulted = false; return withAll(run(intent, mkAll(model), null, args, model, notes)); }
    return run(intent, P, null, args, model, notes);
  }
  if (!['deck', 'summary', 'trend', 'segments', 'clients', 'rooms', 'days', 'discounts', 'quality', 'years'].includes(intent)) return null;
  if (intent === 'clients') { args.n = clampI(q.top_n || 5, 1, 15); args.metric = { net: 'net', gross: 'gross', bookings: 'n', hours: 'hrs' }[q.metric] || 'net'; }
  if (intent === 'rooms') { args.asc = !!q.ascending; args.n = 10; }
  return run(intent, P, seg, args, model, notes);
}
/** Puts AI-written wording into an answer, and adds an executive summary slide to a deck. */
export function applyTexts(r, texts = {}, summary) {
  const fix = (sl) => { const t = texts[sl.id]; if (t?.takeaway) { sl.takeaway = t.takeaway; sl.bullets = t.bullets || []; } };
  r.slides?.forEach(fix);
  if (r.slides && r.head != null) r.text = r.head + [r.slides[0].takeaway, ...r.slides[0].bullets].map((x) => '• ' + x).join('\n');
  if (r.deck) {
    r.deck.slides.forEach(fix);
    if (summary?.length) r.deck.slides.splice(1, 0, slide({ title: 'Executive summary', takeaway: summary[0], bullets: summary.slice(1), foot: r.deck.slides[1]?.foot || '' }));
    r.text = r.intro.replace(/\*\*\d+-slide deck\*\*/, `**${r.deck.slides.length}-slide deck**`) + r.deck.slides.map((s, i) => `${i + 1}. ${s.title}`).join('\n');
  }
  r.ai = true; return r;
}
