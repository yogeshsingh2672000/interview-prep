#!/usr/bin/env node
/**
 * Compiles the markdown in content/ into the JSON in generated/ that powers the site.
 *
 *   node scripts/build-content.mjs           build once
 *   node scripts/build-content.mjs --watch   build, then rebuild whenever content/ changes
 *
 * The markdown is the readable source (for people and AI); the JSON is what the site reads.
 * Never edit generated/ by hand: it is rebuilt from the markdown before every dev and build.
 * Syntax reference: content/AUTHORING.md
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import { visit, SKIP } from 'unist-util-visit';
import { toString as mdToString } from 'mdast-util-to-string';
import { toString as hastToString } from 'hast-util-to-string';
import YAML from 'yaml';
import { createHighlighter } from 'shiki';

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'generated');
const LOCALES = ['en', 'hi'];
const SOURCE_LOCALE = 'en';
const DOC_TYPES = ['lessons', 'dsa', 'guides', 'phases', 'weeks'];
const CALLOUTS = new Set(['note', 'tip', 'warning', 'interview', 'yourwork', 'example']);
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const LINK_SCHEMES = ['lesson', 'week', 'guide', 'pattern', 'problem', 'phase'];
const SHIKI_LANGS = ['python', 'sql', 'typescript', 'tsx', 'javascript', 'jsx', 'bash', 'json', 'yaml', 'html', 'css', 'diff', 'http', 'text', 'toml', 'dockerfile'];
const LANG_ALIASES = { py: 'python', ts: 'typescript', js: 'javascript', sh: 'bash', shell: 'bash', console: 'bash', zsh: 'bash', yml: 'yaml', plaintext: 'text', txt: 'text', postgres: 'sql', postgresql: 'sql', psql: 'sql', md: 'text', markdown: 'text', ascii: 'text' };

let highlighter;
async function getHighlighter() {
  if (!highlighter) highlighter = await createHighlighter({ themes: ['github-dark-default'], langs: SHIKI_LANGS });
  return highlighter;
}

// ---------- helpers ----------
const readText = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);

function splitFrontmatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { data: {}, body: raw };
  return { data: YAML.parse(m[1]) ?? {}, body: raw.slice(m[0].length) };
}

function listFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
}

function stripPositions(node) {
  if (node && typeof node === 'object') {
    delete node.position;
    if (node.data && Object.keys(node.data).length === 0) delete node.data;
    if (Array.isArray(node.children)) node.children.forEach(stripPositions);
  }
  return node;
}

function writeJSON(file, data, pretty = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, pretty ? 2 : 0) + '\n');
}

// ---------- remark: directives, tasks, links, mermaid ----------
function remarkPrep(ctx) {
  return (tree) => {
    // 1) Task ids by position. Weeks: <week>.<day>.<n>; other docs: <docKey>.<n>
    let section = null;
    const counters = {};
    for (const node of tree.children) {
      if (node.type === 'heading' && node.depth === 2) {
        section = sectionKey(mdToString(node));
        continue;
      }
      visit(node, 'listItem', (li) => {
        if (li.checked === null || li.checked === undefined) return;
        const scope = ctx.type === 'weeks' ? `${ctx.slug}.${section ?? 'intro'}` : ctx.docKey;
        counters[scope] = (counters[scope] ?? 0) + 1;
        const id = `${scope}.${counters[scope]}`;
        li.data = li.data ?? {};
        li.data.hProperties = { ...(li.data.hProperties ?? {}), dataTask: id };
        ctx.tasks.push({ id, section: ctx.type === 'weeks' ? (section ?? 'intro') : null, text: mdToString(li).trim() });
      });
    }

    // 2) Directives, mermaid, links
    visit(tree, (node, index, parent) => {
      if (node.type === 'containerDirective') {
        let label = '';
        if (node.children[0]?.data?.directiveLabel) {
          label = mdToString(node.children[0]).trim();
          node.children.shift();
        }
        if (CALLOUTS.has(node.name)) {
          node.data = { hName: 'callout', hProperties: { kind: node.name, label } };
        } else if (node.name === 'question') {
          node.data = { hName: 'question', hProperties: { label } };
        } else {
          ctx.warn(`unknown container directive :::${node.name} (rendered as a note)`);
          node.data = { hName: 'callout', hProperties: { kind: 'note', label: label || node.name } };
        }
        return;
      }
      if (node.type === 'leafDirective') {
        if (node.name === 'video') {
          const a = node.attributes ?? {};
          if (!a.id || !/^[A-Za-z0-9_-]{11}$/.test(a.id)) ctx.warn(`video directive with a bad id: "${a.id}"`);
          ctx.videos.push({ id: a.id, title: a.title ?? '' });
          node.data = { hName: 'video-embed', hProperties: { vid: a.id ?? '', title: a.title ?? '', start: a.start ?? '' }, hChildren: [] };
        } else {
          ctx.warn(`unknown leaf directive ::${node.name} (kept as text)`);
          parent.children[index] = { type: 'paragraph', children: [{ type: 'text', value: `::${node.name}${mdToString(node) ? `[${mdToString(node)}]` : ''}` }] };
        }
        return;
      }
      if (node.type === 'textDirective') {
        // Prose like "ratio 3:1" or "e.g.:x" can parse as a text directive. Put the literal text back.
        const label = mdToString(node);
        parent.children[index] = { type: 'text', value: `:${node.name}${label ? `[${label}]` : ''}` };
        return SKIP;
      }
      if (node.type === 'code' && node.lang === 'mermaid') {
        node.data = { hName: 'mermaid-diagram', hProperties: { code: node.value }, hChildren: [] };
        return;
      }
      if (node.type === 'link') {
        const m = /^([a-z]+):(.+)$/.exec(node.url);
        if (m && LINK_SCHEMES.includes(m[1])) ctx.links.push({ scheme: m[1], target: m[2] });
      }
    });

    // 3) Links per week day section (for "today" chips)
    if (ctx.type === 'weeks') {
      let sec = 'intro';
      for (const node of tree.children) {
        if (node.type === 'heading' && node.depth === 2) { sec = sectionKey(mdToString(node)); continue; }
        visit(node, 'link', (l) => {
          const m = /^([a-z]+):(.+)$/.exec(l.url);
          if (m && LINK_SCHEMES.includes(m[1])) {
            (ctx.sectionLinks[sec] ??= []).push({ scheme: m[1], target: m[2] });
          }
        });
      }
    }
  };
}

function sectionKey(text) {
  const t = text.trim().toLowerCase();
  const first = t.split(/[\s·:—-]+/)[0];
  if (DAY_KEYS.includes(first)) return first;
  if (t.startsWith('done when')) return 'done';
  return 'other';
}

function sectionLabel(text) {
  const parts = text.split('·');
  return parts.length > 1 ? parts.slice(1).join('·').trim() : '';
}

// ---------- rehype: shiki, toc, questions, sections ----------
function rehypePrep(ctx) {
  return async (tree) => {
    const hl = await getHighlighter();
    const loaded = new Set(hl.getLoadedLanguages());
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName !== 'pre' || !parent) return;
      const code = node.children.find((c) => c.type === 'element' && c.tagName === 'code');
      if (!code) return;
      const cls = (code.properties?.className ?? []).find((c) => String(c).startsWith('language-'));
      let lang = cls ? String(cls).slice('language-'.length).toLowerCase() : 'text';
      lang = LANG_ALIASES[lang] ?? lang;
      if (!loaded.has(lang)) lang = 'text';
      const raw = hastToString(code).replace(/\n$/, '');
      const out = hl.codeToHast(raw, { lang, theme: 'github-dark-default' });
      const pre = out.children.find((c) => c.type === 'element' && c.tagName === 'pre');
      if (pre?.properties) delete pre.properties.style;
      parent.children[index] = { type: 'element', tagName: 'codeblock', properties: { lang, code: raw }, children: pre ? [pre] : [] };
      return SKIP;
    });

    // TOC
    visit(tree, 'element', (node) => {
      if ((node.tagName === 'h2' || node.tagName === 'h3') && node.properties?.id) {
        ctx.toc.push({ id: String(node.properties.id), text: hastToString(node).trim(), depth: node.tagName === 'h2' ? 2 : 3 });
      }
    });

    // Questions -> flashcards (by position: <docKey>#<n>)
    let qn = 0;
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'question') return;
      qn += 1;
      const id = `${ctx.docKey}#${qn}`;
      node.properties = { ...node.properties, qid: id };
      ctx.questions.push({ id, q: String(node.properties.label ?? ''), a: { type: 'root', children: structuredClone(node.children) } });
    });
  };
}

// ---------- doc processing ----------
async function processDoc({ type, slug, locale, file, fallbackFrom }) {
  const raw = readText(file);
  let fm;
  try {
    fm = splitFrontmatter(raw);
  } catch (e) {
    throw new Error(`${path.relative(ROOT, file)}: invalid frontmatter (${String(e.message).split(/\r?\n/)[0]})`);
  }
  const { data, body } = fm;
  const docKey = type === 'weeks' ? slug : `${type}/${slug}`;
  const ctx = {
    type, slug, docKey, tasks: [], videos: [], links: [], toc: [], questions: [], sectionLinks: {},
    warn: (msg) => warnings.push(`${locale}/${type}/${slug}: ${msg}`),
  };
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkPrep, ctx)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypePrep, ctx);
  const mdast = processor.parse(body);
  const hast = await processor.run(mdast);
  stripPositions(hast);
  ctx.questions.forEach((q) => stripPositions(q.a));

  const doc = {
    type, slug, locale,
    meta: data,
    fallback: Boolean(fallbackFrom),
    toc: ctx.toc,
    videos: ctx.videos,
    tasks: ctx.tasks,
    questionCount: ctx.questions.length,
    links: ctx.links,
    body: hast,
  };

  if (type === 'weeks') {
    // Split the body into intro + day sections, each with its own hast.
    const sections = [];
    let cur = { key: 'intro', label: '', heading: '', id: 'intro', children: [] };
    for (const child of hast.children) {
      if (child.type === 'element' && child.tagName === 'h2') {
        if (cur.children.length || cur.key !== 'intro') sections.push(cur);
        const text = hastToString(child).trim();
        cur = { key: sectionKey(text), label: sectionLabel(text), heading: text, id: String(child.properties?.id ?? ''), children: [] };
      } else {
        cur.children.push(child);
      }
    }
    sections.push(cur);
    doc.sections = sections.map((s) => ({
      key: s.key, label: s.label, heading: s.heading, id: s.id,
      tasks: ctx.tasks.filter((t) => t.section === s.key).map((t) => t.id),
      links: ctx.sectionLinks[s.key] ?? [],
      body: { type: 'root', children: s.children },
    }));
    delete doc.body;
  }
  return { doc, questions: ctx.questions, raw };
}

// Cache by file content: in watch mode only changed files are re-processed (shiki highlighting is the slow part).
const docCache = new Map();
async function processDocCached(args) {
  const key = `${args.type}|${args.slug}|${hash(readText(args.file))}`;
  let hit = docCache.get(key);
  if (!hit) {
    hit = await processDoc(args);
    docCache.set(key, hit);
  }
  const out = structuredClone(hit);
  out.doc.locale = args.locale;
  out.doc.fallback = Boolean(args.fallbackFrom);
  return out;
}

// ---------- problems table ----------
function parseProblems() {
  const file = path.join(CONTENT, 'shared', 'problems.md');
  if (!fs.existsSync(file)) return [];
  const { body } = splitFrontmatter(readText(file));
  const tree = unified().use(remarkParse).use(remarkGfm).parse(body);
  const rows = [];
  visit(tree, 'table', (table) => {
    const [head, ...rest] = table.children;
    const cols = head.children.map((c) => mdToString(c).trim().toLowerCase());
    for (const r of rest) {
      const cells = r.children.map((c) => mdToString(c).trim());
      const o = Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? '']));
      rows.push({
        slug: o.slug, title: o.title, difficulty: o.difficulty, pattern: o.pattern,
        week: Number(o.week), day: o.day, video: o.video,
        url: `https://leetcode.com/problems/${o.slug}/`,
      });
    }
  });
  return rows;
}

// ---------- main build ----------
let warnings = [];

async function build() {
  const started = Date.now();
  warnings = [];
  const manifest = { generatedAt: new Date().toISOString(), locales: LOCALES, plan: null, docs: {}, translation: {} };
  const outTmp = OUT + '.tmp';
  fs.rmSync(outTmp, { recursive: true, force: true });
  fs.mkdirSync(outTmp, { recursive: true });

  const problems = parseProblems();
  writeJSON(path.join(outTmp, 'problems.json'), problems, true);
  const problemSlugs = new Set(problems.map((p) => p.slug));

  // Source docs (English) define the canonical list.
  const sourceDocs = {};
  for (const type of DOC_TYPES) {
    sourceDocs[type] = listFiles(path.join(CONTENT, SOURCE_LOCALE, type)).map((f) => f.replace(/\.md$/, ''));
  }

  for (const locale of LOCALES) {
    const index = {};
    const cards = [];
    manifest.translation[locale] = { missing: [], outdated: [] };

    const docsToBuild = [{ type: 'plan', slug: 'plan' }, ...DOC_TYPES.flatMap((type) => sourceDocs[type].map((slug) => ({ type, slug })))];

    for (const { type, slug } of docsToBuild) {
      const rel = type === 'plan' ? 'plan.md' : path.join(type, `${slug}.md`);
      const srcFile = path.join(CONTENT, SOURCE_LOCALE, rel);
      const locFile = path.join(CONTENT, locale, rel);
      const hasLocal = fs.existsSync(locFile);
      const file = hasLocal ? locFile : srcFile;
      const { doc, questions } = await processDocCached({ type, slug, locale, file, fallbackFrom: hasLocal ? null : SOURCE_LOCALE });

      if (locale !== SOURCE_LOCALE) {
        if (!hasLocal) manifest.translation[locale].missing.push(rel.replace(/\\/g, '/'));
        else {
          const srcHash = hash(readText(srcFile));
          const stamped = doc.meta.source_hash;
          doc.outdated = Boolean(stamped && stamped !== srcHash);
          if (!stamped || stamped !== srcHash) manifest.translation[locale].outdated.push(rel.replace(/\\/g, '/'));
        }
      }

      // Validate internal links
      for (const l of doc.links) {
        const ok =
          (l.scheme === 'lesson' && sourceDocs.lessons.includes(l.target)) ||
          (l.scheme === 'guide' && sourceDocs.guides.includes(l.target)) ||
          (l.scheme === 'pattern' && sourceDocs.dsa.includes(l.target)) ||
          (l.scheme === 'phase' && sourceDocs.phases.includes(`p${l.target}`)) ||
          (l.scheme === 'week' && sourceDocs.weeks.includes(`w${String(l.target).padStart(2, '0')}`)) ||
          (l.scheme === 'problem' && problemSlugs.has(l.target));
        if (!ok && locale === SOURCE_LOCALE) warnings.push(`${locale}/${type}/${slug}: broken link ${l.scheme}:${l.target}`);
      }

      if (type === 'plan') {
        writeJSON(path.join(outTmp, locale, 'plan.json'), doc);
        if (locale === SOURCE_LOCALE) manifest.plan = { start: String(doc.meta.start ?? ''), weeks: Number(doc.meta.weeks ?? 16) };
        index.plan = { title: doc.meta.title ?? 'Plan', fallback: doc.fallback, outdated: doc.outdated ?? false };
        continue;
      }

      writeJSON(path.join(outTmp, locale, type, `${slug}.json`), doc);
      const entry = {
        slug, title: doc.meta.title ?? slug, summary: doc.meta.summary ?? '',
        week: doc.meta.week ?? null, order: doc.meta.order ?? 0, minutes: doc.meta.minutes ?? null,
        tags: doc.meta.tags ?? [], videos: doc.videos.length, questions: doc.questionCount,
        tasks: doc.tasks.map((t) => t.id), fallback: doc.fallback, outdated: doc.outdated ?? false,
      };
      if (type === 'weeks') {
        Object.assign(entry, {
          week: Number(doc.meta.week), phase: Number(doc.meta.phase), start: String(doc.meta.start ?? ''),
          focus: doc.meta.focus ?? '', lessons: doc.meta.lessons ?? [],
          days: Object.fromEntries(doc.sections.filter((s) => s.key !== 'intro' && s.key !== 'other').map((s) => [s.key, { label: s.label, tasks: s.tasks, links: s.links }])),
        });
      }
      if (type === 'phases') Object.assign(entry, { phase: Number(doc.meta.phase ?? slug.replace('p', '')), weeks: doc.meta.weeks ?? [] });
      (index[type] ??= []).push(entry);

      for (const q of questions) {
        cards.push({ id: q.id, type, slug, title: entry.title, week: entry.week, q: q.q, a: q.a });
      }
    }

    for (const type of DOC_TYPES) {
      (index[type] ?? []).sort((a, b) => (a.week ?? 99) - (b.week ?? 99) || (a.order ?? 0) - (b.order ?? 0) || a.slug.localeCompare(b.slug));
    }
    manifest.docs[locale] = index;
    writeJSON(path.join(outTmp, locale, 'cards.json'), cards);
  }

  writeJSON(path.join(outTmp, 'manifest.json'), manifest, true);
  writeJSON(path.join(outTmp, 'version.json'), { version: hash(JSON.stringify(manifest) + Date.now()), builtAt: manifest.generatedAt });

  // Swap in at once so a running dev server never reads a half-written tree.
  // (On Windows a reader can briefly lock a file; fall back to copying over.)
  try {
    fs.rmSync(OUT, { recursive: true, force: true });
    fs.renameSync(outTmp, OUT);
  } catch {
    fs.cpSync(outTmp, OUT, { recursive: true, force: true });
    fs.rmSync(outTmp, { recursive: true, force: true });
  }

  const n = Object.values(manifest.docs[SOURCE_LOCALE]).reduce((s, v) => s + (Array.isArray(v) ? v.length : 1), 0);
  console.log(`[content] built ${n} docs x ${LOCALES.length} locales, ${problems.length} problems in ${Date.now() - started} ms`);
  for (const w of warnings) console.warn(`[content] warn ${w}`);
  const tr = manifest.translation.hi;
  if (tr && (tr.missing.length || tr.outdated.length)) {
    console.log(`[content] hi: ${tr.missing.length} not translated, ${tr.outdated.length} outdated (npm run i18n:status)`);
  }
}

async function main() {
  const watchOnly = process.argv.includes('--watch-only');
  if (!watchOnly) await build();
  if (!process.argv.includes('--watch') && !watchOnly) return;
  console.log('[content] watching content/ for changes…');
  let timer = null;
  let running = false;
  let again = false;
  const run = async () => {
    if (running) { again = true; return; }
    running = true;
    try { await build(); } catch (e) { console.error('[content] build failed:', e.message); }
    running = false;
    if (again) { again = false; run(); }
  };
  fs.watch(CONTENT, { recursive: true }, (_evt, file) => {
    if (file && !String(file).endsWith('.md')) return;
    clearTimeout(timer);
    timer = setTimeout(run, 250);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
