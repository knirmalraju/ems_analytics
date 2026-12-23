/**
 * Turns slide descriptions (see chat.js) into a real .pptx file with PptxGenJS.
 * Runs in the browser: the file is built on the person's computer and nothing is uploaded.
 * Charts are native PowerPoint charts and tables are native tables, so they can be restyled in PowerPoint.
 */
const ACC = 'E5421B', INK = '141414', INK2 = '3D3D3B', MUTE = '8B8B87', LINE = 'E2E2DF', SOFT = 'F7F7F5', POS = '1F9D62', NEG = 'D63B3B', FONT = 'Arial';
const PALETTE = ['E5421B', '2D9CDB', '7CB518', '8E6BBF', 'F28E2B', '14B8A6', 'C2335A', '9AA0A6'];
const W = 13.333;

const sizeFor = (s) => (s.length > 60 ? 19 : s.length > 48 ? 22 : s.length > 38 ? 24 : 26);
const code = (fmt, max) => (fmt === 'money' ? (max >= 20000 ? '$#,##0,"k"' : '$#,##0') : fmt === 'pct' ? '0.0%' : fmt === 'hours' ? '#,##0"h"' : '#,##0');

function footer(pptx, s, meta) {
  s.addShape(pptx.shapes.LINE, { x: 0.6, y: 6.95, w: W - 1.2, h: 0, line: { color: LINE, width: 0.75 } });
  s.addText(meta.foot || '', { x: 0.6, y: 7.0, w: 10.6, h: 0.3, fontFace: FONT, fontSize: 9, color: MUTE, margin: 0, valign: 'middle' });
  s.addText('SkySong EMS analytics', { x: W - 3.1, y: 7.0, w: 2.5, h: 0.3, fontFace: FONT, fontSize: 9, color: MUTE, align: 'right', margin: 0, valign: 'middle' });
}

function addTitle(pptx, sp) {
  const s = pptx.addSlide(); s.background = { color: 'FFFFFF' };
  s.addShape(pptx.shapes.RECTANGLE, { x: 0, y: 0, w: 0.42, h: 7.5, fill: { color: ACC }, line: { color: ACC, width: 0 } });
  s.addText(sp.title, { x: 1.1, y: 2.2, w: 11, h: 1.1, fontFace: FONT, fontSize: 44, bold: true, color: INK, margin: 0, valign: 'bottom' });
  s.addText(sp.subtitle || '', { x: 1.1, y: 3.4, w: 11, h: 0.7, fontFace: FONT, fontSize: 28, color: ACC, margin: 0, valign: 'top' });
  s.addText(sp.note || '', { x: 1.1, y: 4.25, w: 11, h: 0.5, fontFace: FONT, fontSize: 15, color: INK2, margin: 0, valign: 'top' });
  s.addText(`Prepared ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} from the booking exports (Gross and Net sales by booking, Gross sales by host).`, { x: 1.1, y: 6.6, w: 11, h: 0.4, fontFace: FONT, fontSize: 11, color: MUTE, margin: 0 });
  s.addNotes([sp.title, sp.subtitle, sp.note].filter(Boolean).join('\n'));
}

function addKpis(pptx, s, sp, y, h) {
  const gap = 0.2, cw = (W - 1.2 - gap * 2) / 3;
  sp.kpis.forEach((k, i) => {
    const x = 0.6 + (i % 3) * (cw + gap), yy = y + Math.floor(i / 3) * (h + gap);
    s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y: yy, w: cw, h, rectRadius: 0.1, fill: { color: SOFT }, line: { color: LINE, width: 0.75 } });
    s.addText(k.label, { x: x + 0.22, y: yy + 0.12, w: cw - 0.4, h: 0.3, fontFace: FONT, fontSize: 12, color: MUTE, margin: 0 });
    s.addText(k.value, { x: x + 0.22, y: yy + 0.42, w: cw - 0.4, h: h - 0.95, fontFace: FONT, fontSize: h > 1.3 ? 30 : 24, bold: true, color: INK, margin: 0, valign: 'middle', fit: 'shrink' });
    if (k.delta) {
      const up = k.delta.dir === 'up', flat = k.delta.dir === 'flat', col = flat ? MUTE : up === k.delta.good ? POS : NEG;
      s.addText([{ text: (flat ? '→ ' : up ? '▲ ' : '▼ ') + k.delta.text, options: { color: col, bold: true } }, { text: sp.vs ? `  vs ${sp.vs}` : '', options: { color: MUTE } }], { x: x + 0.22, y: yy + h - 0.46, w: cw - 0.4, h: 0.3, fontFace: FONT, fontSize: 12, margin: 0 });
    }
  });
}

function addChart(pptx, s, ch, box) {
  if (ch.image) {
    const r = ch.image.w / ch.image.h, w = Math.min(box.w, box.h * r), h = w / r;
    s.addImage({ data: ch.image.data, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h });
    return;
  }
  const max = Math.max(1, ...ch.series.flatMap((x) => x.values.map(Math.abs))), n = ch.labels.length, series = ch.series.length;
  const data = ch.series.map((x) => ({ name: x.name, labels: ch.labels, values: x.values }));
  const money2 = ch.series.length === 2 && /^(Gross|Net)$/.test(ch.series[0].name + '') && ch.series[0].name === 'Gross';
  const colors = ch.type === 'doughnut' ? PALETTE.slice(0, n) : money2 ? ['F5AE96', ACC] : series === 1 ? [ACC] : [ACC, '2D9CDB', '7CB518'].slice(0, series);
  const fc = code(ch.fmt, max), labelsOn = n * series <= 16;
  const base = { ...box, chartColors: colors, catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, catAxisLabelFontSize: 10, valAxisLabelFontSize: 10, catAxisLabelColor: INK2, valAxisLabelColor: MUTE, legendFontFace: FONT, legendFontSize: 11, legendColor: INK2, showLegend: series > 1, legendPos: 'b' };
  if (ch.type === 'doughnut') {
    s.addChart(pptx.charts.DOUGHNUT, data, { ...base, showLegend: true, legendPos: 'r', holeSize: 58, showPercent: true, showValue: false, showLabel: false, showTitle: false, dataLabelColor: 'FFFFFF', dataLabelFontSize: 11, dataLabelFontBold: true, dataLabelFontFace: FONT, dataBorder: { pt: 1.5, color: 'FFFFFF' } });
  } else if (ch.type === 'line') {
    s.addChart(pptx.charts.LINE, data, { ...base, lineSize: 2.5, lineDataSymbolSize: 6, valAxisLabelFormatCode: fc, valGridLine: { color: LINE, size: 0.5 }, catGridLine: { style: 'none' }, showValue: false, catAxisLabelRotate: n > 12 ? 315 : 0 });
  } else {
    const hz = !!ch.horizontal;
    s.addChart(pptx.charts.BAR, data, { ...base, barDir: hz ? 'bar' : 'col', barGapWidthPct: hz ? 45 : 60, barGrouping: 'clustered', catAxisOrientation: hz ? 'maxMin' : 'minMax', valAxisHidden: hz, valAxisLabelFormatCode: fc, valGridLine: hz ? { style: 'none' } : { color: LINE, size: 0.5 }, catGridLine: { style: 'none' }, showValue: labelsOn, dataLabelFormatCode: fc, dataLabelFontSize: 9, dataLabelFontFace: FONT, dataLabelColor: INK2, dataLabelPosition: 'outEnd', catAxisLabelRotate: !hz && n > 8 ? 315 : 0 });
  }
}

function addTable(pptx, s, t, box, fontSize = 10.5) {
  const nc = t.head.length, first = nc > 5 ? 0.27 : nc > 4 ? 0.31 : 0.36, w = box.w, rest = (w * (1 - first)) / (nc - 1), colW = [w * first, ...Array(nc - 1).fill(rest)];
  const rows = [t.head.map((h, i) => ({ text: String(h), options: { bold: true, color: 'FFFFFF', fill: { color: INK }, align: t.align?.[i] || 'left' } }))];
  const lim = Math.round(w * first * 11.5);
  t.rows.forEach((r, ri) => rows.push(r.map((v, i) => ({ text: i === 0 && String(v).length > lim ? String(v).slice(0, lim - 1).trimEnd() + '…' : String(v), options: { align: t.align?.[i] || 'left', fill: { color: ri % 2 ? 'FAFAF8' : 'FFFFFF' }, bold: i === 0 } }))));
  s.addTable(rows, { x: box.x, y: box.y, w, colW, rowH: box.rowH || 0.32, fontFace: FONT, fontSize, color: INK, border: { type: 'solid', pt: 0.5, color: LINE }, valign: 'middle', margin: [0, 0.05, 0, 0.05] });
  return (rows.length) * (box.rowH || 0.32);
}

function addBullets(s, list, box, size = 14) {
  if (!list.length) return;
  s.addText(list.map((t) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: true, paraSpaceAfter: 7 } })), { ...box, fontFace: FONT, fontSize: size, color: INK, valign: 'top', margin: 0 });
}

function addContent(pptx, sp) {
  const s = pptx.addSlide(); s.background = { color: 'FFFFFF' };
  s.addText(sp.title, { x: 0.6, y: 0.32, w: W - 1.2, h: 0.62, fontFace: FONT, fontSize: sizeFor(sp.title), bold: true, color: INK, margin: 0, valign: 'middle' });
  s.addShape(pptx.shapes.RECTANGLE, { x: 0.6, y: 1.0, w: 0.9, h: 0.05, fill: { color: ACC }, line: { color: ACC, width: 0 } });
  s.addText(sp.takeaway || '', { x: 0.6, y: 1.15, w: W - 1.2, h: 0.6, fontFace: FONT, fontSize: 15, color: INK2, margin: 0, valign: 'top', fit: 'shrink' });
  footer(pptx, s, { foot: sp.foot });
  const Y = 1.95, extra = sp.bullets || [], hasT = !!sp.table, hasC = !!sp.chart;
  if (sp.kpis) {
    const h = hasT ? 1.15 : 1.5; addKpis(pptx, s, sp, Y, h);
    const y2 = Y + 2 * h + 0.2 + 0.25;
    if (hasT) addTable(pptx, s, sp.table, { x: 0.6, y: y2, w: W - 1.2, rowH: 0.27 }, 10);
    else if (hasC) addChart(pptx, s, sp.chart, { x: 0.6, y: y2, w: 7.4, h: 6.8 - y2 });
    if (!hasT) addBullets(s, extra, { x: hasC ? 8.4 : 0.6, y: y2, w: hasC ? 4.3 : W - 1.2, h: 6.8 - y2 }, 14);
  } else if (hasC && hasT) {
    addChart(pptx, s, sp.chart, { x: 0.6, y: Y, w: 6.2, h: 4.8 });
    const th = addTable(pptx, s, sp.table, { x: 7.1, y: Y, w: W - 7.7 }, 9.5);
    const by = Y + th + 0.25;
    if (extra.length && by + 0.34 * extra.length + 0.2 < 6.85) addBullets(s, extra, { x: 7.1, y: by, w: W - 7.7, h: 6.85 - by }, 12);
  } else if (hasC) {
    addChart(pptx, s, sp.chart, { x: 0.6, y: Y, w: 7.8, h: 4.8 });
    if (extra.length) { s.addText('Key points', { x: 8.8, y: Y, w: 3.9, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: MUTE, margin: 0 }); addBullets(s, extra, { x: 8.8, y: Y + 0.4, w: 3.9, h: 4.3 }, 14); }
  } else if (hasT) {
    const th = addTable(pptx, s, sp.table, { x: 0.6, y: Y, w: W - 1.2 }, 11), by = Y + th + 0.3;
    addBullets(s, extra, { x: 0.6, y: by, w: W - 1.2, h: 6.85 - by }, 13);
  } else {
    addBullets(s, extra, { x: 0.6, y: Y + 0.1, w: W - 1.2, h: 4.6 }, 16);
  }
  s.addNotes([sp.takeaway, ...extra].filter(Boolean).join('\n') + (sp.foot ? `\n\nData: ${sp.foot}` : ''));
}

export async function makePptx(slides, meta = {}) {
  const mod = await import('pptxgenjs'), Pptx = mod.default || mod, pptx = new Pptx();
  pptx.layout = 'LAYOUT_WIDE'; pptx.title = meta.title || 'SkySong EMS analytics'; pptx.author = 'SkySong EMS analytics';
  slides.forEach((sp) => (sp.kind === 'title' ? addTitle(pptx, sp) : addContent(pptx, sp)));
  return pptx;
}

export async function downloadDeck(slides, name) {
  const fileName = (name || 'SkySong EMS analytics').replace(/[^A-Za-z0-9 ._-]/g, '').trim() || 'SkySong EMS analytics';
  const pptx = await makePptx(slides, { title: fileName });
  await pptx.writeFile({ fileName: `${fileName}.pptx` });
}
