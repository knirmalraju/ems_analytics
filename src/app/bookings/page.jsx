'use client';
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { money, num, fmtDay, fmtHour, DOW } from '@/lib/charts';
import { agg } from '@/lib/stats';
import { Card, ExportButton, Icon, PageHeader, Pager, SegTag, StatusTag } from '@/components/ui';

const COLS = [['date', 'Date'], ['host', 'Client & event'], ['room', 'Room & time'], ['hrs', 'Hrs', 1], ['status', 'Status'], ['type', 'Segment'], ['gross', 'Gross', 1], ['net', 'Net', 1]];

export default function Bookings() {
  const app = useApp();
  const [q, setQ] = useState(app.query), [pay, setPay] = useState('All'), [sort, setSort] = useState({ k: 'date', d: -1 }), [page, setPage] = useState(1);
  useEffect(() => { setQ(app.query); setPage(1); }, [app.query]);
  const list = app.rows.filter((b) => (pay === 'All' || b.pay === pay) && `${b.host} ${b.event} ${b.room} ${b.res}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (typeof a[sort.k] === 'string' ? a[sort.k].localeCompare(b[sort.k]) : a[sort.k] - b[sort.k]) * sort.d || a.hour - b.hour);
  const per = 15, pg = Math.min(page, Math.max(1, Math.ceil(list.length / per))), A = agg(list);
  const by = (k) => { setSort((s) => ({ k, d: s.k === k ? -s.d : ['host', 'room', 'status', 'type'].includes(k) ? 1 : -1 })); setPage(1); };
  return <>
    <PageHeader title="Bookings" sub="Search, filter and sort every booking. Open a row for detail." />
    <Card i={3}>
      <div className="inputs">
        <label className="pill"><Icon name="search" sm /><input placeholder="Search client, event, room, Res ID…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></label>
        <label className="pill">Payment <select value={pay} onChange={(e) => { setPay(e.target.value); setPage(1); }}>{['All', ...new Set(app.model.B.map((b) => b.pay))].map((p) => <option key={p}>{p}</option>)}</select></label>
        <ExportButton kind="bookings" rows={list} className="pill">Export these</ExportButton>
      </div>
      <div className="note" style={{ marginBottom: 8 }}>{num(list.length)} bookings · {money(A.gross)} gross · {money(A.net)} net · {num(A.hrs)}h</div>
      <div style={{ overflow: 'auto' }}><table><thead><tr>{COLS.map(([k, l, r]) => <th key={k} className={`s ${r ? 'r' : ''}`} onClick={() => by(k)}>{l}{sort.k === k ? (sort.d < 0 ? ' ↓' : ' ↑') : ''}</th>)}</tr></thead>
        <tbody>{list.slice((pg - 1) * per, pg * per).map((b) => <tr key={b.i} className="click" onClick={() => app.openPanel({ type: 'booking', i: b.i })}>
          <td style={{ whiteSpace: 'nowrap' }}>{fmtDay(b.day, true)}<span className="sb">{DOW[b.dow]}</span></td><td><span className="nm">{b.host}</span><span className="sb">{b.event}</span></td><td style={{ whiteSpace: 'nowrap' }}>{b.room.replace('SkySong ', '')}<span className="sb">{fmtHour(b.hour)}</span></td><td className="r">{b.hrs}</td><td><StatusTag status={b.status} /></td><td><SegTag type={b.type} /></td><td className="r">{money(b.gross)}</td><td className="r"><b>{money(b.net)}</b></td></tr>)}
          {!list.length && <tr><td colSpan={8} className="empty">No bookings match your filters.</td></tr>}</tbody></table></div>
      <Pager total={list.length} page={pg} per={per} onPage={setPage} />
    </Card>
  </>;
}
