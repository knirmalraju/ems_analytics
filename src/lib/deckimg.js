/**
 * Renders each chart of a deck as a picture in the same style as the dashboard (colours, labels, rounded bars),
 * so the PowerPoint shows the charts the way the website does. Runs in the browser only; if anything fails the deck
 * keeps its editable PowerPoint chart for that slide.
 */
import { bars, donut, groupBars, line, moneyK, num, pct, esc } from './charts';
import { SEGCOL, tipRow } from './stats';

const LIGHT = '--card:#fff;--line:#ececea;--line2:#e2e2df;--ink:#121212;--ink2:#3d3d3b;--mute:#8b8b87;--mute2:#b4b4af;--acc:#e5421b;--acc2:#ec7a56;--acc3:#f5ae96;--acc4:#fbd9cd;--accsoft:#fdece6;--font:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;';
const fmtOf = (f) => (f === 'money' ? moneyK : f === 'hours' ? (v) => num(v) + 'h' : f === 'pct' ? (v) => pct(v, 0) : (v) => num(v));

function hbars(ch, f) {
  const vals = ch.series[0].values, max = Math.max(1, ...vals);
  return `<div style="display:grid;gap:11px;font-size:15px">${ch.labels.map((l, i) => `<div style="display:grid;grid-template-columns:230px 1fr 90px;align-items:center;gap:12px"><span style="color:var(--ink2);text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(String(l))}</span><span style="height:22px;background:var(--accsoft);border-radius:7px;overflow:hidden"><i style="display:block;height:100%;width:${Math.max(2, (vals[i] / max) * 100)}%;border-radius:7px;background:linear-gradient(90deg,var(--acc3),var(--acc))"></i></span><b style="color:var(--ink)">${f(vals[i])}</b></div>`).join('')}</div>`;
}

function html(ch) {
  const f = fmtOf(ch.fmt), [a, b] = ch.series, cols = ch.series.length > 1 ? ['var(--acc3)', 'var(--acc)'] : ['var(--acc)'];
  const tip = (i) => `<div class="th">${esc(String(ch.labels[i]))}</div>` + ch.series.map((x, k) => tipRow(cols[k % cols.length], x.name, f(x.values[i]))).join('');
  if (ch.horizontal) return hbars(ch, f);
  if (ch.type === 'doughnut') return donut({ items: ch.labels.map((l, i) => ({ label: l, val: a.values[i], color: SEGCOL[i % SEGCOL.length] })), size: 330, fmt: f });
  if (ch.type === 'line') return line({ labels: ch.labels, series: ch.series.map((s, k) => ({ name: s.name, vals: s.values, color: ['#e5421b', '#2d9cdb', '#7cb518'][k % 3], area: ch.series.length === 1 })), w: 760, h: 380, fmtY: f, tip });
  if (b) return groupBars({ labels: ch.labels, a: a.values, b: b.values, w: 760, h: 380, fmtY: f, legend: [a.name, b.name], tip });
  return bars({ labels: ch.labels, vals: a.values, w: 760, h: 360, fmtY: f, fmtV: f, tip });
}

/** Adds `chart.image = {data, w, h}` to every slide chart. Never throws. */
export async function addChartImages(slides) {
  let toPng; try { ({ toPng } = await import('html-to-image')); } catch { return slides; }
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    return await Promise.all(slides.map(async (sl) => {
      if (!sl.chart) return sl;
      try {
        const box = document.createElement('div');
        box.style.cssText = `${LIGHT}width:${sl.chart.type === 'doughnut' ? 520 : 780}px;padding:34px 14px 14px;background:#fff;font-family:var(--font);color:var(--ink)`;
        box.innerHTML = '<style>*,*::before,*::after{animation:none!important;transition:none!important;animation-delay:0s!important}</style>' + html(sl.chart); host.appendChild(box);
        const w = box.offsetWidth, h = box.offsetHeight;
        const data = await toPng(box, { pixelRatio: 2.5, backgroundColor: '#ffffff', cacheBust: true });
        host.removeChild(box);
        return { ...sl, chart: { ...sl.chart, image: { data, w, h } } };
      } catch (e) { console.warn('chart image failed', e); return sl; }
    }));
  } finally { host.remove(); }
}
