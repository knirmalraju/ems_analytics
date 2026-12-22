'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { parseFiles } from '@/lib/xlsx';
import { num } from '@/lib/charts';
import { Card, Icon, PageHeader, Seg } from '@/components/ui';

export default function Settings() {
  const app = useApp(), router = useRouter(), { D, B } = app.model;
  const [files, setFiles] = useState([]), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const add = (list) => { const next = [...files]; for (const f of list) if (/\.xlsx?$/i.test(f.name) && !next.some((x) => x.name === f.name)) next.push(f); setFiles(next); setMsg(''); };
  const run = async () => {
    setBusy(true); setMsg('Parsing…');
    try {
      const p = await parseFiles(await Promise.all(files.map(async (f) => ({ name: f.name, buffer: await f.arrayBuffer() }))));
      app.setData(p); app.setToast(`Loaded ${num(p.rows.length)} bookings · ${p.fy}`); router.push('/');
    } catch (e) { setMsg('⚠ ' + e.message); setBusy(false); }
  };
  const [ask, setAsk] = useState('');
  const row = (k, v) => <div className="metric" key={k}><span>{k}</span><b>{v}</b><span /></div>;
  return <>
    <PageHeader filters={false} title="Settings" sub="Appearance and data sources" />
    <div className="grid g2">
      <Card i={2} title="Appearance" copy={false}><div className="metric"><span>Theme</span><Seg value={app.theme} onChange={app.setTheme} options={[['light', 'Light'], ['dark', 'Dark']]} /><span /></div>{row('Shortcuts', '⌘K search · Esc close')}</Card>
      <Card i={3} title="Data source" copy={false}>{row('Showing', D.fy)}{app.model.fyList.map((f) => <div className="metric" key={f} style={{ gridTemplateColumns: '1fr auto auto' }}><span>{f}</span><b>{num(app.model.ALL.filter((b) => b.fy === f).length)} bookings</b>{ask === f ? <span style={{ display: 'flex', gap: 6 }}><button className="pill dark" onClick={() => { app.removeYear(f); setAsk(''); }}>Yes, remove</button><button className="pill" onClick={() => setAsk('')}>Keep</button></span> : <button className="pill" title={`Remove ${f} from the loaded data`} onClick={() => setAsk(f)}><Icon name="x" sm /> Remove</button>}</div>)}{row('Period', D.period)}{row('Bookings', num(B.length))}{row('Source', { upload: 'Uploaded in browser', none: 'None yet' }[D.source] || 'Local file')}{D.source === 'upload' && <button className="btn ghost" onClick={() => app.setData(null)}>Reset to bundled data</button>}</Card>
    </div>
    <div className="sec"><h2>Load new Excel exports</h2><span>Net Sales by Booking · Gross Sales by Booking · Gross Sales by Host</span></div>
    <Card i={4}>
      <label className={`drop ${over ? 'over' : ''}`} style={{ display: 'block' }} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <Icon name="upload" /><div style={{ fontWeight: 600 }}>Drop the Excel files here, or click to browse</div><div className="note">3 files per fiscal year (Gross by Booking, Net by Booking, Gross by Host), .xlsx or .xls. Add several years at once. Read in your browser, nothing is sent anywhere.</div>
        <input type="file" accept=".xlsx,.xls,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple hidden onChange={(e) => add(e.target.files)} />
      </label>
      <div className="files">{files.map((f) => <div key={f.name}><span>{f.name}</span><button className="note" onClick={() => setFiles(files.filter((x) => x !== f))}>Remove</button></div>)}</div>
      <div style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center' }}><button className="btn" disabled={files.length < 3 || files.length % 3 !== 0 || busy} onClick={run}>Analyse files</button><span className="note">{msg || (files.length % 3 ? `${files.length} files. Each fiscal year needs 3.` : `${files.length} files · ${files.length / 3} fiscal year${files.length === 3 ? '' : 's'}`)}</span></div>
    </Card>
  </>;
}
