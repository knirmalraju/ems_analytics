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

  async function readSheet(buf) {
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

  /** files: array of {name, buffer:ArrayBuffer} -> payload */
  async function parseFiles(files) {
    const by = {};
    for (const f of files) {
      const rows = await readSheet(f.buffer); const k = kind(rows);
      if (!k) throw new Error(`Couldn't recognise "${f.name}" — expected Net/Gross Sales by Booking or Gross Sales by Host.`);
      by[k] = rows;
    }
    for (const k of ['gross', 'net', 'host']) if (!by[k]) throw new Error('Missing file: ' + { gross: 'Gross Sales by Booking', net: 'Net Sales by Booking', host: 'Gross Sales by Host' }[k]);
    const totals = {};
    const g = bookings(by.gross, 'gross', totals), n = bookings(by.net, 'net', totals);
    if (g.length !== n.length) throw new Error(`Gross has ${g.length} bookings but Net has ${n.length} — files must cover the same period.`);
    g.forEach((x, i) => { if (x.res !== n[i].res || +x.s !== +n[i].s) throw new Error(`Gross/Net files differ at booking ${i + 1} (Res ${x.res}).`); });

    const hostType = {}, hostGross = {}, types = []; let cur = null;
    for (const r of by.host) {
      if (r.B && !r.F && r.B !== 'Host Type') { cur = clean(r.B).replace('Affliate', 'Affiliate'); types.push(cur); }
      else if (r.F && cur && isnum(r.R)) { hostType[clean(r.F)] = cur; hostGross[clean(r.F)] = +r.R; }
      else if (r.G === 'Grand Total' && isnum(r.R)) totals.host = +r.R;
    }
    let period = '';
    for (const r of by.gross.slice(0, 8)) if (r.D && /Reporting Period/.test(r.D)) period = r.D.replace(/Reporting Period:\s*/, '').replace(' thru ', ' – ');
    const rowsOut = g.map((x, i) => {
      const hrs = Math.round(((x.e - x.s) / 36e5) * 100) / 100, t = hostType[x.host];
      return [`${x.s.getUTCFullYear()}-${pad(x.s.getUTCMonth() + 1)}-${pad(x.s.getUTCDate())}`, x.s.getUTCHours() + x.s.getUTCMinutes() / 60, hrs, x.host, x.event, x.room || '',
        x.pay.replace('Online -Credit Card', 'Credit Card'), /^tent/i.test(x.status) ? 'Tentative' : 'Reserved', x.res,
        Math.round(x.amt * 100) / 100, Math.round(n[i].amt * 100) / 100, t || classify(x.host, hostType), t ? 1 : 0];
    });
    const y0 = rowsOut.reduce((a, r) => (r[0] < a ? r[0] : a), '9999'), y1 = rowsOut.reduce((a, r) => (r[0] > a ? r[0] : a), '0');
    const fy = (m) => (+m.slice(5, 7) >= 7 ? +m.slice(0, 4) : +m.slice(0, 4) - 1);
    return {
      cols: ['date', 'hour', 'hrs', 'host', 'event', 'room', 'pay', 'status', 'res', 'gross', 'net', 'type', 'matched'], rows: rowsOut,
      period: period || `${y0} – ${y1}`, fy: `FY${fy(y0)}-${fy(y0) + 1}`, hostFile: hostGross, fileTotals: totals, hostTypes: [...new Set(types)],
      generated: new Date().toISOString().slice(0, 10), source: 'upload',
    };
  }

export { parseFiles, readSheet };
