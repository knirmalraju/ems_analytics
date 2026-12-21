'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildModel } from '@/lib/stats';

const EMPTY = { cols: [], rows: [], period: '—', fy: 'No data', hostFile: {}, fileTotals: {}, hostTypes: {}, source: 'none' };
/** Optional local data file. Swap this one function for an API/database call later. */
async function loadBundled() { try { const r = await fetch('/ems.json', { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } }
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };

export function AppProvider({ children }) {
  const [payload, setPayload] = useState(EMPTY);
  const [seg, setSeg] = useState('All');
  const [status, setStatus] = useState('All');
  const [grain, setGrain] = useState('quarter');
  const [theme, setThemeState] = useState('light');
  const [panels, setPanels] = useState([]);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');
  const [ready, setReady] = useState(false); // charts and saved settings are browser-only

  useEffect(() => {
    const t = store.get('ems-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    setThemeState(t); document.documentElement.dataset.theme = t;
    (async () => {
      let s = null; try { s = JSON.parse(store.get('ems-data')); } catch {}
      if (!s?.rows) s = await loadBundled();
      if (s?.rows) setPayload(s);
      setReady(true);
    })();
  }, []);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(''), 2600); return () => clearTimeout(h); }, [toast]);

  const model = useMemo(() => buildModel(payload), [payload]);
  const rows = useMemo(() => model.B.filter((b) => (seg === 'All' || b.type === seg) && (status === 'All' || b.status === status)), [model, seg, status]);
  const setTheme = useCallback((t) => { setThemeState(t); document.documentElement.dataset.theme = t; store.set('ems-theme', t); }, []);
  const setData = useCallback((p) => { store.set('ems-data', p ? JSON.stringify(p) : null); setSeg('All'); setPanels([]); if (p) setPayload(p); else loadBundled().then((b) => setPayload(b || EMPTY)); }, []);

  const value = {
    model, rows, empty: !payload.rows.length, seg, setSeg, status, setStatus, grain, setGrain, theme, setTheme, setData, query, setQuery, toast, setToast,
    panels, openPanel: (p) => setPanels((s) => [...s, p]), backPanel: () => setPanels((s) => s.slice(0, -1)), closePanel: () => setPanels([]),
  };
  return <Ctx.Provider value={value}>{ready && children}</Ctx.Provider>;
}
