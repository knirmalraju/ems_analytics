'use client';
import { useApp } from '@/context/AppContext';
import { money, num, pct } from '@/lib/charts';
import { agg, dow, insights } from '@/lib/stats';
import { Card, ExportButton, Icon, PageHeader } from '@/components/ui';

export default function Reports() {
  const { model } = useApp(), { B: all, D, FYSTART, maxDay } = model, A = agg(all), ft = D.fileTotals || {};
  const hostB = {}; all.forEach((b) => (hostB[b.host] = (hostB[b.host] || 0) + b.gross));
  const hf = D.hostFile || {}, diffs = Object.keys({ ...hostB, ...hf }).map((h) => ({ h, b: hostB[h] || 0, f: hf[h] || 0, d: (hostB[h] || 0) - (hf[h] || 0) })).filter((x) => Math.abs(x.d) > 0.5).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const eq = (a, b) => b != null && Math.abs(a - b) < 0.01, gap = ft.host != null ? A.gross - ft.host : null;
  const unm = all.filter((b) => !b.matched), tent = agg(all.filter((b) => b.status === 'Tentative')), over = all.filter((b) => b.net > b.gross + 0.001);
  const res = {}; all.forEach((b) => (res[b.res] = (res[b.res] || 0) + 1));
  let bd = 0; for (let d = FYSTART; d <= maxDay; d++) if (dow(d) < 5) bd++;
  const wd = new Set(all.filter((b) => b.dow < 5).map((b) => b.day)).size;
  const checks = [
    [eq(A.gross, ft.gross), 'Gross sales match the Gross-by-Booking file', `File grand total ${ft.gross != null ? money(ft.gross) : 'not found'}`, money(A.gross)],
    [eq(A.net, ft.net), 'Net sales match the Net-by-Booking file', `File grand total ${ft.net != null ? money(ft.net) : 'not found'}`, money(A.net)],
    [gap != null && Math.abs(gap) < 0.5, 'Gross by Host file reconciles', gap == null ? 'Host file total not found' : `Difference from booking files: ${money(gap)}`, ft.host != null ? money(ft.host) : '—'],
    [!over.length, 'Net never exceeds gross', `${over.length} bookings with net above gross`, over.length],
    [!tent.n, 'Tentative reservations', `${money(tent.gross)} gross may not convert`, num(tent.n)],
    [!unm.length, 'Hosts missing from the Host file', `${new Set(unm.map((b) => b.host)).size} hosts had their segment guessed from the name`, num(unm.length)],
    [true, 'Zero-dollar bookings', 'Fully waived at list price', num(A.zero)],
    [true, 'Reservations spanning several dates', 'Same Res ID on multiple days (expected)', num(Object.values(res).filter((c) => c > 1).length)],
    [true, 'Calendar coverage', `${wd} of ${bd} business days have a booking`, pct(wd / (bd || 1))],
  ];
  return <>
    <PageHeader filters={false} title="Reports" sub="Reconciliation against your source files, data-quality checks and insights" />
    <div className="toolbar"><ExportButton rows={all} kind="bookings" className="pill dark">Bookings CSV</ExportButton><ExportButton rows={all} kind="clients" className="pill">Clients CSV</ExportButton><ExportButton rows={all} kind="months" className="pill">Monthly CSV</ExportButton><button className="pill" onClick={() => print()}><Icon name="print" sm /> Print report</button></div>
    <div className="grid g32">
      <Card i={3} title="Reconciliation & data quality">{checks.map(([ok, t, s, v], i) => <div key={t} className="check" style={{ '--d': `${260 + i * 60}ms` }}><span className={`mk ${ok ? '' : 'warn'}`}><Icon name={ok ? 'check' : 'alert'} sm /></span><div><b>{t}</b><small>{s}</small></div><span className="val">{v}</span></div>)}</Card>
      <Card i={4} title="Insights"><div className="insights">{insights(model).map(([ic, text, good], i) => <div key={i} className={`ins ${good ? 'good' : ''}`} style={{ '--d': `${300 + i * 60}ms` }}><span className="ic"><Icon name={ic} sm /></span><span>{text}</span></div>)}</div></Card>
    </div>
    {D.warnings?.length > 0 && <div style={{ marginTop: 14 }}><Card title="Warnings from the source files" note={`${D.warnings.length}`}>{D.warnings.map((w) => <div key={w} className="check"><span className="mk warn"><Icon name="alert" sm /></span><div><small style={{ color: 'var(--ink)' }}>{w}</small></div><span /></div>)}</Card></div>}
    {diffs.length > 0 && <div style={{ marginTop: 14 }}><Card title="Hosts that differ between booking files and Host file"><table><thead><tr><th>Host</th><th className="r">Booking files</th><th className="r">Host file</th><th className="r">Difference</th></tr></thead><tbody>{diffs.slice(0, 12).map((x) => <tr key={x.h}><td><span className="nm">{x.h}</span></td><td className="r">{money(x.b)}</td><td className="r">{money(x.f)}</td><td className="r"><b>{money(x.d)}</b></td></tr>)}</tbody></table></Card></div>}
  </>;
}
