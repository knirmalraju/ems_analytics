'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { line, bars, flow, calendar, donut, spark, money, moneyK, num, pct, esc, DOW, DOWL, fmtDay } from '@/lib/charts';
import { agg, bucket, countByDay, dow, fyColor, fyShort, groups, hostStats, inW, periodWindow, streaks, tipRow, SEGCOL } from '@/lib/stats';
import { Card, CountUp, Delta, HBar, Html, Icon, PageHeader, Reveal, Seg } from '@/components/ui';

export default function Overview() {
  const app = useApp(), { model, rows, allRows } = app, { D, SEGS, FYSTART, maxDay } = model;
  const [rv, setRv] = useState('gross'), [scope, setScope] = useState('period'), [dseg, setDseg] = useState('All'), [health, setHealth] = useState('All');
  const W = periodWindow(model, app.grain, app.quarter), nop = W.none, cur = inW(allRows, W.cur), prv = inW(allRows, W.prev), A = agg(cur), P = agg(prv), step = W.step;
  const series = (k) => bucket(cur, W.cur, step, (r) => (k === 'n' ? r.length : agg(r)[k]));
  const int = (v) => num(Math.round(v));
  const kpis = [['Gross sales', 'gross', money], ['Net sales', 'net', money], ['Discount rate', 'rate', (v) => (v * 100).toFixed(1) + '%'], ['Bookings', 'n', int], ['Room hours', 'hrs', (v) => int(v) + 'h'], ['Active clients', 'clients', int], ['Avg booking value', 'avgGross', money], ['Avg booking length', 'avgLen', (v) => v.toFixed(1) + 'h']];

  const sumK = (r) => r.reduce((s, b) => s + b[rv], 0), cv = bucket(cur, W.cur, step, sumK), pv = bucket(prv, W.prev, step, sumK).slice(0, cv.length);
  while (pv.length < cv.length) pv.push(null);
  if (nop) pv.fill(null);
  const tot = sumK(cur), ptot = sumK(prv);
  const revenue = line({ labels: cv.map((_, i) => fmtDay(W.cur[0] + i * step)), series: [...(nop ? [] : [{ name: 'Previous', vals: pv, color: 'var(--mute2)', dash: 1 }]), { name: 'This period', vals: cv, color: 'var(--acc)', area: 1 }], tip: (i) => `<div class="th">${fmtDay(W.cur[0] + i * step)}</div>${tipRow('var(--acc)', 'This period', money(cv[i]))}${tipRow('var(--mute2)', 'Previous', pv[i] == null ? '—' : money(pv[i]))}` });

  const conf = cur.filter((b) => b.status === 'Reserved'), C = agg(conf), card = agg(conf.filter((b) => b.pay === 'Credit Card'));
  const billing = flow({ stages: [{ label: 'Gross', val: A.gross }, { label: 'Confirmed', val: C.gross }, { label: 'Net', val: C.net }, { label: 'Card cash', val: card.net }] });

  const same = cur.length === rows.length, yearLabel = model.sel ? fyShort(model.sel) : 'All years', periodLabel = app.grain === 'week' ? 'Last 7 days' : W.title.replace(' full year', '');
  const scoped = (same || scope === 'period' ? cur : rows).filter((b) => dseg === 'All' || b.type === dseg);
  const hv = DOW.map((_, d) => agg(scoped.filter((b) => b.dow === d)).hrs), th = hv.reduce((a, b) => a + b, 0), tgt = hv.slice(0, 5).reduce((a, b) => a + b, 0) / 5;

  const counts = countByDay(rows), st = streaks(model, counts), busiest = Math.max(0, ...Object.values(counts));
  const cal = calendar({ from: Math.max(FYSTART, maxDay - 26 * 7 + 1), to: maxDay, counts, cell: 12, gap: 3, tip: (d, v) => `<div class="th">${DOWL[dow(d)]} · ${fmtDay(d, true)}</div><div class="big2">${v}</div><div class="th">click for details</div>` });

  const pick = (l) => (health === 'All' ? l : l.filter((b) => b.status === health)), HA = agg(pick(cur)), HP = agg(pick(prv));
  const metrics = [['Bookings', num(HA.n), { cur: HA.n, prev: HP.n }], ['Avg length', HA.avgLen.toFixed(1) + 'h', { cur: HA.avgLen, prev: HP.avgLen }], ['Discount rate', pct(HA.rate, 1), { cur: HA.rate, prev: HP.rate, pts: true, inv: true }], ['Credit-card share', pct(HA.ccShare), { cur: HA.ccShare, prev: HP.ccShare, pts: true }], ['Zero-dollar (internal)', num(HA.zero), { cur: HA.zero, prev: HP.zero, inv: true }]];

  const all = agg(rows), top = hostStats(model, rows).sort((a, b) => b.net - a.net).slice(0, 7);
  const sg = SEGS.map((t, i) => ({ t, c: SEGCOL[i % 6], ...agg(rows.filter((b) => b.type === t)) })).filter((s) => s.gross > 0), sgTot = sg.reduce((a, s) => a + s.gross, 0) || 1;
  const rm = groups(rows, (b) => b.room).sort((a, b) => b.hrs - a.hrs).slice(0, 7);
  const fyl = model.fyList, nfy = fyl.length, MLAB = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], MI = (m) => (+m.slice(5) - 7 + 12) % 12;
  const fyRows = fyl.map((fy) => allRows.filter((b) => b.fy === fy)), fyAgg = fyRows.map(agg), fyMon = fyRows.map((r) => MLAB.map((_, i) => agg(r.filter((b) => MI(b.m) === i))));
  const yoy = nfy > 1 ? line({ labels: MLAB, xEvery: 1, w: 640, h: 270, series: fyl.map((fy, i) => ({ name: fyShort(fy), vals: fyMon[i].map((x) => (x.n ? x[rv] : null)), color: fyColor(i, nfy), area: i === nfy - 1 })), tip: (i) => `<div class="th">${MLAB[i]}</div>` + fyl.map((fy, k) => (fyMon[k][i].n ? tipRow(fyColor(k, nfy), fyShort(fy), money(fyMon[k][i][rv]) + ` · ${fyMon[k][i].n} bookings`) : '')).join('') }) : '';
  const mix = nfy > 1 ? fyl.map((fy, i) => donut({ items: SEGS.map((t, k) => ({ label: t, val: agg(fyRows[i].filter((b) => b.type === t)).gross, color: SEGCOL[k % 6] })).filter((x) => x.val > 0), size: 170, center: [moneyK(fyAgg[i].gross), fyShort(fy)] })) : [];

  return <>
    <PageHeader grain title="Overview" sub={`Revenue, room utilisation and booking health across ${num(rows.length)} bookings · ${D.fy} · ${D.period}`} />
    <div className="grid g4">{kpis.map(([label, k, f], i) => { const sv = series(k), when = (j) => (step > 1 ? `${fmtDay(W.cur[0] + j * step)} – ${fmtDay(Math.min(W.cur[1], W.cur[0] + j * step + step - 1))}` : fmtDay(W.cur[0] + j * step)); return (
      <Card key={k} i={i + 3} className="kpi"><div className="lbl">{label}<Delta cur={A[k]} prev={nop ? undefined : P[k]} pts={k === 'rate'} inv={k === 'rate'} /></div><div className="v"><div className="num"><CountUp value={A[k]} format={f} /></div><Html html={spark(sv, { w: 104, h: 36, tip: (j) => `<div class="th">${label} · ${when(j)}</div><div class="big2">${f(sv[j])}</div><div class="th">${step > 1 ? 'one week' : 'one day'} of ${W.title}</div>` })} /></div></Card>
    ); })}</div>
    <Reveal className="sec"><h2>Revenue</h2><span>{W.title}{nop ? '' : ` · compared with ${W.vs}`}</span></Reveal>
    <div className="grid g21">
      <Card title="Revenue" note={`· ${W.title}`} right={<><Seg value={rv} onChange={setRv} options={[['gross', 'Gross'], ['net', 'Net']]} /><Link className="iconbtn" style={{ width: 30, height: 30 }} href="/analytics"><Icon name="up" sm /></Link></>}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', margin: '6px 0 10px' }}><div className="big"><CountUp value={tot} format={money} /></div><Delta cur={tot} prev={nop ? undefined : ptot} />{!nop && <span className="note">vs {money(ptot)}</span>}</div>
        <Html html={revenue} />
      </Card>
      <Card title="Billing flow" right={<span className="chip">{A.gross ? pct(C.net / A.gross) : '0%'} kept</span>}><div className="note">Gross list price → cash, {W.title}</div><Html html={billing} /></Card>
    </div>
    {nfy > 1 && <>
      <Reveal className="sec"><h2>Fiscal years</h2><span>{fyl.map(fyShort).join(' vs ')} · all loaded data</span></Reveal>
      <div className="grid g2">
        <Card title="Monthly revenue by fiscal year" right={<Seg value={rv} onChange={setRv} options={[['gross', 'Gross'], ['net', 'Net']]} />}><Html html={yoy} /></Card>
        <Card title="Fiscal year summary"><table><thead><tr><th>Year</th><th className="r">Gross</th><th className="r">Net</th><th className="r">Bookings</th><th className="r">Disc.</th></tr></thead><tbody>{fyl.map((fy, i) => <tr key={fy}><td><b style={{ color: fyColor(i, nfy) }}>{fyShort(fy)}</b></td><td className="r">{moneyK(fyAgg[i].gross)}{i > 0 && <span className="sb"><Delta cur={fyAgg[i].gross} prev={fyAgg[i - 1].gross} /></span>}</td><td className="r">{moneyK(fyAgg[i].net)}{i > 0 && <span className="sb"><Delta cur={fyAgg[i].net} prev={fyAgg[i - 1].net} /></span>}</td><td className="r">{num(fyAgg[i].n)}{i > 0 && <span className="sb"><Delta cur={fyAgg[i].n} prev={fyAgg[i - 1].n} /></span>}</td><td className="r">{pct(fyAgg[i].rate, 1)}</td></tr>)}</tbody></table><div className="note" style={{ marginTop: 10 }}>Deltas compare each year with the one before it.</div></Card>
      </div>
      <div style={{ marginTop: 14 }}><Card title="Segment mix by fiscal year"><div className="grid g2">{fyl.map((fy, i) => <div key={fy}><div style={{ fontWeight: 700, color: fyColor(i, nfy), marginBottom: 4 }}>{fyShort(fy)} · {moneyK(fyAgg[i].gross)} gross</div><Html style={{ display: 'grid', placeItems: 'center' }} html={mix[i]} /></div>)}</div></Card></div>
    </>}
    <Reveal className="sec"><h2>Operations &amp; demand</h2><span>{num(cur.length)} bookings in period</span></Reveal>
    <div className="grid g3">
      <Card title="Room hours by weekday" right={same ? <span className="note">{periodLabel}</span> : <Seg value={scope} onChange={setScope} options={[['period', periodLabel], ['year', yearLabel]]} />}>
        <div className="big" style={{ fontSize: 32, marginBottom: 8 }}><CountUp value={th} />h</div>
        <div className="pills" style={{ marginBottom: 8 }}>{['All', ...SEGS].map((s) => <button key={s} className={dseg === s ? 'on' : ''} onClick={() => setDseg(s)}>{s}</button>)}</div>
        <Html html={bars({ labels: DOW, vals: hv, w: 400, h: 230, target: tgt, targetLabel: `Weekday avg · ${num(tgt)}h`, fmtV: (v) => num(v) + 'h', tip: (i) => `<div class="th">${DOWL[i]}</div><div class="big2">${num(hv[i])}h</div>` })} />
      </Card>
      <Card title="Bookings per day" right={<button className="iconbtn" style={{ width: 30, height: 30 }} title="Open detail" onClick={() => app.openPanel({ type: 'days' })}><Icon name="expand" sm /></button>}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', marginBottom: 10 }}><div className="big" style={{ fontSize: 32 }}><CountUp value={rows.length} /></div><span className="note" style={{ marginLeft: 'auto' }}>Busiest day <b>{busiest}</b> · Streak <b>{st.longest} days</b></span></div>
        <Html html={cal} onClick={(e) => { const c = e.target.closest('[data-day]'); if (c) app.openPanel({ type: 'day', day: +c.dataset.day }); }} />
        <div className="note" style={{ marginTop: 10 }}>Last 26 weeks. Click a day, or expand for the full year in 3D.</div>
      </Card>
      <Card title="Booking health">
        <div className="mtab">{['All', 'Reserved', 'Tentative'].map((t) => <button key={t} className={health === t ? 'on' : ''} onClick={() => setHealth(t)}>{t}</button>)}</div>
        {metrics.map(([l, v, d], i) => <div key={l} className="metric" style={{ '--d': `${260 + i * 65}ms` }}><span>{l}</span><b>{v}</b><span className="d"><Delta {...d} prev={nop ? undefined : d.prev} /></span></div>)}
      </Card>
    </div>
    <Reveal className="sec"><h2>Clients &amp; rooms</h2><span>full year</span></Reveal>
    <div className="grid g3">
      <Card title="Top clients by net revenue" right={<Link className="note" href="/clients">View all</Link>}><HBar rows={top.map((h) => ({ n: h.host, v: h.net, t: moneyK(h.net), host: h.host, tip: `<div class="th">${esc(h.host)}</div><div class="big2">${money(h.net)} net</div><div class="th">${money(h.gross)} gross · ${pct(h.rate)} discounted · ${h.n} bookings · click to open</div>` }))} /></Card>
      <Card title="Revenue by segment">
        <Html style={{ display: 'grid', placeItems: 'center' }} html={donut({ items: sg.map((s) => ({ label: s.t, val: s.gross, color: s.c, tip: `<div class="th">${esc(s.t)}</div><div class="big2">${money(s.gross)}</div>` })), center: [moneyK(all.gross), 'gross'], size: 190 })} />
        {sg.map((s) => <div key={s.t} data-tip={`<div class="th">${esc(s.t)}</div><div class="big2">${money(s.gross)} gross</div><div class="th">Net ${money(s.net)} · ${pct(s.rate)} discounted · ${s.clients} clients · ${num(s.n)} bookings</div>`} style={{ cursor: 'help',  display: 'flex', alignItems: 'center', gap: 8, marginTop: 9 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: s.c }} /><span style={{ flex: 1 }}>{s.t}</span><b>{moneyK(s.gross)}</b><span className="note" style={{ width: 40, textAlign: 'right' }}>{pct(s.gross / sgTot)}</span></div>)}
      </Card>
      <Card title="Busiest rooms" right={<Link className="note" href="/rooms">View all</Link>}><HBar nw={130} rows={rm.map((r) => ({ n: r.name.replace('SkySong ', ''), v: r.hrs, t: num(r.hrs) + 'h', tip: `<div class="th">${esc(r.name)}</div><div class="big2">${num(r.hrs)} room hours</div><div class="th">${num(r.n)} bookings · ${r.avgLen.toFixed(1)}h avg · ${money(r.gross)} gross</div>` }))} /></Card>
    </div>
  </>;
}
