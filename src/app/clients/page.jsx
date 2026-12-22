'use client';
import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { donut, money, moneyK, num, pct, esc } from '@/lib/charts';
import { agg, hostStats, monthName, SEGCOL } from '@/lib/stats';
import { Card, Html, Icon, Mini, PageHeader, Pager, SegTag } from '@/components/ui';

const COLS = [['host', 'Client'], ['type', 'Segment'], ['n', 'Bookings', 1], ['hrs', 'Hours', 1], ['gross', 'Gross', 1], ['net', 'Net', 1], ['rate', 'Discount', 1]];

export default function Clients() {
  const app = useApp(), { model, rows } = app;
  const [q, setQ] = useState(''), [sort, setSort] = useState({ k: 'gross', d: -1 }), [page, setPage] = useState(1);
  const ag = agg(rows), all = hostStats(model, rows), top = [...all].sort((a, b) => b.gross - a.gross).slice(0, 10);
  const sg = model.SEGS.map((t, i) => ({ t, c: SEGCOL[i % 6], ...agg(rows.filter((b) => b.type === t)) })).filter((s) => s.n);
  const list = all.filter((h) => h.host.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (typeof a[sort.k] === 'string' ? a[sort.k].localeCompare(b[sort.k]) : a[sort.k] - b[sort.k]) * sort.d);
  const per = 12, pg = Math.min(page, Math.max(1, Math.ceil(list.length / per))), mx = Math.max(1, ...list.map((h) => h.net));
  const by = (k) => { setSort((s) => ({ k, d: s.k === k ? -s.d : k === 'host' || k === 'type' ? 1 : -1 })); setPage(1); };
  return <>
    <PageHeader title="Clients" sub={`${num(ag.clients)} client accounts: who books, what they pay and how much they are discounted`} />
    <div className="grid g12">
      <Card i={3} title="Segments">
        <Html style={{ display: 'grid', placeItems: 'center' }} html={donut({ items: sg.map((s) => ({ label: s.t, val: s.gross, color: s.c, tip: `<div class="th">${esc(s.t)}</div><div class="big2">${money(s.gross)}</div>` })), center: [num(ag.clients), 'clients'], size: 190 })} />
        {sg.map((s) => <div key={s.t} className="metric" style={{ gridTemplateColumns: 'auto 1fr auto' }}><i style={{ width: 10, height: 10, borderRadius: 3, background: s.c }} /><span>{s.t}<small className="note" style={{ display: 'block' }}>{s.clients} clients · {pct(s.rate)} discounted</small></span><b>{moneyK(s.net)}<small className="note" style={{ display: 'block' }}>of {moneyK(s.gross)}</small></b></div>)}
      </Card>
      <Card i={4} title="Top 10 clients by gross" right={<span className="note">net / gross</span>}>
        {top.map((h) => <div key={h.host} className="hb" style={{ gridTemplateColumns: '210px 1fr 130px', padding: '7px 0', cursor: 'pointer' }} onClick={() => app.openPanel({ type: 'client', host: h.host })}><span className="n">{h.host}</span><span className="tr" style={{ height: 14 }}><i style={{ width: `${(h.gross / top[0].gross) * 100}%`, opacity: 0.28 }} /><i className="b" style={{ width: `${(h.net / top[0].gross) * 100}%` }} /></span><span className="vv">{moneyK(h.net)} <span className="note">/ {moneyK(h.gross)}</span></span></div>)}
      </Card>
    </div>
    <div className="sec"><h2>All clients</h2><span>click a row to drill in</span></div>
    <Card i={5}>
      <div className="inputs"><label className="pill"><Icon name="search" sm /><input placeholder="Search clients…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></label></div>
      <div style={{ overflow: 'auto' }}><table><thead><tr>{COLS.map(([k, l, r]) => <th key={k} className={`s ${r ? 'r' : ''}`} onClick={() => by(k)}>{l}{sort.k === k ? (sort.d < 0 ? ' ↓' : ' ↑') : ''}</th>)}<th className="r">Monthly net</th></tr></thead>
        <tbody>{list.slice((pg - 1) * per, pg * per).map((h) => <tr key={h.host} className="click" onClick={() => app.openPanel({ type: 'client', host: h.host })}><td><span className="nm">{h.host}</span></td><td><SegTag type={h.type} /></td><td className="r">{num(h.n)}</td><td className="r">{num(h.hrs)}</td><td className="r">{money(h.gross)}</td><td className="r"><span className="bar-in"><i style={{ width: `${(h.net / mx) * 100}%` }} /></span><b>{money(h.net)}</b></td><td className="r">{pct(h.rate)}</td><td className="r"><Mini values={h.months} tips={h.months.map((v, i) => `<div class="th">${monthName(model.MONTHS[i])}</div><div class="big2">${money(v)}</div><div class="th">net revenue · ${esc(h.host)}</div>`)} /></td></tr>)}
          {!list.length && <tr><td colSpan={8} className="empty">No clients match.</td></tr>}</tbody></table></div>
      <Pager total={list.length} page={pg} per={per} onPage={setPage} />
    </Card>
  </>;
}
