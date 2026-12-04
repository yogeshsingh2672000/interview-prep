import type { Root } from 'hast';

export type DocType = 'lessons' | 'dsa' | 'guides' | 'phases' | 'weeks';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export const DAY_KEYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export interface TocItem { id: string; text: string; depth: 2 | 3 }
export interface LinkRef { scheme: string; target: string }

export interface IndexEntry {
  slug: string;
  title: string;
  summary: string;
  week: number | null;
  order: number;
  minutes: number | null;
  tags: string[];
  videos: number;
  questions: number;
  tasks: string[];
  fallback: boolean;
  outdated: boolean;
}

export interface WeekEntry extends IndexEntry {
  week: number;
  phase: number;
  start: string;
  focus: string;
  lessons: string[];
  days: Partial<Record<DayKey | 'done', { label: string; tasks: string[]; links: LinkRef[] }>>;
}

export interface PhaseEntry extends IndexEntry { phase: number; weeks: number[] }

export interface Manifest {
  generatedAt: string;
  locales: string[];
  plan: { start: string; weeks: number };
  docs: Record<string, {
    plan: { title: string; fallback: boolean; outdated: boolean };
    lessons: IndexEntry[];
    dsa: IndexEntry[];
    guides: IndexEntry[];
    phases: PhaseEntry[];
    weeks: WeekEntry[];
  }>;
  translation: Record<string, { missing: string[]; outdated: string[] }>;
}

export interface Doc {
  type: DocType | 'plan';
  slug: string;
  locale: string;
  meta: Record<string, unknown> & { title?: string; summary?: string; week?: number; minutes?: number };
  fallback: boolean;
  outdated?: boolean;
  toc: TocItem[];
  videos: { id: string; title: string }[];
  tasks: { id: string; section: string | null; text: string }[];
  questionCount: number;
  body: Root;
}

export interface WeekSection {
  key: DayKey | 'done' | 'intro' | 'other';
  label: string;
  heading: string;
  id: string;
  tasks: string[];
  links: LinkRef[];
  body: Root;
}

export interface WeekDoc extends Omit<Doc, 'body'> { sections: WeekSection[] }

export interface Problem {
  slug: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  pattern: string;
  week: number;
  day: DayKey | 'stretch';
  video: string;
  url: string;
}

export interface Card {
  id: string;
  type: DocType;
  slug: string;
  title: string;
  week: number | null;
  q: string;
  a: Root;
}
