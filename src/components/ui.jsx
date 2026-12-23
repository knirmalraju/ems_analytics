'use client';
import { memo, useEffect, useRef, useState } from 'react';
import { icon, miniBars } from '@/lib/charts';
import { quartersAvailable } from '@/lib/stats';
import { useApp } from '@/context/AppContext';

/** Renders trusted, pre-escaped markup from the chart kit. */
export const Html = memo(function Html({ html, as: Tag = 'div', ...p }) { return <Tag {...p} dangerouslySetInnerHTML={{ __html: html }} />; });
export const Icon = ({ name, sm }) => <Html as="span" style={{ display: 'contents' }} html={icon(name, sm ? 'sm' : '')} />;

/** Staggered reveal the first time an element scrolls into view. */
export function Reveal({ i = 0, as: Tag = 'div', className = '', children, ...p }) {
  const ref = useRef(null); const [state, setState] = useState({ in: false, i });
  useEffect(() => {
    const t0 = performance.now();
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); setState({ in: true, i: performance.now() - t0 > 400 ? 0 : i }); }, { threshold: 0.06 });
    io.observe(ref.current); return () => io.disconnect();
  }, [i]);
  return <Tag ref={ref} className={`rv ${state.in ? 'in' : ''} ${className}`} style={{ '--i': state.i }} {...p}>{children}</Tag>;
}
/** Copies the surrounding card as a PNG so it can be pasted straight into PowerPoint or Word. */
export function CopyImage() {
  const { setToast } = useApp(); const [state, setState] = useState('');
  const run = async (e) => {
    const card = e.currentTarget.closest('.card'); if (!card || state === 'busy') return;
    setState('busy'); card.classList.add('capturing');
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const { toBlob } = await import('html-to-image');
      const blob = await toBlob(card, { pixelRatio: 2.5, cacheBust: true, backgroundColor: getComputedStyle(card).backgroundColor, filter: (n) => !n.classList?.contains('nocopy') });
      let copied = false;
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); copied = true; } catch {}
      if (!copied) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'chart.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500); }
      setToast(copied ? 'Image copied. Paste it into PowerPoint or Word.' : 'Clipboard blocked here, so the image was downloaded.');
      setState('ok'); setTimeout(() => setState(''), 1800);
    } catch { setToast('Could not copy the image.'); setState(''); }
    card.classList.remove('capturing');
  };
  return <button className={`iconbtn copybtn nocopy ${state === 'ok' ? 'ok' : ''}`} title="Copy as image" aria-label="Copy as image" onClick={run}><Icon name={state === 'ok' ? 'check' : 'copy'} sm /></button>;
}
export function Card({ title, note, right, i = 0, className = '', copy = true, children }) {
  return (
    <Reveal as="section" i={i} className={`card ${className}`}>
      {title && <div className="hd"><h3>{title}</h3>{note && <span className="note">{note}</span>}<div className="r">{right}{copy && <CopyImage />}</div></div>}
      {children}
    </Reveal>
  );
}
export function CountUp({ value, format = (v) => Math.round(v).toLocaleString('en-US') }) {
  const [v, setV] = useState(0); const from = useRef(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(value); return; }
    let raf; const t0 = performance.now(), start = from.current;
    const step = (now) => { const p = Math.min(1, (now - t0) / 1100), x = start + (value - start) * (1 - (1 - p) ** 4); from.current = x; setV(x); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [value]);
  return format(v);
}
export function Delta({ cur, prev, pts, inv }) {
  let text, up;
  if (prev == null || Number.isNaN(prev)) return null;
  if (pts) { const d = (cur - prev) * 100; up = d >= 0; text = (up ? '+' : '') + d.toFixed(1) + ' pts'; }
  else { if (!prev) return cur ? <span className="delta">new</span> : null; const d = (cur - prev) / Math.abs(prev); up = d >= 0; text = (up ? '+' : '') + (Math.abs(d) >= 0.1 ? Math.round(d * 100) : (d * 100).toFixed(1)) + '%'; }
  return <span className={`delta ${(inv ? !up : up) ? 'up' : 'down'}`}><Icon name={up ? 'up' : 'down'} sm />{text}</span>;
}
export const Seg = ({ value, onChange, options, sm = true }) => <div className={`seg ${sm ? 'sm' : ''}`}>{options.map(([v, l]) => <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
export function SegTag({ type }) { const { model } = useApp(); return <span className={`tag t${Math.max(0, model.SEGS.indexOf(type)) % 4}`}>{type}</span>; }
export const StatusTag = ({ status }) => <span className={`tag ${status === 'Tentative' ? 'tent' : 'res'}`}>{status}</span>;
export const Mini = ({ values, w = 84, tips }) => <Html as="span" style={{ display: 'inline-block' }} html={miniBars(values, { w, tips })} />;
export function HBar({ rows, nw = 150, dark }) {
  const { openPanel } = useApp(); const mx = Math.max(1, ...rows.map((r) => r.v)), tot = rows.reduce((a, r) => a + r.v, 0) || 1;
  const tip = (r) => r.tip || `<div class="th">${r.n.replace(/[<>&]/g, '')}</div><div class="big2">${r.t}</div><div class="th">${((r.v / tot) * 100).toFixed(1)}% of the ${rows.length} shown${r.host ? ' · click to open' : ''}</div>`;
  return rows.map((r, i) => (
    <div className="hb" key={r.n} data-tip={tip(r)} style={{ gridTemplateColumns: `${nw}px 1fr 74px`, cursor: r.host ? 'pointer' : undefined, '--d': `${300 + i * 70}ms` }} onClick={r.host ? () => openPanel({ type: 'client', host: r.host }) : undefined}>
      <span className="n" title={r.n}>{r.n}</span><span className="tr"><i className={dark ? 'b' : ''} style={{ width: `${(r.v / mx) * 100}%` }} /></span><span className="vv">{r.t}</span>
    </div>
  ));
}
export function Pager({ total, page, per, onPage }) {
  const pages = Math.max(1, Math.ceil(total / per));
  return <div className="pager"><span>{total ? (page - 1) * per + 1 : 0}–{Math.min(total, page * per)} of {total.toLocaleString('en-US')}</span><div><button disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button><span style={{ alignSelf: 'center' }}>Page {page} / {pages}</span><button disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></div></div>;
}
export function PageHeader({ title, sub, grain, filters = true }) {
  const app = useApp();
  return (
    <>
      <Reveal as="h1">{title}</Reveal>
      <Reveal as="p" i={1} className="sub">{sub}</Reveal>
      {filters && (
        <Reveal i={2} className="toolbar">
          {grain && <Seg sm={false} value={app.grain} onChange={app.setGrain} options={app.model.sel === null && app.model.fyList.length > 1 ? [['year', 'All years combined']] : [['year', 'Year'], ['quarter', 'Quarter'], ['month', 'Month'], ['week', 'Week']]} />}
          {grain && app.grain === 'quarter' && <Seg sm={false} value={app.quarter ?? quartersAvailable(app.model)} onChange={app.setQuarter} options={Array.from({ length: quartersAvailable(app.model) }, (_, i) => [i + 1, `Q${i + 1}`])} />}
          <label className={`pill ${app.seg !== 'All' ? 'on' : ''}`}><Icon name="filter" sm /> Segment <select value={app.seg} onChange={(e) => app.setSeg(e.target.value)}>{['All', ...app.model.SEGS].map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className={`pill ${app.status !== 'All' ? 'on' : ''}`}>Status <select value={app.status} onChange={(e) => app.setStatus(e.target.value)}>{['All', 'Reserved', 'Tentative'].map((s) => <option key={s}>{s}</option>)}</select></label>
          <div className="tools-r"><ExportButton kind="bookings" className="pill dark">Export</ExportButton></div>
        </Reveal>
      )}
    </>
  );
}
export function ExportButton({ kind, className, children, rows }) {
  const app = useApp();
  return <button className={className} onClick={async () => { const { exportCsv } = await import('@/lib/stats'); exportCsv(app.model, rows || app.rows, kind); app.setToast('CSV exported'); }}><Icon name="download" sm /> {children}</button>;
}
