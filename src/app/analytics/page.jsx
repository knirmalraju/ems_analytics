'use client';
import { useApp } from '@/context/AppContext';
import { line, bars, groupBars, donut, heatTable, money, moneyK, num, pct, esc, DOW, DOWL, fmtHour } from '@/lib/charts';
import { agg, groups, median, monthName, monthShort, tipRow, weekdayOccurrences, SEGCOL } from '@/lib/stats';
import { Card, Html, PageHeader } from '@/components/ui';

export default function Analytics() {
  const { model, rows } = useApp(), { MONTHS } = model;
  const ms = MONTHS.map((m) => agg(rows.filter((b) => b.m === m))), ml = MONTHS.map(monthShort);
  let cg = 0, cn = 0; const cumG = ms.map((x) => (cg += x.gross)), cumN = ms.map((x) => (cn += x.net));
  const hours = Array.from({ length: 16 }, (_, i) => i + 6), occ = DOW.map(() => hours.map(() => 0));
  rows.forEach((b) => { for (let h = Math.floor(b.hour); h < b.hour + b.hrs; h++) if (h >= 6 && h <= 21) occ[b.dow][h - 6]++; });
  const days = weekdayOccurrences(model), avg = DOW.map((_, d) => rows.filter((b) => b.dow === d).length / days[d]);
  const bands = [['<1h', 0, 1], ['1–2h', 1, 2], ['2–4h', 2, 4], ['4–6h', 4, 6], ['6–8h', 6, 8], ['8–10h', 8, 10], ['10h+', 10, 99]], dc = bands.map(([, a, b]) => rows.filter((r) => r.hrs >= a && r.hrs < b).length);
  const pays = groups(rows, (b) => b.pay).sort((a, b) => b.gross - a.gross);
  return <>
    <PageHeader title="Analytics" sub="Seasonality, weekly rhythm and time-of-day utilisation for the whole fiscal year" />
    <div className="grid g21">
      <Card i={3} title="Gross vs net by month"><Html html={groupBars({ labels: ml, a: ms.map((x) => x.gross), b: ms.map((x) => x.net), legend: ['Gross', 'Net'], tip: (i) => `<div class="th">${monthName(MONTHS[i])}</div>${tipRow('var(--acc3)', 'Gross', money(ms[i].gross))}${tipRow('var(--acc)', 'Net', money(ms[i].net))}` })} /></Card>
      <Card i={4} title="Cumulative revenue"><Html html={line({ labels: ml, w: 430, h: 260, xEvery: 1, series: [{ name: 'Gross', vals: cumG, color: 'var(--mute2)', dash: 1 }, { name: 'Net', vals: cumN, color: 'var(--acc)', area: 1 }], tip: (i) => `<div class="th">Through ${monthName(MONTHS[i])}</div>${tipRow('var(--mute2)', 'Gross', money(cumG[i]))}${tipRow('var(--acc)', 'Net', money(cumN[i]))}` })} /></Card>
    </div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card i={5} title="When rooms are occupied" note="bookings per hour"><Html html={heatTable({ rows: DOW.map((_, i) => i), cols: hours, get: (r, c) => occ[r][c - 6], rowLabel: (r) => DOW[r], colLabel: (c) => ((c + 11) % 12 + 1) + (c < 12 ? 'a' : 'p'), cellH: 26, tip: (r, c, v) => `<div class="th">${DOWL[r]} · ${fmtHour(c)}</div><div class="big2">${v}</div>` })} /></Card>
      <Card i={6} title="Weekday rhythm" note="avg bookings per day"><Html html={bars({ labels: DOW, vals: avg, fmtV: (v) => v.toFixed(1), tip: (i) => `<div class="th">${DOWL[i]}</div><div class="big2">${avg[i].toFixed(1)}</div>` })} /></Card>
    </div>
    <div className="grid g3" style={{ marginTop: 14 }}>
      <Card i={7} title="Booking length" right={<span className="chip">Median {median(rows.map((b) => b.hrs)).toFixed(1)}h</span>}><Html html={bars({ labels: bands.map((b) => b[0]), vals: dc, w: 400, h: 240, tip: (i) => `<div class="th">${bands[i][0]}</div><div class="big2">${num(dc[i])}</div>` })} /></Card>
      <Card i={8} title="Payment method">
        <Html style={{ display: 'grid', placeItems: 'center' }} html={donut({ items: pays.map((p, i) => ({ label: p.name, val: p.gross, color: SEGCOL[i % 6], tip: `<div class="th">${esc(p.name)}</div><div class="big2">${money(p.gross)}</div>` })), size: 180, center: [pays.length, 'methods'] })} />
        {pays.map((p, i) => <div key={p.name} className="metric" style={{ gridTemplateColumns: 'auto 1fr auto auto' }}><i style={{ width: 10, height: 10, borderRadius: 3, background: SEGCOL[i % 6] }} /><span>{p.name}</span><b>{moneyK(p.gross)}</b><span className="note">{pct(p.rate)} off</span></div>)}
      </Card>
      <Card i={9} title="Bookings & room hours" note="bookings ×5"><Html html={line({ labels: ml, w: 430, h: 250, xEvery: 2, fmtY: (v) => num(v), series: [{ name: 'Room hours', vals: ms.map((x) => x.hrs), color: 'var(--dark)' }, { name: 'Bookings ×5', vals: ms.map((x) => x.n * 5), color: 'var(--acc)', area: 1 }], tip: (i) => `<div class="th">${monthName(MONTHS[i])}</div>${tipRow('var(--acc)', 'Bookings', num(ms[i].n))}${tipRow('var(--dark)', 'Room hours', num(ms[i].hrs) + 'h')}` })} /></Card>
    </div>
  </>;
}
