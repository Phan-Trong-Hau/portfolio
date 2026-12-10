# Writing project pages and blog posts

Every project page and blog post follows one shared structure, so readers always find things in the same place. Some sections only exist when they apply, but the ones that exist come in this order, with these names. Read this before writing or rewriting a page. Build and publish steps are in `README.md`.

## Project pages (`projects/<slug>/index.html` and `vi/projects/<slug>/index.html`)

Start from an existing page with the same markup (for a long page, `projects/llm-gateway/`; for a short one, `projects/linux-nitrosense/`). Keep the `<!-- seo -->`, topnav and footer markers: `node tools/build-blog.mjs` fills them.

### Section order

| # | Section (EN / VI heading) | When |
|---|---|---|
| 1 | **Hero**: label (`TYPE · YEAR`), `<h1>`, one-sentence description (same text as the meta description), stack chips, links (source, live site) | always |
| 2 | **Cover**: `<figure class="shot">` with `<img class="cover">` | always |
| 3 | **Opening section**, one of: **At a glance / Tóm tắt nhanh** (2–4 sentences, plus stat cards when there are numbers); **About / Giới thiệu** for a short company or freelance page; **Why I built it / Vì sao mình làm** for a short personal page | always |
| 5 | Context: **Why I built it / Vì sao mình làm** or **The problem … / Bài toán …** | when not already the opening section |
| 6 | **What it does / Có gì** | always |
| 7 | **How it works / Cách hoạt động** or **Architecture / Kiến trúc** (diagram first, explanation below it), then **Life of a request / Một request đi qua những gì** if it helps | always |
| 8 | **Demo** or **Screenshots / Ảnh chụp** | when there are images beyond the cover |
| 9 | **Deep dive: X / Đào sâu: X**, one section each | optional, for technical projects |
| 10 | **Results / Kết quả**: a table with a "what it means" column | when there are measured numbers |
| 11 | **What didn't work / Những gì chưa đạt** | encouraged; required when the repo records negative results |
| 12 | **Design decisions / Các quyết định thiết kế**: table decision / why / trade-off | optional |
| 13 | **How I tested it / Cách mình kiểm thử** | optional |
| 14 | **What I'd do differently / Nếu làm lại** or **What I learned / Điều mình học được** | optional |
| 15 | **Run it yourself / Tự chạy thử**, **Try it / Dùng thử** or **See it live / Xem trực tiếp** | when there is code to run or a live site |
| 16 | Link box: `<section class="contact section">` (GitHub, live site) | when there is a public link |

The "Want to talk?" form comes from the footer; don't add one.

### Markup rules

- Each section: `<section class="section" aria-labelledby="x-title"><div class="section-heading"><h2 id="x-title">…</h2></div>…</section>`. Every `<h2>` gets an `id` so sections can be linked.
- Text goes in `.prose`, `.tech-list`, `.feature-grid`, `.steps` or `.note-box`. The shared CSS puts these in the centered 860px reading column (18px, justified on wide screens). Don't add page CSS that changes width, font size or alignment.
- Images, tables and diagrams stay full width. Figures: `<figure class="shot">` + `<figcaption>`; the caption follows the reading column. Every image opens in the shared preview (`tools/lightbox.mjs`), so don't wrap images in links to the image file.
- Diagrams: inline SVG, light theme, laid out **horizontally** on desktop with the explanation below it; add a vertical variant for phones when the smallest text would render under 12px at 390px width.
- Images: light backgrounds (no dark covers), `-1000.webp` and `-2000.webp` pairs, alt text on every image. A screenshot of a dark app is fine; annotate the important numbers. The VI page uses images with Vietnamese labels (`-vi-` files) when the image contains text.
- Page-local `<style>` only for things specific to that page (a diagram's layout). No colors for shared components or layout overrides.

### Content rules

- Every fact and number comes from the project's repo (README, docs, results). No invented numbers; say how and where something was measured. Say when data is synthetic or a result is from one run.
- Keep negative results; they make the page credible.
- First person (I / mình). Plain, concrete sentences; explain jargon once, the first time it appears. No marketing words.
- VI is natural Vietnamese written for Vietnamese readers, not a word-for-word translation. Keep the same sections and order in both languages.
- Adding a project: card on `projects/index.html` and `vi/projects/index.html` (inside `<div class="project-list">`, not above it), and `FEATURED` / `HIGHLIGHT_PROJECTS` if it belongs on the home page or in the highlight.

## Blog posts (`content/blog/<slug>/vi.md` and `en.md`)

Copy `content/blog/_template/`. Structure:

1. Front matter: `title`, `date`, `description` (one sentence), `tags`, `cover` (16:9, light), `draft` while writing.
2. An opening paragraph (no heading): the situation and the question the post answers.
3. Sections as `##` headings, in the order the argument needs. `###` for sub-points only.
4. A closing section (**Wrapping up / Kết lại**, or similar): the takeaway in a few sentences.

Images: `![alt](file.webp "caption")` in the post folder, light backgrounds.

## No source code on pages

Project pages and blog posts don't show source code: no code blocks or code snippets. Explain mechanisms in plain words, diagrams, tables and screenshots. Inline names (a file, a setting, a topic name) in `<code>` are fine.

## Table of contents

Pages have no table of contents (the owner removed it). Don't add one, by hand or in a tool.

## Before calling a page done

1. `node tools/build-blog.mjs` (without `--drafts` before committing).
2. Open the page in both languages at 1280px and 390px wide: no horizontal scroll, no broken images, diagrams readable on a phone.
3. Re-read the numbers against the repo once.

## Publishing

Work on `main` and push straight to production; the owner reviews on the live site. Don't create draft branches, preview deployments or pull requests for content changes.

- When a change is done and checked, commit and push it right away, in the same turn. Don't leave finished work uncommitted or wait to be asked. Subagents that edit this repo must commit and push their own finished work too (only their own files; never commit someone else's unrelated changes).
- Every page in this repo is regenerated by `node tools/build-blog.mjs`. Change the source, not the generated output, or the next build overwrites it:
  - Featured projects on the home page: `FEATURED` in `tools/projects.mjs`.
  - Projects in the highlight on the projects page: `HIGHLIGHT_PROJECTS` in `tools/highlight.mjs`.
  - SEO, top nav and footer: `tools/seo.mjs`, `tools/topnav.mjs`, `tools/footer.mjs`.
  After every build, check `git diff` for changes you didn't intend (for example a featured card reverting).
