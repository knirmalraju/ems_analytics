'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { Html, Icon } from './ui';
import { ask, examples, runStructured, applyTexts, aiContext } from '@/lib/chat';
import { aiReady, loadAI, interpret, polish, makeMasker, friendly } from '@/lib/ai';
import { bars, donut, groupBars, line, moneyK, num, pct, esc } from '@/lib/charts';
import { SEGCOL, tipRow } from '@/lib/stats';

const fmtOf = (f) => (f === 'money' ? moneyK : f === 'hours' ? (v) => num(v) + 'h' : f === 'pct' ? (v) => pct(v, 0) : (v) => num(v));
const rich = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

/** A small picture of the chart (the real PowerPoint chart is built in lib/deck.js). */
function chartHtml(ch) {
  if (!ch || ch.horizontal) return '';
  const f = fmtOf(ch.fmt), [a, b] = ch.series, cols = ch.series.length > 1 ? ['var(--acc3)', 'var(--acc)'] : ['var(--acc)'];
  const tip = (i) => `<div class="th">${esc(String(ch.labels[i]))}</div>` + ch.series.map((x, k) => tipRow(cols[k % cols.length], x.name, f(x.values[i]))).join('');
  if (ch.type === 'doughnut') return donut({ items: ch.labels.map((l, i) => ({ label: l, val: a.values[i], color: SEGCOL[i % SEGCOL.length] })), size: 190, fmt: f });
  if (ch.type === 'line') return line({ labels: ch.labels, series: ch.series.map((s, k) => ({ name: s.name, vals: s.values, color: ['#e5421b', '#2d9cdb', '#7cb518'][k % 3], area: ch.series.length === 1 })), w: 420, h: 210, fmtY: f, tip });
  if (b) return groupBars({ labels: ch.labels, a: a.values, b: b.values, w: 420, h: 220, fmtY: f, legend: [a.name, b.name], tip });
  return bars({ labels: ch.labels, vals: a.values, w: 420, h: 190, fmtY: f, fmtV: f, tip });
}

function Delta({ d }) {
  if (!d) return null;
  const cls = d.dir === 'flat' ? 'flat' : (d.dir === 'up') === d.good ? 'pos' : 'neg';
  return <i className={`ct-d ${cls}`}>{d.dir === 'flat' ? '→' : d.dir === 'up' ? '▲' : '▼'} {d.text}</i>;
}

function SlideCard({ sl, inDeck, onAdd }) {
  const chart = useMemo(() => chartHtml(sl.chart), [sl]);
  return (
    <div className="ct-slide">
      <div className="ct-st"><b>{sl.title}</b></div>
      {sl.kpis && <div className="ct-kpis">{sl.kpis.map((k) => <div key={k.label} className="ct-k"><small>{k.label}</small><b>{k.value}</b><Delta d={k.delta} /></div>)}</div>}
      {chart && <Html html={chart} className="ct-chart" />}
      {sl.table && (
        <div className="ct-tw"><table className="ct-tab"><thead><tr>{sl.table.head.map((h, i) => <th key={i} style={{ textAlign: sl.table.align?.[i] || 'left' }}>{h}</th>)}</tr></thead>
          <tbody>{sl.table.rows.map((r, ri) => <tr key={ri}>{r.map((v, i) => <td key={i} style={{ textAlign: sl.table.align?.[i] || 'left' }}>{v}</td>)}</tr>)}</tbody></table></div>
      )}
      <div className="ct-sa">
        <button className={`pill ${inDeck ? 'on' : ''}`} onClick={onAdd} disabled={inDeck}><Icon name={inDeck ? 'check' : 'slides'} sm /> {inDeck ? 'In your deck' : 'Add to deck'}</button>
        {sl.href && <Link className="ct-link" href={sl.href}>{sl.hrefLabel || 'Open page'} →</Link>}
      </div>
    </div>
  );
}

export default function Chat() {
  const app = useApp(), { model, setToast } = app;
  const [open, setOpen] = useState(false), [msgs, setMsgs] = useState([]), [text, setText] = useState(''), [deck, setDeck] = useState([]), [deckName, setDeckName] = useState('SkySong EMS analytics'), [trayOpen, setTrayOpen] = useState(false), [busy, setBusy] = useState(false), [thinking, setThinking] = useState(false), [ai, setAi] = useState({ on: false, err: '' });
  const last = useRef(null), body = useRef(null), input = useRef(null), lastReply = useRef(null);
  const ex = useMemo(() => examples(model), [model]);

  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 60); }, [open]);
  useEffect(() => { body.current?.scrollTo({ top: body.current.scrollHeight, behavior: 'smooth' }); }, [msgs, open]);

  const addSlides = (list) => { setDeck((d) => [...d, ...list.filter((s) => !d.some((x) => x.id === s.id))]); setToast('Added to your deck'); };
  const download = async () => {
    if (!deck.length) { setMsgs((m) => [...m, { role: 'bot', id: Date.now(), text: 'Your deck is empty. Ask for a deck (“Create a PPT for FY26 Q4”) or click **Add to deck** on an answer first.' }]); return; }
    if (busy) return; setBusy(true);
    try { const { downloadDeck } = await import('@/lib/deck'), { addChartImages } = await import('@/lib/deckimg'); await downloadDeck(await addChartImages(deck), deckName); setToast('PowerPoint downloaded'); }
    catch (e) { console.error(e); setToast('Could not build the PowerPoint'); }
    setBusy(false);
  };

  /** With an AI key: the AI picks the query and words the result; everything else is calculated here. Any failure falls back to `pre`. */
  const withAi = async (v, pre, cfg) => {
    const masker = makeMasker(model.ALL.map((b) => b.host), !cfg.names);
    const q = await interpret(v, aiContext(model), cfg, masker);
    const r = runStructured(q, model) || pre;
    if (r.slides?.length || r.deck) {
      try { const out = await polish(r.deck ? r.deck.slides : r.slides, cfg, masker, !!r.deck); applyTexts(r, out.texts, out.summary); }
      catch (e) { r.note = `${r.note ? r.note + ' ' : ''}AI wording was not used because ${friendly(e)}; the standard wording is shown.`; }
    }
    r.ai = true; return r;
  };

  const send = async (q) => {
    const v = (q ?? text).trim(); if (!v || thinking) return; setText('');
    const user = { role: 'user', id: Date.now(), text: v };
    let pre; try { pre = ask(v, model, last.current); } catch (e) { console.error(e); pre = { text: 'Sorry, I could not work that out. Try rephrasing the question.' }; }
    const cfg = loadAI();
    let r = pre;
    if (pre && !pre.local && aiReady(cfg)) {
      setMsgs((m) => [...m, user]); setThinking(true);
      try { r = await withAi(v, pre, cfg); setAi({ on: true, err: '' }); }
      catch (e) { r = pre; r.note = `${r.note ? r.note + ' ' : ''}AI was not used because ${friendly(e)}. I answered with the built-in rules instead.`; setAi({ on: true, err: friendly(e) }); }
      setThinking(false);
      finish(null, r);
    } else finish(user, r);
  };
  const finish = (user, r) => {
    if (r?.action === 'clearChat') { setMsgs([]); last.current = null; lastReply.current = null; return; }
    if (r?.action === 'clearDeck') setDeck([]);
    if (r?.action === 'addLast' && lastReply.current?.slides) addSlides(lastReply.current.slides);
    if (r?.deck) { setDeck(r.deck.slides); setDeckName(r.deck.name); }
    if (r?.state) last.current = r.state;
    if (r?.slides) lastReply.current = r;
    setMsgs((m) => [...m, ...(user ? [user] : []), ...(r ? [{ role: 'bot', id: Date.now() + 1, ...r }] : [])]);
    if (r?.action === 'download') download();
  };
  const press = (b) => (b.action === 'download' ? download() : send(b.send));
  const move = (i, d) => setDeck((x) => { const y = [...x], j = i + d; if (j < 0 || j >= y.length) return y; [y[i], y[j]] = [y[j], y[i]]; return y; });

  if (!open) return <button className="ct-fab" onClick={() => setOpen(true)} title="Ask questions and build a PowerPoint"><Icon name="chat" /> Ask EMS{deck.length > 0 && <span className="ct-badge">{deck.length}</span>}</button>;
  return (
    <section className="ct" aria-label="Ask EMS">
      <header className="ct-h">
        <div><b>Ask EMS</b><small>{ai.err ? `AI unavailable (${ai.err}) · using built-in rules` : aiReady(loadAI()) ? 'AI-assisted · figures are calculated in your browser' : 'Built-in mode · runs in your browser'}</small></div>
        <div className="ct-hr">
          {msgs.length > 0 && <button className="iconbtn" title="Clear chat" onClick={() => { setMsgs([]); last.current = null; }}><Icon name="trash" sm /></button>}
          <button className="iconbtn" title="Close" onClick={() => setOpen(false)}><Icon name="x" sm /></button>
        </div>
      </header>
      <div className="ct-body" ref={body}>
        {!msgs.length && (
          <div className="ct-empty">
            <h3>What would you like to know?</h3>
            <p>Ask about revenue, clients, rooms, days or discounts. Ask for a PowerPoint and I will build one from your data.</p>
            <div className="ct-chips">{ex.map((e) => <button key={e} className="ct-chip" onClick={() => send(e)}>{e}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={`ct-m ${m.role}`}>
            {m.text && <div className="ct-bub"><Html html={rich(m.text)} /></div>}
            {m.slides?.map((s) => <SlideCard key={s.id} sl={s} inDeck={deck.some((d) => d.id === s.id)} onAdd={() => addSlides([s])} />)}
            {m.ai && <div className="ct-ai">✦ AI-assisted · figures are calculated from your data</div>}
            {m.note && <div className="ct-note">{m.note}</div>}
            {m.buttons?.length > 0 && <div className="ct-chips">{m.buttons.map((b, i) => <button key={i} className={`ct-chip ${b.action ? 'dark' : ''}`} onClick={() => press(b)}>{b.label}</button>)}</div>}
          </div>
        ))}
        {thinking && <div className="ct-m"><div className="ct-bub ct-dots"><i /><i /><i /></div></div>}
      </div>
      <div className={`ct-tray ${trayOpen ? 'on' : ''}`}>
        <div className="ct-th" onClick={() => setTrayOpen((o) => !o)}>
          <Icon name="slides" sm /><b>Deck</b><span>{deck.length} slide{deck.length === 1 ? '' : 's'}</span>
          <span className="sp" />
          {deck.length > 0 && <button className="ct-x" onClick={(e) => { e.stopPropagation(); setDeck([]); }}>Clear</button>}
          <button className="pill dark" disabled={!deck.length || busy} onClick={(e) => { e.stopPropagation(); download(); }}><Icon name="download" sm /> {busy ? 'Building…' : 'Download PPT'}</button>
          <span className={`ct-ch ${trayOpen ? 'up' : ''}`}><Icon name="chev" sm /></span>
        </div>
        {trayOpen && (
          <div className="ct-tl">
            <label className="ct-nm">File name <input value={deckName} onChange={(e) => setDeckName(e.target.value)} /></label>
            {!deck.length && <p className="ct-none">No slides yet. Click “Add to deck” on an answer, or ask me to create a PPT.</p>}
            {deck.map((s, i) => (
              <div key={s.id} className="ct-ti">
                <span className="n">{i + 1}</span>
                <input value={s.title} onChange={(e) => setDeck((d) => d.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} aria-label={`Slide ${i + 1} title`} />
                <button title="Move up" disabled={!i} onClick={() => move(i, -1)}>↑</button>
                <button title="Move down" disabled={i === deck.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button title="Remove" onClick={() => setDeck((d) => d.filter((x) => x.id !== s.id))}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
      <form className="ct-in" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question, or “create a PPT for FY26 Q4”" aria-label="Your question" />
        <button type="submit" className="ct-go" disabled={!text.trim() || thinking} aria-label="Send"><Icon name="send" sm /></button>
      </form>
    </section>
  );
}
