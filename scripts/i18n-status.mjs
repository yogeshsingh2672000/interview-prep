#!/usr/bin/env node
/**
 * Hindi translation status.
 *   npm run i18n:status   list English files that have no Hindi version, or whose English changed after translation
 *   npm run i18n:stamp    after translating/updating Hindi files, record the English hash in each Hindi file
 *                         (`source_hash` in its frontmatter) so the site knows the translation is current
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const EN = path.join(ROOT, 'content', 'en');
const HI = path.join(ROOT, 'content', 'hi');
const stamp = process.argv.includes('--stamp');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

const readText = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : e.name.endsWith('.md') ? [path.relative(base, p).replace(/\\/g, '/')] : [];
  });
}

const missing = [];
const outdated = [];
const current = [];
for (const rel of walk(EN)) {
  const enHash = hash(readText(path.join(EN, rel)));
  const hiFile = path.join(HI, rel);
  if (!fs.existsSync(hiFile)) { missing.push(rel); continue; }
  let hi = readText(hiFile);
  const m = hi.match(/^---\n([\s\S]*?)\n---\n?/);
  const stamped = m ? (m[1].match(/^source_hash:\s*([a-f0-9]+)\s*$/m) ?? [])[1] : undefined;
  if (stamp && (only.length === 0 || only.some((o) => rel.includes(o)))) {
    if (m) {
      const fm = /^source_hash:/m.test(m[1]) ? m[1].replace(/^source_hash:.*$/m, `source_hash: ${enHash}`) : `${m[1]}\nsource_hash: ${enHash}`;
      hi = `---\n${fm}\n---\n` + hi.slice(m[0].length);
    } else {
      hi = `---\nsource_hash: ${enHash}\n---\n` + hi;
    }
    fs.writeFileSync(hiFile, hi);
    current.push(rel);
    continue;
  }
  (stamped === enHash ? current : outdated).push(rel);
}

console.log(`Hindi translations: ${current.length} current, ${outdated.length} outdated, ${missing.length} missing${stamp ? ' (stamped)' : ''}`);
if (outdated.length) console.log('\nOutdated (English changed after translation):\n  ' + outdated.join('\n  '));
if (missing.length) console.log('\nMissing:\n  ' + missing.join('\n  '));
