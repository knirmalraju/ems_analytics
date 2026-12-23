'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { Icon, Seg } from './ui';
import { fyShort } from '@/lib/stats';
import Panels from './Panels';
import Chat from './Chat';

const NAV = [['/', 'overview', 'Overview'], ['/analytics', 'analytics', 'Analytics'], ['/clients', 'clients', 'Clients'], ['/rooms', 'rooms', 'Rooms'], ['/discounts', 'discounts', 'Discounts'], ['/bookings', 'bookings', 'Bookings'], ['/reports', 'reports', 'Reports']];

export default function Shell({ children }) {
  const app = useApp(), path = usePathname(), router = useRouter(), search = useRef(null), main = useRef(null);
  const { B, D } = app.model, matched = B.length ? B.filter((b) => b.matched).length / B.length : 0;
  const title = NAV.find((n) => n[0] === path)?.[2] || 'Settings';
  useEffect(() => { main.current.scrollTo(0, 0); app.closePanel(); }, [path]); // eslint-disable-line
  useGlobalEffects(search, app.closePanel);
  return (
    <>
      <div id="nprog" key={path} className="run" />
      <div className="app">
        <aside className="side">
          <div className="brand"><div className="logo">EMS</div><div><b>SkySong EMS</b><small>Analytics workspace</small></div></div>
          <div className="navgrp">Workspace</div>
          <nav>{NAV.map(([href, ic, label]) => <Link key={href} href={href} className={`nav ${path === href ? 'on' : ''}`}><Icon name={ic} /><span>{label}</span>{ic === 'bookings' && <span className="badge">{B.length.toLocaleString('en-US')}</span>}</Link>)}</nav>
          <div className="spacer" />
          <div className="healthcard"><div className="row"><span>{D.fy}</span><span>{B.length.toLocaleString('en-US')} rows</span></div><div className="bar"><i style={{ width: `${matched * 100}%` }} /></div><small>{(matched * 100).toFixed(1)}% hosts matched · {D.source === 'upload' ? 'uploaded' : 'bundled'} data</small></div>
          <Link href="/settings" className={`nav ${path === '/settings' ? 'on' : ''}`}><Icon name="settings" /><span>Settings</span></Link>
        </aside>
        <main className="main" ref={main}>
          <header className="topbar">
            <div className="crumb"><span>Workspace</span><b>{title}</b></div>
            {app.model.fyList.length > 1 && <div style={{ marginLeft: 'auto' }}><YearPicker /></div>}
            <label className="search" style={app.model.fyList.length > 1 ? { marginLeft: 0 } : undefined}><Icon name="search" sm /><input ref={search} placeholder="Search bookings, clients, rooms…" onKeyDown={(e) => { if (e.key === 'Enter') { app.setQuery(e.target.value); e.target.value = ''; e.target.blur(); router.push('/bookings'); } }} /><kbd>⌘K</kbd></label>
            <button className="iconbtn" title="Toggle theme" onClick={() => app.setTheme(app.theme === 'dark' ? 'light' : 'dark')}><Icon name={app.theme === 'dark' ? 'sun' : 'moon'} /></button>
            <Link className="iconbtn" id="bell" href="/reports" title="Data-quality report"><Icon name="bell" sm /><span className="dot" /></Link>
          </header>
          <div className="content view" key={path}>{app.empty && path !== '/settings' ? <Welcome /> : children}</div>
        </main>
      </div>
      <Panels />
      {!app.empty && <Chat />}
      <div className={`toast ${app.toast ? 'on' : ''}`}>{app.toast}</div>
    </>
  );
}

/** Buttons for up to 3 fiscal years, a dropdown beyond that. */
function YearPicker() {
  const { model, setFyKey } = useApp(), value = model.sel || 'all', opts = [...model.fyList.map((f) => [f, fyShort(f)]), ['all', 'All years']];
  if (model.fyList.length <= 3) return <Seg value={value} onChange={setFyKey} options={opts} />;
  return <label className="pill on" style={{ cursor: 'pointer' }}><Icon name="bookings" sm /> Year <select value={value} onChange={(e) => setFyKey(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}

function Welcome() {
  return (
    <div className="card" style={{ marginTop: 40, maxWidth: 560, textAlign: 'center', padding: 40, marginInline: 'auto' }}>
      <h1 style={{ fontSize: 26 }}>Welcome to SkySong EMS</h1>
      <p className="sub" style={{ margin: '10px 0 22px' }}>No data is loaded yet. Upload the three Excel exports (Net by Booking, Gross by Booking, Gross by Host). They are read in your browser and never leave this computer.</p>
      <Link href="/settings" className="pill dark">Load Excel files</Link>
    </div>
  );
}

/** Tooltip for [data-tip] elements, click ripples and keyboard shortcuts. */
function useGlobalEffects(search, closePanel) {
  useEffect(() => {
    const el = document.createElement('div'); el.className = 'tip'; document.body.appendChild(el);
    const move = (e) => {
      const t = e.target.closest?.('[data-tip]'); if (!t) return el.classList.remove('show');
      if (el.dataset.src !== t.dataset.tip) { el.innerHTML = t.dataset.tip; el.dataset.src = t.dataset.tip; }
      el.classList.toggle('dk', !!t.closest('[data-dk]')); el.classList.add('show');
      const w = el.offsetWidth, h = el.offsetHeight; let x = e.clientX + 16, y = e.clientY + 16;
      if (x + w > innerWidth - 8) x = e.clientX - w - 16; if (y + h > innerHeight - 8) y = e.clientY - h - 16;
      el.style.left = x + 'px'; el.style.top = y + 'px';
    };
    const down = (e) => {
      el.classList.remove('show');
      const t = e.target.closest('.nav,.pill,.btn,.seg button,.iconbtn,.pills button,.pager button'); if (!t || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const r = t.getBoundingClientRect(), d = Math.max(r.width, r.height), s = document.createElement('span'); s.className = 'rip';
      s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`; t.appendChild(s); setTimeout(() => s.remove(), 700);
    };
    const key = (e) => { if (e.key === 'Escape') closePanel(); if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.current.focus(); } };
    document.addEventListener('mousemove', move); document.addEventListener('pointerdown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousemove', move); document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); el.remove(); };
  }, []); // eslint-disable-line
}
