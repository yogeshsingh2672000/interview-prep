# Prep OS

A personal website for a 16-week AI Engineer interview plan: daily checklists, full theory lessons with embedded videos, DSA practice with a timer and locked solution videos, spaced-repetition flashcards, a log and streaks. Dark theme, works on phone, tablet and desktop (installable as an app), in English and Hindi.

**Live:** https://interview-prep-five-psi.vercel.app/en (Hindi: [/hi](https://interview-prep-five-psi.vercel.app/hi))
**Source:** github.com/yogeshsingh2672000/interview-prep. Vercel deploys every push to `main`.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

`npm run dev` compiles the content, watches `content/` for changes, and runs Next.js. Edit a markdown file and the open page refreshes by itself.

## How content works: markdown in, JSON out

```
content/*.md  ──(scripts/build-content.mjs)──►  generated/*.json  ──►  the site
```

- **`content/`** is the source: readable markdown for you (and Claude) to edit. The syntax is in [`content/AUTHORING.md`](content/AUTHORING.md).
- **`generated/`** is the same data compiled to JSON. The site reads only this. It is rebuilt automatically before every `dev` and `build`, and on every save while dev runs, so the two can never drift. Never edit it by hand. It's git-ignored because it's always regenerated.

| You want to… | Edit |
|---|---|
| Change a day's tasks | `content/en/weeks/wNN.md` |
| Fix or extend a lesson | `content/en/lessons/<slug>.md` |
| Add a DSA problem | `content/shared/problems.md` (a table) |
| Change the plan overview or start date | `content/en/plan.md` (frontmatter `start`) |
| Change UI text | `messages/en.json`, `messages/hi.json` |

## Hindi

- Every page has a one-tap EN ⇄ हिं switch. The UI uses next-intl (`messages/*.json`).
- Content translations live in `content/hi/`, with the same file names as `content/en/`. A missing Hindi file falls back to English, with a notice.
- After changing an English file, its Hindi copy is flagged as outdated:

```bash
npm run i18n:status                 # what's missing or outdated
node scripts/i18n-check.mjs         # Hindi files keep the English structure (checklists, questions, code)
npm run i18n:stamp                  # after updating translations, mark them current
```

## Progress and sync

- Progress is saved to the browser instantly: ticks, lesson completion, problem status, notes, flashcards, logs and streaks.
- To sync phone and desktop, add a free Upstash Redis database. On Vercel: Storage → Upstash for Redis, then connect it to the project. This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Devices merge per item, so they never overwrite each other.
- Settings → Backup exports and imports your progress as a JSON file.

## Deploy (access from anywhere)

Deployed on Vercel at **https://interview-prep-five-psi.vercel.app**, from `github.com/yogeshsingh2672000/interview-prep` (branch `main`).

1. Keep the GitHub repo **private**.
2. The Vercel project uses the defaults; the build command is `npm run build`.
3. Environment variables (Vercel → Project → Settings → Environment Variables, then redeploy):
   - `SITE_PASSWORD`: **set this.** The guides contain your private resume review. Without it, anyone with the URL can read the site.
   - `AUTH_SECRET`: any random string (salts the login cookie).
   - `KV_REST_API_URL` and `KV_REST_API_TOKEN`: added by the Upstash integration, for sync.
4. On your phone, open the site and choose **Add to Home Screen**.

Every `git push` redeploys, so content edits go live automatically.

## Stack

Next.js 16 (App Router, Cache Components, Turbopack), React 19, Tailwind CSS 4, next-intl 4, unified/remark/rehype with Shiki for the content compiler, and Mermaid for diagrams (loaded only on pages that have them).
