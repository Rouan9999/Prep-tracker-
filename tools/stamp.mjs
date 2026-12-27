// Run before every commit that changes the app: node tools/stamp.mjs
// Writes a fingerprint of the app's files into sw.js, which is how phones notice an update.
// With --check it only reports whether the stamp is current.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const files = [...sw.match(/FILES = \[([^]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m =>
  m[1] === './' ? 'index.html' : m[1],
);
const line = /const VERSION = '.*';/;

const hash = createHash('sha256').update(sw.replace(line, ''));
for (const file of files) hash.update(file).update(readFileSync(new URL(file, root)));
const stamped = sw.replace(line, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`);

if (process.argv.includes('--check')) {
  if (stamped !== sw) {
    console.error('sw.js is out of date. Run: node tools/stamp.mjs');
    process.exit(1);
  }
} else {
  writeFileSync(new URL('sw.js', root), stamped);
}
