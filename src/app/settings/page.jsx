'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { parseFiles } from '@/lib/xlsx';
import { num } from '@/lib/charts';
import { Card, Icon, PageHeader, Seg } from '@/components/ui';
import { DEFAULT_MODEL, aiReady, clearAI, friendly, loadAI, saveAI, testKey } from '@/lib/ai';

/** Optional Gemini key for Ask EMS. Without it, or if it fails, the built-in rules answer. */
function AiCard() {
  const blank = { key: '', model: DEFAULT_MODEL, names: false, remember: false };
  const [cfg, setCfg] = useState(blank), [show, setShow] = useState(false), [st, setSt] = useState({ k: '', t: '' }), [busy, setBusy] = useState(false);
  useEffect(() => { const c = loadAI(); if (c) setCfg({ ...blank, ...c }); setSt({ k: '', t: aiReady(c) ? 'A key is saved in this browser. Test it to check it still works.' : 'No key: the built-in rules answer your questions and build the decks.' }); }, []); // eslint-disable-line
  const upd = (o) => setCfg((c) => ({ ...c, ...o }));
  const save = async () => {
    const c = { ...cfg, key: cfg.key.trim(), model: cfg.model.trim() || DEFAULT_MODEL };
    if (!aiReady(c)) return setSt({ k: 'bad', t: 'Paste your API key first.' });
    saveAI(c); setBusy(true); setSt({ k: '', t: 'Testing the key…' });
    try { const m = await testKey(c); if (m !== c.model) { saveAI({ ...c, model: m }); upd({ model: m }); } setSt({ k: 'ok', t: `The key works (model ${m}). Ask EMS will use it.` }); }
    catch (e) { setSt({ k: 'bad', t: `The key did not work because ${friendly(e)}. Ask EMS will use the built-in rules instead.` }); }
    setBusy(false);
  };
  const remove = () => { clearAI(); setCfg(blank); setSt({ k: '', t: 'Key removed. The built-in rules are used.' }); };
  return (
    <Card i={5} title="AI assistant (optional)" note="Gemini" copy={false}>
      <p className="note" style={{ marginBottom: 12, maxWidth: 780 }}>With a key, Ask EMS understands free-form questions and writes the slide text. Without a key, or if the key stops working, the built-in rules answer instead. The AI never sees your bookings and never does the maths: figures are always calculated in your browser.</p>
      <div className="aiform" style={{ maxWidth: 560 }}>
        <label className="f">API key
          <span style={{ display: 'flex', gap: 8 }}><input type={show ? 'text' : 'password'} value={cfg.key} autoComplete="off" spellCheck={false} placeholder={aiReady(cfg) ? '••••••••••••' : 'Paste a Gemini API key'} onChange={(e) => upd({ key: e.target.value })} /><button type="button" className="pill" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span>
        </label>
        <label className="f">Model<input type="text" value={cfg.model} spellCheck={false} onChange={(e) => upd({ model: e.target.value })} /></label>
        <label className="chk"><input type="checkbox" checked={cfg.remember} onChange={(e) => upd({ remember: e.target.checked })} /><span>Remember the key on this computer. Otherwise it is forgotten when you close the tab. Do this only on a computer you alone use.</span></label>
        <label className="chk"><input type="checkbox" checked={cfg.names} onChange={(e) => upd({ names: e.target.checked })} /><span>Send real client names. Off by default: names are replaced with “Client A, B…” before anything leaves your browser.</span></label>
        <p className="note">What is sent to Google: your question, and the figures shown on the slides being worded. Keys on Google’s free tier may let Google use prompts to improve its products; use a paid key if that matters.</p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn" disabled={busy} onClick={save}>{busy ? 'Testing…' : 'Save and test key'}</button>
          <button className="btn ghost" onClick={remove}>Remove key</button>
          <span className={`st ${st.k}`}>{st.t}</span>
        </div>
      </div>
    </Card>
  );
}

export default function Settings() {
  const app = useApp(), router = useRouter(), { D, B } = app.model;
  const [files, setFiles] = useState([]), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const add = (list) => { const next = [...files]; for (const f of list) if (/\.xlsx?$/i.test(f.name) && !next.some((x) => x.name === f.name)) next.push(f); setFiles(next); setMsg(''); };
  const run = async () => {
    setBusy(true); setMsg('Parsing…');
    try {
      const p = await parseFiles(await Promise.all(files.map(async (f) => ({ name: f.name, buffer: await f.arrayBuffer() }))));
      const n = app.mergeData(p); app.setToast(`Added ${(p.years || [{ fy: p.fy }]).map((y) => y.fy).join(', ')} (${num(p.rows.length)} bookings) · ${n} fiscal year${n === 1 ? '' : 's'} loaded`); router.push('/');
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
    <div className="sec"><h2>Ask EMS</h2><span>Chat and PowerPoint assistant</span></div>
    <AiCard />
  </>;
}
