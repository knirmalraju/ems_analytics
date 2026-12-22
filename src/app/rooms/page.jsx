'use client';
import { useApp } from '@/context/AppContext';
import { heatTable, spark, money, moneyK, num, pct, esc, DOW, DOWL } from '@/lib/charts';
import { agg, groups, monthName, monthShort } from '@/lib/stats';
import { Card, CountUp, Html, PageHeader } from '@/components/ui';

export default function Rooms() {
  const { model, rows } = useApp(), { MONTHS } = model;
  const rs = groups(rows, (b) => b.room).sort((a, b) => b.hrs - a.hrs), total = rs.reduce((s, r) => s + r.hrs, 0) || 1, mx = rs[0]?.hrs || 1;
  const hrs = (list) => list.reduce((s, b) => s + b.hrs, 0), short = (r) => r.name.replace('SkySong ', '');
  return <>
    <PageHeader title="Rooms" sub="Which spaces carry the load: occupied hours, revenue and seasonality by room" />
    <div className="grid g3">{rs.map((r, i) => (
      <Card key={r.name} i={i + 3}>
        <div style={{ display: 'flex', gap: 8 }}><h3 style={{ flex: 1 }}>{short(r)}</h3><span className="chip">{pct(r.hrs / total, 1)} of hours</span></div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', margin: '14px 0 10px' }}><div><div className="big" style={{ fontSize: 28 }}><CountUp value={r.hrs} />h</div><div className="note">{num(r.n)} bookings · {r.avgLen.toFixed(1)}h avg</div></div><Html html={spark(MONTHS.map((m) => hrs(r.rows.filter((b) => b.m === m))), { w: 110, h: 40, color: 'var(--acc)', tip: (j) => { const rr = r.rows.filter((b) => b.m === MONTHS[j]); return `<div class="th">${esc(r.name)} · ${monthName(MONTHS[j])}</div><div class="big2">${num(hrs(rr))}h</div><div class="th">${rr.length} bookings · ${money(agg(rr).gross)} gross</div>`; } })} /></div>
        <div className="hb" style={{ gridTemplateColumns: '1fr 70px' }} data-tip={`<div class="th">${esc(r.name)}</div><div class="big2">${num(r.hrs)}h</div><div class="th">${pct(r.hrs / total, 1)} of all room hours · ${pct(r.hrs / mx)} of the busiest room · ${money(r.gross)} gross</div>`}><span className="tr"><i style={{ width: `${(r.hrs / mx) * 100}%` }} /></span><span className="vv">{moneyK(r.gross)}</span></div>
        <div className="note">Net {money(r.net)} · {pct(r.rate)} discounted</div>
      </Card>
    ))}</div>
    {rs.length > 0 && <><div className="sec"><h2>Patterns</h2></div>
      <div className="grid g32">
        <Card title="Hours by room × month"><Html html={heatTable({ rows: rs, cols: MONTHS, get: (r, m) => hrs(r.rows.filter((b) => b.m === m)), rowLabel: short, colLabel: monthShort, cellH: 24, tip: (r, m, v) => `<div class="th">${esc(r.name)} · ${monthName(m)}</div><div class="big2">${num(v)}h</div>` })} /></Card>
        <Card title="Room × weekday"><Html html={heatTable({ rows: rs, cols: [0, 1, 2, 3, 4, 5, 6], get: (r, d) => hrs(r.rows.filter((b) => b.dow === d)), rowLabel: short, colLabel: (d) => DOW[d], cellH: 24, tip: (r, d, v) => `<div class="th">${esc(r.name)} · ${DOWL[d]}</div><div class="big2">${num(v)}h</div>` })} /></Card>
      </div></>}
  </>;
}
