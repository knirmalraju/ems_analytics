'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildModel, fyOfDate } from '@/lib/stats';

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
  const [quarter, setQuarter] = useState(null); // null = latest quarter
  const [fyKey, setFyKey] = useState('latest'); // 'latest' | 'all' | 'FY2024-2025'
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

  const model = useMemo(() => buildModel(payload, fyKey), [payload, fyKey]);
  const keep = useCallback((b) => (seg === 'All' || b.type === seg) && (status === 'All' || b.status === status), [seg, status]);
  const rows = useMemo(() => model.B.filter(keep), [model, keep]); // the selected fiscal year(s)
  const allRows = useMemo(() => model.ALL.filter(keep), [model, keep]); // every loaded year, for comparisons
  const setTheme = useCallback((t) => { setThemeState(t); document.documentElement.dataset.theme = t; store.set('ems-theme', t); }, []);
  const setData = useCallback((p) => { store.set('ems-data', p ? JSON.stringify(p) : null); setSeg('All'); setFyKey('latest'); setPanels([]); if (p) setPayload(p); else loadBundled().then((b) => setPayload(b || EMPTY)); }, []);

  /** Adds newly analysed fiscal years to the data already loaded. A year that is loaded again is replaced, the others are kept. */
  const mergeData = useCallback((p) => {
    const yearsOf = (x) => x.years || (x.rows.length ? [{ fy: x.fy, period: x.period, hostFile: x.hostFile, fileTotals: x.fileTotals, hostTypes: x.hostTypes, warnings: x.warnings || [] }] : []);
    const add = yearsOf(p), addFys = new Set(add.map((y) => y.fy));
    const years = [...yearsOf(payload).filter((y) => !addFys.has(y.fy)), ...add].sort((a, b) => (a.fy < b.fy ? -1 : 1)), last = years.at(-1);
    const rows = [...payload.rows.filter((r) => !addFys.has(fyOfDate(r[0]))), ...p.rows];
    const next = { ...p, rows, years, fy: last.fy, period: last.period, hostFile: last.hostFile, fileTotals: last.fileTotals, hostTypes: last.hostTypes, warnings: last.warnings || [], source: 'upload' };
    store.set('ems-data', JSON.stringify(next)); setPayload(next); setSeg('All'); setFyKey('latest'); setPanels([]);
    return years.length;
  }, [payload]);

  /** Drops one fiscal year from the loaded data (kept in this browser, the source files are never touched). */
  const removeYear = useCallback((fy) => {
    const yrs = (payload.years || [{ fy: payload.fy, period: payload.period, hostFile: payload.hostFile, fileTotals: payload.fileTotals, hostTypes: payload.hostTypes }]).filter((y) => y.fy !== fy);
    const rows = payload.rows.filter((r) => fyOfDate(r[0]) !== fy), last = yrs.at(-1) || {};
    const next = rows.length ? { ...payload, rows, years: yrs, fy: last.fy, period: last.period, hostFile: last.hostFile, fileTotals: last.fileTotals, hostTypes: last.hostTypes, source: 'upload' } : { ...EMPTY };
    setPayload(next); store.set('ems-data', JSON.stringify(next)); setFyKey('latest'); setPanels([]); setToast(`${fy} removed`);
  }, [payload]);

  const value = {
    model, rows, allRows, removeYear, mergeData, fyKey, setFyKey, empty: !payload.rows.length, seg, setSeg, status, setStatus, grain: model.sel === null && model.fyList.length > 1 ? 'year' : grain, setGrain, quarter, setQuarter, theme, setTheme, setData, query, setQuery, toast, setToast,
    panels, openPanel: (p) => setPanels((s) => [...s, p]), backPanel: () => setPanels((s) => s.slice(0, -1)), closePanel: () => setPanels([]),
  };
  return <Ctx.Provider value={value}>{ready && children}</Ctx.Provider>;
}
