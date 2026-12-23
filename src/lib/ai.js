/**
 * Optional Gemini support. Without a key (or when the key stops working) nothing here runs and the built-in rules in
 * chat.js answer instead. The AI never sees the bookings and never does arithmetic:
 *   1. interpret(): turns a free-form question into a small JSON query, which chat.js then calculates locally.
 *   2. polish(): rewrites the wording of slides that were already calculated, and its text is rejected if it contains
 *      any number that was not in the figures it was given.
 * Client names are replaced with "Client A, B…" before anything is sent, unless the person chooses to send real names.
 */
export const DEFAULT_MODEL = 'gemini-flash-latest';
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/', KEY = 'ems-ai';

export class AiError extends Error { constructor(status, message) { super(message); this.status = status; } }
export const friendly = (e) => (e.status === 400 && /key/i.test(e.message) ? 'the key was rejected' : e.status === 401 || e.status === 403 ? 'the key is not allowed to use this model' : e.status === 404 ? 'that model name was not found' : e.status === 429 ? 'the free quota or rate limit was reached' : e.status >= 500 ? 'the AI service is busy' : e.message || 'it could not be reached');

export function loadAI() {
  try { const raw = sessionStorage.getItem(KEY) || localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function saveAI(cfg) {
  try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); (cfg.remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(cfg)); } catch {}
}
export function clearAI() { try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch {} }
export const aiReady = (c) => !!(c && typeof c.key === 'string' && c.key.trim().length > 12);

export async function gemini(cfg, { system, user, timeout = 30000 }) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(`${BASE}${encodeURIComponent(cfg.model || DEFAULT_MODEL)}:generateContent`, {
      method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key.trim() },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } }),
    });
    if (!r.ok) { let m = ''; try { m = (await r.json()).error?.message || ''; } catch {} throw new AiError(r.status, m); }
    const j = await r.json(), txt = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    if (!txt) throw new AiError(0, 'it returned an empty answer');
    try { return JSON.parse(txt.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); } catch { throw new AiError(0, 'it returned an answer that could not be read'); }
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError(0, e.name === 'AbortError' ? 'it took too long to answer' : 'it could not be reached');
  } finally { clearTimeout(timer); }
}
/** Asks Google which models this key can use and picks a current "flash" one. Returns a model name or null. */
export async function findModel(cfg) {
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': cfg.key.trim() } });
    if (!r.ok) return null;
    const names = ((await r.json()).models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, '')).filter((n) => /^gemini-[\d.]+-flash$/.test(n) || n === 'gemini-flash-latest');
    names.sort((a, b) => parseFloat(b.split('-')[1] || 0) - parseFloat(a.split('-')[1] || 0));
    return names[0] || null;
  } catch { return null; }
}
export async function testKey(cfg) {
  try { await gemini(cfg, { system: 'Reply with JSON only: {"ok":true}', user: 'ping', timeout: 20000 }); return cfg.model; }
  catch (e) {
    if (e.status !== 404 && !(e.status >= 500)) throw e;
    const tried = new Set([cfg.model]); let last = e;
    for (const m of ['gemini-flash-latest', await findModel(cfg)]) {
      if (!m || tried.has(m)) continue; tried.add(m);
      try { await gemini({ ...cfg, model: m }, { system: 'Reply with JSON only: {"ok":true}', user: 'ping', timeout: 20000 }); return m; } catch (e2) { last = e2; }
    }
    throw last;
  }
}
async function _unused(cfg) { const j = await gemini(cfg, { system: 'Reply with JSON only: {"ok":true}', user: 'ping', timeout: 20000 }); if (!j) throw new AiError(0, 'no answer'); return true; }

/* ---------- client-name masking ---------- */
const label = (i) => { let s = ''; i++; while (i > 0) { i--; s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26); } return 'Client ' + s; };
const deep = (o, f) => (typeof o === 'string' ? f(o) : Array.isArray(o) ? o.map((x) => deep(x, f)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, deep(v, f)])) : o);
export function makeMasker(hosts, on) {
  const sorted = [...new Set(hosts)].filter((h) => h && h.length >= 4).sort((a, b) => b.length - a.length), fwd = new Map(), back = [];
  const mask = (s) => { if (!on) return s; for (const h of sorted) if (s.includes(h)) { let a = fwd.get(h); if (!a) { a = label(fwd.size); fwd.set(h, a); back.push([a, h]); } s = s.split(h).join(a); } return s; };
  const unmask = (s) => { for (const [a, h] of [...back].sort((x, y) => y[0].length - x[0].length)) s = s.split(a).join(h); return s; };
  return { mask, unmask, maskDeep: (o) => deep(o, mask), unmaskDeep: (o) => deep(o, unmask) };
}

/* ---------- 1. understand a question ---------- */
const QUERY_SHAPE = `{
 "intent": "deck | summary | trend | segments | clients | rooms | days | discounts | quality | compare | client | room | years | unknown",
 "period": { "type": "fy | fq | cq | month | all | latest_quarter | latest_month | latest_year | none", "fy_end_year": 2026, "quarter": 1, "year": 2026, "month": 3 },
 "compare_with": null or the same shape as "period",
 "segment": exactly one of the listed segments, or null,
 "client": "the client name as the user wrote it" or null,
 "room": exactly one of the listed rooms, or null,
 "top_n": number or null,
 "metric": "net | gross | bookings | hours | null",
 "ascending": true if the user wants the least/lowest, else false
}`;
export async function interpret(question, ctx, cfg, masker) {
  const system = `You turn a question about room-booking analytics into a JSON query. You never answer the question and never invent data.
Fiscal years run 1 July to 30 June and are named by the year they end (FY26 = Jul 2025 – Jun 2026). "Q1".."Q4" mean fiscal quarters (Q1 Jul–Sep, Q2 Oct–Dec, Q3 Jan–Mar, Q4 Apr–Jun) unless the user says calendar quarter, which is type "cq" with a "year".
Loaded fiscal years: ${ctx.fiscalYears.join('; ')}. Data covers ${ctx.dataRange}.
Segments: ${ctx.segments.join('; ')}.
Rooms: ${ctx.rooms.join('; ')}.
Intents: deck = create a PowerPoint/slides; summary = revenue, sales, bookings or KPIs; trend = month by month or over time; segments = split by customer segment; clients = ranking of clients; client = one named client; rooms = ranking of rooms; room = one named room; days = busiest weekdays or times; discounts = discounts or waived bookings; quality = data warnings; compare = two periods side by side; years = fiscal years compared; unknown = anything else.
If the user names no period use {"type":"none"}. Return ONLY JSON shaped like:
${QUERY_SHAPE}`;
  const q = await gemini(cfg, { system, user: masker.mask(question), timeout: 25000 });
  return masker.unmaskDeep(q);
}

/* ---------- 2. word the slides ---------- */
const NUM = /\d[\d,]*(?:\.\d+)?/g;
const norm = (x) => x.replace(/,/g, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const numbersIn = (s) => new Set((s.match(NUM) || []).map(norm));
const numbersOk = (text, set) => (text.match(NUM) || []).every((n) => { const v = norm(n); return set.has(v) || (Number.isInteger(+v) && +v <= 12) || (+v >= 2000 && +v <= 2100); });
const clean = (s) => typeof s === 'string' && s.length > 0 && s.length < 400 && !/[<>]/.test(s);

/** Returns { texts: {slideId: {takeaway, bullets}}, summary: [..] } with every sentence checked against the given figures. */
export async function polish(slides, cfg, masker, wantSummary) {
  const content = slides.filter((s) => s.kind !== 'title');
  const payload = content.map((s) => ({ id: s.id, title: s.title, period: s.foot, facts: [s.takeaway, ...s.bullets].filter(Boolean), kpis: s.kpis?.map((k) => ({ label: k.label, value: k.value, change: k.delta?.text })), table: s.table && { head: s.table.head, rows: s.table.rows.slice(0, 10) } }));
  const system = `You write slide text for a leadership presentation about room-booking revenue.
You receive slides. Each has "facts" (sentences that are already correct), optional "kpis" and a "table".
For every slide write "takeaway" (one sentence with the main point) and "bullets" (0 to 3 short supporting sentences, at most 22 words each).
Strict rules: use only numbers that appear in that slide's facts, kpis or table, copied exactly as written (same digits, $ and %). Never calculate, round, estimate or add numbers. Never give causes or outside knowledge. Plain professional English, no emojis, no markdown.${wantSummary ? '\nAlso write "summary": 3 or 4 sentences for an executive summary of the whole deck, using only numbers that appear in the slides.' : ''}
Return ONLY JSON: {"slides":[{"id":"...","takeaway":"...","bullets":["..."]}]${wantSummary ? ',"summary":["..."]' : ''}}`;
  const raw = JSON.stringify(payload), out = await gemini(cfg, { system, user: masker.mask(raw), timeout: 40000 });
  const res = masker.unmaskDeep(out), texts = {}, all = numbersIn(raw);
  for (const t of res.slides || []) {
    const src = payload.find((p) => p.id === t.id); if (!src || !clean(t.takeaway)) continue;
    const bullets = (Array.isArray(t.bullets) ? t.bullets : []).filter(clean).slice(0, 3), set = numbersIn(JSON.stringify(src));
    if ([t.takeaway, ...bullets].every((x) => numbersOk(x, set))) texts[t.id] = { takeaway: t.takeaway, bullets };
  }
  const sum = wantSummary && Array.isArray(res.summary) ? res.summary.filter(clean).slice(0, 4) : [];
  return { texts, summary: sum.length >= 2 && sum.every((x) => numbersOk(x, all)) ? sum : [] };
}
