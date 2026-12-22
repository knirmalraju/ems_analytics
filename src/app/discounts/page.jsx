'use client';
import { useApp } from '@/context/AppContext';
import { line, bars, groupBars, money, moneyK, num, pct, esc } from '@/lib/charts';
import { agg, groups, hostStats, monthName, monthShort, tipRow, SEGCOL } from '@/lib/stats';
import { Card, HBar, Html, PageHeader, SegTag } from '@/components/ui';

export default function Discounts() {
  const app = useApp(), { model, rows } = app, { MONTHS } = model;
  const A = agg(rows), full = rows.filter((b) => b.gross > 0 && b.net === 0), part = rows.filter((b) => b.gross > 0 && b.net > 0 && b.net < b.gross), disc = rows.filter((b) => b.disc > 0);
  const kpis = [['Total discount', money(A.disc), `${pct(A.rate, 1)} of gross`], ['100% discounted', num(full.length), `${money(agg(full).gross)} of list price waived`], ['Partially discounted', num(part.length), `${money(agg(part).disc)} off`], ['Avg discount when discounted', pct(disc.length ? disc.reduce((s, b) => s + b.disc / b.gross, 0) / disc.length : 0), `${num(disc.length)} bookings`]];
  const sg = model.SEGS.map((t) => ({ t, ...agg(rows.filter((b) => b.type === t)) })).filter((s) => s.n);
  const bs = [['0%', -1, 0], ['1–25%', 0, 0.25], ['25–50%', 0.25, 0.5], ['50–75%', 0.5, 0.75], ['75–99%', 0.75, 0.999], ['100%', 0.999, 2]], dc = bs.map(([, a, b], i) => rows.filter((r) => { const p = r.gross ? r.disc / r.gross : 0; return i === 0 ? p <= 0 : p > a && p <= b; }).length);
  const mr = MONTHS.map((m) => agg(rows.filter((b) => b.m === m))), top = hostStats(model, rows).sort((a, b) => b.disc - a.disc).slice(0, 10), pays = groups(rows, (b) => b.pay).sort((a, b) => b.disc - a.disc);
  return <>
    <PageHeader title="Discounts" sub="Where gross list price turns into net revenue, and who gets the most off" />
    <div className="grid g4">{kpis.map(([l, v, s], i) => <Card key={l} i={i + 3} className="kpi"><div className="lbl">{l}</div><div className="v"><div className="num">{v}</div></div><div className="note" style={{ marginTop: 10 }}>{s}</div></Card>)}</div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card title="Gross vs net by segment"><Html html={groupBars({ labels: sg.map((s) => s.t.replace('SkySong ', 'SS ')), a: sg.map((s) => s.gross), b: sg.map((s) => s.net), colors: sg.map((s) => SEGCOL[model.SEGS.indexOf(s.t) % 6]), legend: ['Gross', 'Net'], w: 520, h: 270, tip: (i) => `<div class="th">${esc(sg[i].t)}</div>${tipRow('var(--acc3)', 'Gross', money(sg[i].gross))}${tipRow('var(--acc)', 'Net', money(sg[i].net))}` })} /></Card>
      <Card title="How deep are the discounts?" note="bookings"><Html html={bars({ labels: bs.map((b) => b[0]), vals: dc, w: 520, h: 270, hi: 5, tip: (i) => `<div class="th">${bs[i][0]} off</div><div class="big2">${num(dc[i])}</div>` })} /></Card>
    </div>
    <div className="grid g21" style={{ marginTop: 14 }}>
      <Card title="Most discounted clients"><div style={{ overflow: 'auto' }}><table><thead><tr><th>Client</th><th>Segment</th><th className="r">Gross</th><th className="r">Net</th><th className="r">Discount</th><th className="r">Rate</th></tr></thead><tbody>{top.map((h) => <tr key={h.host} className="click" onClick={() => app.openPanel({ type: 'client', host: h.host })}><td><span className="nm">{h.host}</span></td><td><SegTag type={h.type} /></td><td className="r">{money(h.gross)}</td><td className="r">{money(h.net)}</td><td className="r"><b>{money(h.disc)}</b></td><td className="r">{pct(h.rate)}</td></tr>)}</tbody></table></div></Card>
      <div className="grid" style={{ alignContent: 'start' }}>
        <Card title="Discount rate by month"><Html html={line({ labels: MONTHS.map(monthShort), xEvery: 1, w: 430, h: 240, fmtY: (v) => (v * 100).toFixed(0) + '%', series: [{ name: 'Discount rate', vals: mr.map((x) => x.rate), color: 'var(--acc)', area: 1 }], tip: (i) => `<div class="th">${monthName(MONTHS[i])}</div>${tipRow('var(--acc)', 'Discount rate', pct(mr[i].rate, 1))}` })} /></Card>
        <Card title="Discount by payment type"><HBar dark nw={130} rows={pays.map((p) => ({ n: p.name, v: p.disc, t: moneyK(p.disc) }))} /></Card>
      </div>
    </div>
  </>;
}
