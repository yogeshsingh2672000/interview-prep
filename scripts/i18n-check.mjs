#!/usr/bin/env node
/**
 * Checks that Hindi files keep the exact structure of their English source, so progress ids
 * (checklists, flashcards) line up across languages.
 *   node scripts/i18n-check.mjs                    check every Hindi file
 *   node scripts/i18n-check.mjs lessons/sql-joins  check one (path under content/<locale>/, without .md)
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const EN = path.join(ROOT, 'content', 'en');
const HI = path.join(ROOT, 'content', 'hi');
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

function stripFrontmatter(s) {
  const m = s.match(/^---\n([\s\S]*?)\n---\n?/);
  return m ? { fm: m[1], body: s.slice(m[0].length) } : { fm: '', body: s };
}

function codeBlocks(body) {
  return [...body.matchAll(/^```[^\n]*\n[\s\S]*?^```\s*$/gm)].map((m) => m[0]);
}

function profile(text, rel = '') {
  const { fm, body } = stripFrontmatter(text);
  const noCode = body.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
  const keys = (re) => (noCode.match(re) ?? []).length;
  return {
    frontmatterKeys: fm.split('\n').map((l) => l.split(':')[0].trim()).filter((k) => k && k !== 'source_hash' && !k.startsWith('-')).sort().join(','),
    tasks: keys(/^\s*[-*] \[[ xX]\]/gm),
    questions: keys(/^:::question\[/gm),
    callouts: keys(/^:::(note|tip|warning|interview|yourwork|example)\b/gm),
    closers: keys(/^:::\s*$/gm),
    videos: [...noCode.matchAll(/^::video\{[^}]*id="([^"]+)"/gm)].map((m) => m[1]).join(','),
    h2: keys(/^## /gm),
    h3: keys(/^### /gm),
    dayHeadings: !rel.startsWith('weeks/') ? '' : [...noCode.matchAll(/^## (Mon|Tue|Wed|Thu|Fri|Sat|Sun|Done when)\b/gm)].map((m) => m[1]).join(','),
    internalLinks: [...noCode.matchAll(/\]\(((?:lesson|guide|pattern|problem|week|phase):[^)]+)\)/g)].map((m) => m[1]).sort().join(','),
    code: codeBlocks(body).join('\n'),
  };
}

function walk(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : e.name.endsWith('.md') ? [path.relative(base, p).replace(/\\/g, '/').replace(/\.md$/, '')] : [];
  });
}

const only = process.argv[2]?.replace(/\.md$/, '');
const targets = only ? [only] : walk(HI);
let failed = 0;
for (const rel of targets) {
  const enFile = path.join(EN, `${rel}.md`);
  const hiFile = path.join(HI, `${rel}.md`);
  if (!fs.existsSync(hiFile)) { console.log(`MISSING  ${rel}`); failed++; continue; }
  if (!fs.existsSync(enFile)) { console.log(`ORPHAN   ${rel} (no English source)`); failed++; continue; }
  const a = profile(read(enFile), rel);
  const b = profile(read(hiFile), rel);
  const diffs = Object.keys(a).filter((k) => a[k] !== b[k]);
  if (diffs.length) {
    failed++;
    console.log(`FAIL     ${rel}`);
    for (const k of diffs) {
      if (k === 'code') console.log(`         code blocks differ (code, SQL and mermaid must be copied unchanged)`);
      else console.log(`         ${k}: en=${JSON.stringify(a[k])} hi=${JSON.stringify(b[k])}`);
    }
  } else console.log(`OK       ${rel}`);
}
console.log(failed ? `\n${failed} problem(s)` : '\nAll good');
process.exit(failed ? 1 : 0);
