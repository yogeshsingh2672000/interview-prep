# Content authoring guide

The site is powered by **JSON** in `generated/`. That JSON is **compiled from the markdown files in `content/`** by `scripts/build-content.mjs`:

- The script runs automatically before `npm run dev` and `npm run build`, and watches `content/` while dev is running.
- **Never edit `generated/` by hand.** Edit the markdown; the JSON follows.
- The markdown and the JSON hold the same data. The markdown is for people and AI to read and edit; the JSON is for the site.

## Folder layout

```
content/
  en/                       English (the source language)
    plan.md                 Overview: diagnosis, rules, weekly rhythm (frontmatter: start date, weeks)
    phases/p0.md … p4.md    One intro per phase
    weeks/w01.md … w16.md   Week plans with daily checklists
    lessons/<slug>.md       Theory lessons
    dsa/<slug>.md           DSA pattern lessons (Python)
    guides/<slug>.md        Resume review, project defense, behavioral and so on
  hi/                       Hindi translations, same file names and structure
  shared/problems.md        DSA problem list (language-independent table)
```

If a Hindi file is missing, the site shows the English version with a "not translated yet" badge. If the English file changed after translation, the site flags the Hindi version as outdated, using `source_hash`. Run `npm run i18n:status` to list these.

## Frontmatter

Lessons (`lessons/*.md`) and DSA patterns (`dsa/*.md`):
```yaml
---
title: SQL Joins
summary: One sentence on what you'll be able to do after this lesson.
week: 2          # plan week this belongs to (DSA patterns: first week used)
order: 2         # order within the week (or within the DSA track)
minutes: 25      # honest reading time, excluding videos
tags: [sql, databases]
---
```

Weeks (`weeks/wNN.md`):
```yaml
---
week: 2
phase: 1
title: SQL I
start: 2026-12-14            # Monday
focus: All join types, GROUP BY/HAVING, subqueries, CTEs
lessons: [sql-foundations, sql-joins, sql-subqueries-ctes]
---
```

Hindi files also carry `source_hash: <hash>`. The `i18n:status --stamp` script writes it; don't write it by hand.

## Body syntax

Standard GitHub-flavoured markdown (headings, lists, tables, code fences), plus the extensions below.

### Headings
Use `##` for sections and `###` for subsections. Never use `#`, because the title comes from the frontmatter. Headings build the table of contents.

### Videos (embedded, so you never leave the site)
```
::video{id="zjkBMFhNj_g" title="Intro to Large Language Models — Andrej Karpathy"}
::video{id="zjkBMFhNj_g" title="Same video, starting at 5:00" start="300"}
```
`id` is the YouTube video id. **Every id must be verified** with
`curl -s "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<ID>&format=json"`,
which returns the real title and channel. Never guess an id.

### Callouts
```
:::tip[Optional title]
Text…
:::
```
Types:
- `note`: extra context
- `tip`: a useful shortcut or insight
- `warning`: a common mistake or trap
- `interview`: **how to say it in an interview**, as a model answer in first person
- `yourwork`: connects the concept to Yogesh's own projects (Tern, MeitY, Conciselabs, Friday, super-agent and so on)
- `example`: a worked example

Do **not** nest directives inside each other.

### Questions (these become flashcards on the Review page)
```
:::question[What is the difference between INNER JOIN and LEFT JOIN?]
The answer in markdown. Keep it to 2–6 sentences or a short list, as you'd say it out loud.
:::
```
Each lesson ends with a `## Check yourself` section of 6–10 questions. Questions may also appear inline.

### Diagrams
Use fenced ` ```mermaid ` blocks (`flowchart LR/TD` or `sequenceDiagram`). Keep them simple: quote any label with special characters, as in `A["Client (browser)"]`. No HTML inside labels.

### Code
Fenced blocks with a language: `python`, `sql`, `ts`, `js`, `bash`, `json`, `text`. All DSA code is **Python**.

### Internal links (they stay inside the site)
| Link | Goes to |
|---|---|
| `[text](lesson:sql-joins)` | a lesson |
| `[text](week:2)` | a week plan |
| `[text](guide:resume-review)` | a guide |
| `[text](pattern:two-pointers)` | a DSA pattern lesson |
| `[text](problem:two-sum)` | a DSA problem (LeetCode slug) |

External links are allowed **only** for LeetCode problems and things that truly can't be embedded. The rule is to never leave the site.

### Checklists (interactive and saved)
`- [ ] task text` renders as a checkbox. Progress is saved by **position**: in week files that's the day and its index; elsewhere it's the document and its index. Reordering tasks moves their saved ticks.

In week files, day sections **must** use these exact English headings, even in Hindi files (the site translates the labels):
`## Mon`, `## Tue`, `## Wed`, `## Thu`, `## Fri`, `## Sat`, `## Sun`, `## Done when`.
Text after `·` is a free label, e.g. `## Sat · Build`.

## Hindi translation rules
- Write in Hindi (Devanagari), but **keep technical terms in English** (JOIN, index, token, embedding, latency, OAuth, API…), the way Indian engineers actually talk.
- Translate prose, headings, callout titles, question text and answers, and the frontmatter `title`, `summary` and `focus`.
- **Never** translate code, SQL, mermaid diagrams, directive names (`:::tip`), attribute values (video ids), link targets (`lesson:…`), or the day headings in week files.
- Keep exactly the same structure: the same number of checkboxes and questions, in the same order.
