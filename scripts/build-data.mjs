// Rebuilds public/ems.json from the Excel exports (3 per fiscal year, .xlsx or .xls):  npm run data -- /path/to/folder
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseFiles } from '../src/lib/xlsx.js';

const dir = resolve(process.argv[2] || '..');
const files = readdirSync(dir).filter((f) => /\.xlsx?$/i.test(f)).map((name) => {
  const b = readFileSync(join(dir, name));
  return { name, buffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
});
const payload = await parseFiles(files);
delete payload.source;
writeFileSync(new URL('../public/ems.json', import.meta.url), JSON.stringify(payload));
console.log(`${payload.rows.length} bookings · ${payload.fy}`);
