'use client';
import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { calendar, iso3d, line, bars, money, moneyK, pct, num, DOW, DOWL, fmtDay, fmtHour } from '@/lib/charts';
import { agg, countByDay, dow, groups, hostStats, median, monthName, monthShort, streaks, tipRow, weekdayOccurrences } from '@/lib/stats';
import { CopyImage, ExportButton, HBar, Html, Icon, Mini, Seg, SegTag, StatusTag } from './ui';

const Block = ({ title, right, children }) => <div className="card">{title && <div className="hd"><h3>{title}</h3><div className="r">{right}<CopyImage /></div></div>}{children}</div>;
const Stat = ({ label, value, unit, acc }) => <div><small>{label}</small><b className={acc ? 'acc' : ''}>{value}{unit && <em>{unit}</em>}</b></div>;

export default function Panels() {
  const app = useApp(), top = app.panels.at(-1);
  const [mode, setMode] = useState('grid');
  const View = { days: Days, day: Day, client: Client, booking: Booking }[top?.type];
  const p = top ? View({ app, p: top, mode, setMode }) : null;
  return (
    <>
      <div className={`scrim ${top ? 'on' : ''}`} onClick={app.closePanel} />
      <aside className={`panel ${top ? 'on' : ''}`}>
        {p && <>
          <div className="ph"><div><h2>{p.title}</h2><p>{p.sub}</p></div><div className="r">{p.right}{app.panels.length > 1 && <button className="pill" onClick={app.backPanel}>← Back</button>}<button className="iconbtn" onClick={app.closePanel} title="Close (Esc)"><Icon name="x" sm /></button></div></div>
          <div className="pb" key={app.panels.length + top.type}>{p.body}</div>
        </>}
      </aside>
    </>
  );
}

// The views below are plain render functions (no hooks).
function Days({ app, mode, setMode }) {
  const { model, rows } = app, { FYSTART, maxDay } = model;
  const counts = countByDay(rows), st = streaks(model, counts), busiest = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [maxDay, 0];
  const tip = (d, v) => `<div class="th">${DOWL[dow(d)]} · ${fmtDay(d, true)}</div><div class="big2">${v}</div><div class="th">booking${v === 1 ? '' : 's'}</div>`;
  const heat = mode === '3d' ? iso3d({ from: FYSTART, to: maxDay, counts, tip }) : calendar({ from: FYSTART, to: maxDay, counts, cell: 8, gap: 2.2, tip });
  const occ = weekdayOccurrences(model), avg = DOW.map((_, d) => rows.filter((b) => b.dow === d).length / occ[d]);
  const bands = [['<2h', 0, 2], ['2–4h', 2, 4], ['4–8h', 4, 8], ['8–10h', 8, 10], ['10h+', 10, 99]], bc = bands.map(([, a, b]) => rows.filter((r) => r.hrs >= a && r.hrs < b).length);
  const wk = []; for (let s = FYSTART - dow(FYSTART); s <= maxDay; s += 7) wk.push(s);
  const week = (status) => wk.map((s) => rows.filter((b) => b.day >= s && b.day < s + 7 && b.status === status).length), wr = week('Reserved'), wt = week('Tentative');
  const hs = hostStats(model, rows).sort((a, b) => b.n - a.n).slice(0, 6);
  return {
    title: 'Bookings per day', sub: `${model.D.fy} · ${app.seg === 'All' ? 'all segments' : app.seg} · ${fmtDay(FYSTART)} – ${fmtDay(maxDay, true)}`,
    right: <><Seg value={mode} onChange={setMode} options={[['3d', '3D'], ['grid', 'Grid']]} /><ExportButton kind="bookings" className="pill">CSV</ExportButton></>,
    body: <>
      <div className="stat4"><Stat label="Year total" value={num(rows.length)} unit="bookings" acc /><Stat label="Busiest day" value={busiest[1]} unit={fmtDay(+busiest[0])} /><Stat label="Longest streak" value={st.longest} unit="bus. days" /><Stat label="Current streak" value={st.current} unit="bus. days" /></div>
      <Block title="Daily bookings" right={<span className="note">{mode === '3d' ? '3D view' : 'Calendar'}</span>}><Html key={mode} html={heat} onClick={(e) => { const c = e.target.closest('[data-day]'); if (c) app.openPanel({ type: 'day', day: +c.dataset.day }); }} /><div className="note">Hover for details{mode === 'grid' ? ' · click a cell to open that day' : ''}</div></Block>
      <div className="grid g2" style={{ gap: 12 }}>
        <Block title="Weekday rhythm"><Html html={bars({ labels: DOW.map((d) => d[0]), vals: avg, w: 240, h: 160, fmtY: (v) => v.toFixed(0), fmtV: (v) => v.toFixed(1), tip: (i) => `<div class="th">${DOWL[i]}</div><div class="big2">${avg[i].toFixed(1)}</div>` })} /><div className="note">{DOWL[avg.indexOf(Math.max(...avg))]}s peak · avg per day</div></Block>
        <Block title="Booking length" right={<span className="chip">Median {median(rows.map((b) => b.hrs)).toFixed(1)}h</span>}><Html html={bars({ labels: bands.map((b) => b[0]), vals: bc, w: 240, h: 150, tip: (i) => `<div class="th">${bands[i][0]}</div><div class="big2">${num(bc[i])}</div>` })} /><div className="note">{pct((bc[0] + bc[1]) / (rows.length || 1))} under 4 hours</div></Block>
      </div>
      <Block title="Throughput · weekly" right={<span className="chip">Tentative {wt.reduce((a, b) => a + b, 0)}</span>}><Html html={line({ labels: wk.map((s) => fmtDay(s)), series: [{ name: 'Tentative', vals: wt, color: 'var(--mute2)', dash: 1 }, { name: 'Reserved', vals: wr, color: 'var(--acc)', area: 1 }], w: 500, h: 190, fmtY: (v) => num(v), tip: (i) => `<div class="th">Week of ${fmtDay(wk[i])}</div>${tipRow('var(--acc)', 'Reserved', wr[i])}${tipRow('var(--mute2)', 'Tentative', wt[i])}` })} /></Block>
      <Block title="Most active clients" right={<span className="note">last 8 weeks</span>}><table><thead><tr><th>Client</th><th className="r">Bookings</th><th className="r">Net</th><th className="r">8 wks</th></tr></thead><tbody>{hs.map((h) => <tr key={h.host} className="click" onClick={() => app.openPanel({ type: 'client', host: h.host })}><td><span className="nm" style={{ maxWidth: 190 }}>{h.host}</span></td><td className="r"><b>{h.n}</b></td><td className="r">{moneyK(h.net)}</td><td className="r">{(() => { const w8 = wk.slice(-8), v8 = w8.map((s) => h.rows.filter((b) => b.day >= s && b.day < s + 7).length); return <Mini w={56} values={v8} tips={w8.map((s, i) => `<div class="th">Week of ${fmtDay(s)}</div><div class="big2">${v8[i]} bookings</div>`)} />; })()}</td></tr>)}</tbody></table></Block>
    </>,
  };
}
function Day({ app, p }) {
  const list = app.rows.filter((b) => b.day === p.day).sort((a, b) => a.hour - b.hour), A = agg(list);
  return {
    title: `${DOWL[dow(p.day)]}, ${fmtDay(p.day, true)}`, sub: `${list.length} bookings · ${money(A.gross)} gross · ${money(A.net)} net · ${num(A.hrs)} room hours`,
    body: list.length ? list.map((b) => <div key={b.i} className="card" style={{ cursor: 'pointer' }} onClick={() => app.openPanel({ type: 'booking', i: b.i })}><div style={{ display: 'flex', gap: 10 }}><b style={{ flex: 1 }}>{b.host}</b><StatusTag status={b.status} /></div><div className="note" style={{ margin: '3px 0 8px' }}>{b.event}</div><div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}><span>{b.room}</span><span>{fmtHour(b.hour)} · {b.hrs}h</span><span style={{ marginLeft: 'auto' }}>{money(b.gross)} → <b>{money(b.net)}</b></span></div></div>) : <div className="empty">No bookings on this day.</div>,
  };
}
function Client({ app, p }) {
  const { model } = app, list = model.B.filter((b) => b.host === p.host), A = agg(list), ms = model.MONTHS.map((m) => agg(list.filter((b) => b.m === m)));
  if (!list.length) return { title: p.host, sub: '', body: null };
  const rooms = groups(list, (b) => b.room).sort((a, b) => b.hrs - a.hrs).slice(0, 5).map((r) => ({ n: r.name.replace('SkySong ', ''), v: r.hrs, t: num(r.hrs) + 'h' }));
  return {
    title: p.host, sub: <SegTag type={list[0].type} />,
    body: <>
      <div className="stat4"><Stat label="Gross" value={moneyK(A.gross)} /><Stat label="Net" value={moneyK(A.net)} acc /><Stat label="Discount" value={pct(A.rate)} /><Stat label="Bookings" value={A.n} /></div>
      <Block title="Monthly net revenue"><Html html={bars({ labels: model.MONTHS.map((m) => monthShort(m)[0]), vals: ms.map((x) => x.net), w: 480, h: 170, fmtY: moneyK, tip: (i) => `<div class="th">${monthName(model.MONTHS[i])}</div>${tipRow('var(--acc)', 'Net', money(ms[i].net))}${tipRow('var(--mute2)', 'Gross', money(ms[i].gross))}` })} /></Block>
      <Block title="Rooms used" right={<span className="note">{num(A.hrs)}h total</span>}><HBar rows={rooms} nw={110} /></Block>
      <Block title="Recent bookings"><table><tbody>{[...list].sort((a, b) => b.day - a.day).slice(0, 8).map((b) => <tr key={b.i} className="click" onClick={() => app.openPanel({ type: 'booking', i: b.i })}><td>{fmtDay(b.day)}</td><td><span className="nm" style={{ maxWidth: 190 }}>{b.event}</span><span className="sb">{b.room}</span></td><td className="r"><b>{money(b.net)}</b><span className="sb">{money(b.gross)} gross</span></td></tr>)}</tbody></table></Block>
    </>,
  };
}
function Booking({ app, p }) {
  const b = app.model.B[p.i];
  const kv = [['Client', <a key="c" style={{ cursor: 'pointer', textDecoration: 'underline' }} onClick={() => app.openPanel({ type: 'client', host: b.host })}>{b.host}</a>], ['Segment', <SegTag key="s" type={b.type} />], ['Room', b.room], ['Time', `${fmtHour(b.hour)} – ${fmtHour((b.hour + b.hrs) % 24)} (${b.hrs}h)`], ['Weekday', DOWL[b.dow]], ['Status', <StatusTag key="t" status={b.status} />], ['Payment', b.pay], ['Host matched', b.matched ? 'Yes, official host type' : 'No, inferred from name']];
  return {
    title: b.event || 'Booking', sub: `Res ${b.res} · ${fmtDay(b.day, true)}`,
    body: <>
      <Block><div className="stat4" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}><Stat label="Gross" value={money(b.gross)} /><Stat label="Net" value={money(b.net)} acc /><Stat label="Discount" value={b.gross ? pct(b.disc / b.gross) : '—'} /></div></Block>
      <Block>{kv.map(([k, v]) => <div key={k} className="metric" style={{ gridTemplateColumns: '130px 1fr' }}><span className="note">{k}</span><b style={{ textAlign: 'right' }}>{v}</b></div>)}</Block>
    </>,
  };
}
