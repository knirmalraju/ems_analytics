/* Dependency-free .xlsx reader + EMS export parser (browser & Node). */
  const dec = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter(); w.write(bytes); w.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }

  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf), files = {};
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not a valid .xlsx file');
    const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const td = new TextDecoder();
    for (let i = 0; i < count; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      files[name] = async () => {
        const ln = dv.getUint16(off + 26, true), lx = dv.getUint16(off + 28, true);
        const data = u8.subarray(off + 30 + ln + lx, off + 30 + ln + lx + csize);
        return td.decode(method === 0 ? data : await inflate(data));
      };
    }
    return files;
  }

  /* ---- legacy .xls (BIFF8 inside an OLE2 container), first worksheet only ---- */
  function cfbStream(buf, wanted) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    if (dv.getUint32(0, false) !== 0xd0cf11e0) throw new Error('Not a valid .xls file');
    const ss = 1 << dv.getUint16(30, true), mss = 1 << dv.getUint16(32, true), cutoff = dv.getUint32(56, true);
    const sec = (i) => u8.subarray((i + 1) * ss, (i + 2) * ss);
    const difat = []; for (let i = 0; i < 109; i++) { const v = dv.getInt32(76 + i * 4, true); if (v >= 0) difat.push(v); }
    for (let d = dv.getInt32(68, true), k = 0; d >= 0 && k < dv.getUint32(72, true); k++) { const b = new DataView(buf, (d + 1) * ss, ss); for (let i = 0; i < ss / 4 - 1; i++) { const v = b.getInt32(i * 4, true); if (v >= 0) difat.push(v); } d = b.getInt32(ss - 4, true); }
    const fat = []; for (const f of difat) { const b = new DataView(buf, (f + 1) * ss, ss); for (let i = 0; i < ss / 4; i++) fat.push(b.getInt32(i * 4, true)); }
    const chain = (start, tbl) => { const out = []; for (let c = start, g = 0; c >= 0 && c < tbl.length && g < 1e6; c = tbl[c], g++) out.push(c); return out; };
    const read = (start, size) => { const parts = chain(start, fat).map(sec), o = new Uint8Array(parts.length * ss); parts.forEach((p, i) => o.set(p, i * ss)); return o.subarray(0, size); };
    const dirAll = (() => { const parts = chain(dv.getInt32(48, true), fat).map(sec), o = new Uint8Array(parts.length * ss); parts.forEach((p, i) => o.set(p, i * ss)); return o; })();
    const ents = []; for (let o = 0; o + 128 <= dirAll.length; o += 128) { const d = new DataView(dirAll.buffer, dirAll.byteOffset + o, 128), n = d.getUint16(64, true); ents.push({ name: n ? new TextDecoder('utf-16le').decode(dirAll.subarray(o, o + n - 2)) : '', type: dirAll[o + 66], start: d.getInt32(116, true), size: d.getUint32(120, true) }); }
    const e = ents.find((x) => x.type === 2 && wanted.includes(x.name)); if (!e) throw new Error('This .xls file has no Workbook stream');
    if (e.size >= cutoff) return read(e.start, e.size);
    const root = ents.find((x) => x.type === 5), mini = read(root.start, root.size), mfat = []; // small streams live in the mini stream
    for (const sct of chain(dv.getInt32(60, true), fat)) { const b = new DataView(buf, (sct + 1) * ss, ss); for (let i = 0; i < ss / 4; i++) mfat.push(b.getInt32(i * 4, true)); }
    const parts = chain(e.start, mfat).map((i) => mini.subarray(i * mss, (i + 1) * mss)), o = new Uint8Array(parts.length * mss); parts.forEach((p, i) => o.set(p, i * mss)); return o.subarray(0, e.size);
  }
  const colName = (c) => { let s = ''; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s; return s; };
  function rk(v) { let n = v & 2 ? v >> 2 : (() => { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xfffffffc, true); return b.getFloat64(0, true); })(); return v & 1 ? n / 100 : n; }
  function readXls(buf) {
    const wb = cfbStream(buf, ['Workbook', 'Book']), dv = new DataView(wb.buffer, wb.byteOffset, wb.byteLength);
    const recs = []; for (let p = 0; p + 4 <= wb.length;) { const t = dv.getUint16(p, true), l = dv.getUint16(p + 2, true); recs.push({ t, p: p + 4, l }); p += 4 + l; }
    const sst = []; let first = null;
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (r.t === 0x85 && first === null && wb[r.p + 5] === 0 && wb[r.p + 4] === 0) first = dv.getUint32(r.p, true);
      if (r.t === 0xfc) { // shared strings, possibly continued across CONTINUE records
        const chunks = [wb.subarray(r.p + 8, r.p + r.l)]; for (let j = i + 1; j < recs.length && recs[j].t === 0x3c; j++) chunks.push(wb.subarray(recs[j].p, recs[j].p + recs[j].l));
        let ci = 0, pos = 0; const need = () => { while (pos >= chunks[ci].length && ci < chunks.length - 1) { ci++; pos = 0; } };
        const u8 = () => { need(); return chunks[ci][pos++]; }, u16 = () => u8() | (u8() << 8), u32 = () => (u16() | (u16() << 16)) >>> 0;
        const skip = (n) => { while (n > 0) { need(); const k = Math.min(n, chunks[ci].length - pos); pos += k; n -= k; if (k === 0) break; } };
        const total = dv.getUint32(r.p + 4, true);
        for (let k = 0; k < total; k++) {
          if (ci === chunks.length - 1 && pos >= chunks[ci].length) break;
          const cch = u16(), fl = u8(); let wide = fl & 1, runs = 0, ext = 0; if (fl & 8) runs = u16(); if (fl & 4) ext = u32();
          let out = '';
          for (let n = 0; n < cch;) {
            if (pos >= chunks[ci].length && ci < chunks.length - 1) { ci++; pos = 1; wide = chunks[ci][0] & 1; }
            const room = chunks[ci].length - pos, take = Math.min(cch - n, wide ? room >> 1 : room); if (take <= 0) break;
            for (let q = 0; q < take; q++) { out += String.fromCharCode(wide ? chunks[ci][pos] | (chunks[ci][pos + 1] << 8) : chunks[ci][pos]); pos += wide ? 2 : 1; }
            n += take;
          }
          skip(runs * 4 + ext); sst.push(out);
        }
      }
    }
    if (first === null) throw new Error('This .xls file has no worksheet');
    const cells = new Map(), put = (row, col, v) => { if (v === undefined || v === '') return; (cells.get(row) || cells.set(row, {}).get(row))[colName(col)] = typeof v === 'number' ? String(v) : v; };
    let i0 = recs.findIndex((r) => r.p - 4 === first), lastF = null;
    for (let i = i0 + 1; i < recs.length; i++) {
      const r = recs[i], p = r.p; if (r.t === 0x0a) break; // EOF of the sheet
      const row = r.l >= 4 ? dv.getUint16(p, true) : 0, col = r.l >= 4 ? dv.getUint16(p + 2, true) : 0;
      if (r.t === 0xfd) put(row, col, sst[dv.getUint32(p + 6, true)]);
      else if (r.t === 0x203) put(row, col, dv.getFloat64(p + 6, true));
      else if (r.t === 0x27e) put(row, col, rk(dv.getUint32(p + 6, true)));
      else if (r.t === 0xbd) { const last = dv.getUint16(p + r.l - 2, true); for (let c = col, o = p + 4; c <= last; c++, o += 6) put(row, c, rk(dv.getUint32(o + 2, true))); }
      else if (r.t === 0x06) { if (dv.getUint16(p + 12, true) === 0xffff) lastF = [row, col]; else { put(row, col, dv.getFloat64(p + 6, true)); lastF = null; } }
      else if (r.t === 0x207 && lastF) { const n = dv.getUint16(p, true), w = wb[p + 2] & 1; put(lastF[0], lastF[1], w ? new TextDecoder('utf-16le').decode(wb.subarray(p + 3, p + 3 + n * 2)) : String.fromCharCode(...wb.subarray(p + 3, p + 3 + n))); lastF = null; }
      else if (r.t === 0x204) { const n = dv.getUint16(p + 6, true), w = wb[p + 8] & 1; put(row, col, w ? new TextDecoder('utf-16le').decode(wb.subarray(p + 9, p + 9 + n * 2)) : String.fromCharCode(...wb.subarray(p + 9, p + 9 + n))); }
    }
    return [...cells.keys()].sort((a, b) => a - b).map((k) => cells.get(k));
  }

  async function readSheet(buf) {
    if (new DataView(buf).getUint32(0, false) === 0xd0cf11e0) return readXls(buf);
    const z = await unzip(buf);
    const ss = [];
    if (z['xl/sharedStrings.xml']) {
      const x = await z['xl/sharedStrings.xml']();
      for (const m of x.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g))
        ss.push(dec([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
    }
    const key = z['xl/worksheets/sheet1.xml'] ? 'xl/worksheets/sheet1.xml' : Object.keys(z).find((k) => /xl\/worksheets\/[^/]+\.xml$/.test(k));
    const xml = await z[key]();
    const rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const out = {};
      for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1], body = cm[2] || '';
        const col = (/\br="([A-Z]+)\d+"/.exec(attrs) || [])[1]; if (!col) continue;
        const t = (/\bt="(\w+)"/.exec(attrs) || [])[1];
        let v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1], val;
        if (v === undefined) { const is = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''); val = is ? dec(is) : undefined; }
        else val = t === 's' ? ss[+v] : dec(v);
        if (val !== undefined && val !== '') out[col] = val;
      }
      rows.push(out);
    }
    return rows;
  }

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const isnum = (x) => x !== undefined && x !== '' && !isNaN(+x);
  const serial = (x) => new Date(Math.round(((+x - 25569) * 864e5) / 6e4) * 6e4); // UTC wall-clock
  const pad = (n) => String(n).padStart(2, '0');

  function bookings(rows, tag, totals) {
    const out = []; let pending = null;
    for (const r of rows) {
      if (r.M === 'Grand Total' && isnum(r.S)) totals[tag] = +r.S;
      if (r.A && r.B && r.C && isnum(r.A) && r.Q !== undefined) {
        const s = serial(r.A), e = serial(r.B);
        pending = { s, e, host: clean(r.C), event: clean(r.F), pay: clean(r.L) || '(none)', status: clean(r.N), res: r.Q, amt: +(r.S || 0) };
        out.push(pending);
      } else if (pending && r.F && !r.A && !r.Q && !r.P) { pending.room = clean(r.F); pending = null; }
    }
    return out;
  }

  function kind(rows) {
    for (const r of rows.slice(0, 14)) {
      if (r.S === 'Gross Sales') return 'gross';
      if (r.S === 'Net Sales') return 'net';
      if (r.B === 'Host Type' && r.F === 'Host') return 'host';
    }
    return null;
  }

  function classify(h, hostType) {
    if (hostType[h]) return hostType[h];
    const l = h.toLowerCase();
    if (l.includes('edplus')) return 'ASU EdPlus';
    if (l.startsWith('asu') || l.includes('arizona state')) return 'ASU';
    return 'Public';
  }

  const FYMONTH = 7; // fiscal years start on 1 July
  const fyLabel = (y) => `FY${y}-${y + 1}`;
  function reportingPeriod(rows) {
    for (const r of rows.slice(0, 10)) for (const v of Object.values(r)) {
      const m = /Reporting Period:\s*(\d+)\/(\d+)\/(\d+)\s+thru\s+(\d+)\/(\d+)\/(\d+)/.exec(v); if (m) return { start: { mo: +m[1], y: +m[3] }, text: `${m[1]}/${m[2]}/${m[3]} – ${m[4]}/${m[5]}/${m[6]}` };
    }
    return null;
  }
  const KINDS = { gross: 'Gross Sales by Booking', net: 'Net Sales by Booking', host: 'Gross Sales by Host' };

  function parseYear(by, fy) {
    const totals = {}, gl = bookings(by.gross, 'gross', totals), nl = bookings(by.net, 'net', totals), warnings = [];
    // Pair Gross and Net rows by reservation + time (not by position), so one stray row cannot shift everything.
    const key = (x) => `${x.res}|${+x.s}|${+x.e}`, q = new Map();
    for (const x of nl) (q.get(key(x)) || q.set(key(x), []).get(key(x))).push(x);
    const g = [], n = [];
    for (const x of gl) { const m = q.get(key(x)); const mate = m && m.shift(); if (!mate) warnings.push(`${fy}: Res ${x.res} (${x.host}, ${x.s.toISOString().slice(0, 10)}) is in the Gross file but not the Net file. Net counted as $0.`); g.push(x); n.push(mate || { ...x, amt: 0 }); }
    for (const m of q.values()) for (const x of m) { warnings.push(`${fy}: Res ${x.res} (${x.host}, ${x.s.toISOString().slice(0, 10)}${x.room ? ', ' + x.room : ''}) is in the Net file but not the Gross file. Gross counted as $0.`); g.push({ ...x, amt: 0 }); n.push(x); }
    const hostType = {}, hostGross = {}, types = []; let cur = null;
    for (const r of by.host) {
      if (r.B && !r.F && r.B !== 'Host Type') { cur = clean(r.B).replace('Affliate', 'Affiliate'); types.push(cur); }
      else if (r.F && cur && isnum(r.R)) { hostType[clean(r.F)] = cur; hostGross[clean(r.F)] = +r.R; }
      else if (r.G === 'Grand Total' && isnum(r.R)) totals.host = +r.R;
    }
    const rp = reportingPeriod(by.gross);
    const rows = g.map((x, i) => {
      const hrs = Math.round(((x.e - x.s) / 36e5) * 100) / 100, t = hostType[x.host];
      return [`${x.s.getUTCFullYear()}-${pad(x.s.getUTCMonth() + 1)}-${pad(x.s.getUTCDate())}`, x.s.getUTCHours() + x.s.getUTCMinutes() / 60, hrs, x.host, x.event, x.room || '',
        x.pay.replace('Online -Credit Card', 'Credit Card'), /^tent/i.test(x.status) ? 'Tentative' : 'Reserved', String(x.res),
        Math.round(x.amt * 100) / 100, Math.round(n[i].amt * 100) / 100, t || classify(x.host, hostType), t ? 1 : 0];
    });
    const lo = rows.reduce((a, r) => (r[0] < a ? r[0] : a), '9999'), hi = rows.reduce((a, r) => (r[0] > a ? r[0] : a), '0');
    return { fy, period: rp ? rp.text : `${lo} – ${hi}`, count: rows.length, hostFile: hostGross, fileTotals: totals, hostTypes: [...new Set(types)], warnings, rows };
  }

  /** files: array of {name, buffer:ArrayBuffer}. Any number of fiscal years: each needs its Gross, Net and Host file. */
  async function parseFiles(files) {
    const groups = {};
    for (const f of files) {
      const rows = await readSheet(f.buffer), k = kind(rows);
      if (!k) throw new Error(`Couldn't recognise "${f.name}". Expected Net/Gross Sales by Booking or Gross Sales by Host.`);
      const rp = reportingPeriod(rows); if (!rp) throw new Error(`"${f.name}" has no "Reporting Period" line, so its fiscal year is unknown.`);
      const y = rp.start.mo >= FYMONTH ? rp.start.y : rp.start.y - 1, key = fyLabel(y), grp = groups[key] || (groups[key] = {});
      if (grp[k]) throw new Error(`Two "${KINDS[k]}" files were given for ${key} ("${f.name}" and another).`);
      grp[k] = rows;
    }
    const keys = Object.keys(groups).sort();
    for (const k of keys) for (const kd of ['gross', 'net', 'host']) if (!groups[k][kd]) throw new Error(`${k} is missing its "${KINDS[kd]}" file.`);
    const years = keys.map((k) => parseYear(groups[k], k)), last = years[years.length - 1];
    return {
      cols: ['date', 'hour', 'hrs', 'host', 'event', 'room', 'pay', 'status', 'res', 'gross', 'net', 'type', 'matched'],
      rows: years.flatMap((y) => y.rows), years: years.map(({ rows, ...meta }) => meta),
      period: years.length > 1 ? `${years[0].period.split(' – ')[0]} – ${last.period.split(' – ')[1]}` : last.period, fy: years.length > 1 ? `${years[0].fy.slice(0, 6)}–${last.fy.slice(-4)}` : last.fy,
      hostFile: last.hostFile, fileTotals: last.fileTotals, hostTypes: last.hostTypes, warnings: years.flatMap((y) => y.warnings), generated: new Date().toISOString().slice(0, 10), source: 'upload',
    };
  }

export { parseFiles, readSheet };
