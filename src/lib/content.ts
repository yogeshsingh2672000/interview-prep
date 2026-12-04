import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import type { Card, Doc, DocType, Manifest, Problem, WeekDoc } from './types';

/**
 * The site reads only the JSON in generated/, which scripts/build-content.mjs compiles from content/*.md.
 * Reads are synchronous on purpose: with Cache Components, fs.readFileSync is a predictable value that
 * completes during prerender, so pages built from it stay static.
 */
const GEN = path.join(process.cwd(), 'generated');

function readJSON<T>(rel: string): T | null {
  const file = path.join(GEN, rel);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

export function getManifest(): Manifest {
  const m = readJSON<Manifest>('manifest.json');
  if (!m) throw new Error('generated/manifest.json is missing. Run `npm run content` first.');
  return m;
}

export function getIndex(locale: string) {
  const m = getManifest();
  return m.docs[locale] ?? m.docs.en;
}

export function getDoc(locale: string, type: Exclude<DocType, 'weeks'>, slug: string): Doc | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  return readJSON<Doc>(path.join(locale, type, `${slug}.json`));
}

export function getPlanDoc(locale: string): Doc | null {
  return readJSON<Doc>(path.join(locale, 'plan.json'));
}

export function getWeekDoc(locale: string, week: number): WeekDoc | null {
  if (!Number.isInteger(week) || week < 1 || week > 99) return null;
  return readJSON<WeekDoc>(path.join(locale, 'weeks', `w${String(week).padStart(2, '0')}.json`));
}

export function getProblems(): Problem[] {
  return readJSON<Problem[]>('problems.json') ?? [];
}

export function getProblemMap(): Map<string, Problem> {
  return new Map(getProblems().map((p) => [p.slug, p]));
}

export function getCards(locale: string): Card[] {
  return readJSON<Card[]>(path.join(locale, 'cards.json')) ?? [];
}

/** Language-independent card list (ids, week, source doc) for due counts. */
export function getCardIndex(): { id: string; week: number | null; slug: string; type: string }[] {
  return getCards('en').map(({ id, week, slug, type }) => ({ id, week, slug, type }));
}

export function getContentVersion(): string {
  return readJSON<{ version: string }>('version.json')?.version ?? '0';
}
