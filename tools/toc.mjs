// "On this page": the one table of contents for project pages and blog posts.
// Built from the page's own <h2 id> headings by `node tools/build-blog.mjs`; never write one by hand.
//
// - Project page: lists the content sections after the first one ("At a glance"), skipping the
//   contact/link boxes at the end. It goes right after that first section. Shown when there are
//   at least PROJECT_MIN entries.
// - Blog post: lists the post's <h2>s, placed before the article body. Shown from POST_MIN.
// On wide screens (styles.css, >= 1200px) it becomes a sticky sidebar on the left that follows the
// reader and highlights the section being read; on smaller screens it is a box above the text.
// - A long heading can set a shorter label: <h2 id="x" data-toc="Short label">.

import fs from 'node:fs';
import path from 'node:path';

export const PROJECT_MIN = 6;
export const POST_MIN = 4;

const MARK = /<!-- toc:start -->[\s\S]*?<!-- toc:end -->\n?/g;
const strip = (h) => h.replace(/<a class="anchor"[^>]*>[\s\S]*?<\/a>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

function headings(html) {
  const out = [];
  for (const m of html.matchAll(/<h2 id="([^"]+)"([^>]*)>([\s\S]*?)<\/h2>/g)) {
    const short = m[2].match(/data-toc="([^"]*)"/)?.[1];
    out.push({ id: m[1], label: short ? unesc(short) : unesc(strip(m[3])) });
  }
  return out;
}

/** Runs in the browser: marks the link of the section being read. */
function follow() {
  if (document.readyState === 'loading') return document.addEventListener('DOMContentLoaded', follow);
  const links = [...document.querySelectorAll('.toc a[href^="#"]')];
  const targets = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
  if (!targets.length) return;
  const mark = () => {
    let cur = targets[0];
    for (const t of targets) if (t.getBoundingClientRect().top < 140) cur = t;
    for (const a of links) a.classList.toggle('active', a.getAttribute('href') === '#' + cur.id);
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}

function nav(items, lang) {
  const title = lang === 'vi' ? 'Trong trang này' : 'On this page';
  return `<!-- toc:start --><nav class="toc" aria-label="${title}"><p class="toc-title">${title}</p><ol>`
    + items.map((h) => `<li><a href="#${h.id}">${esc(h.label)}</a></li>`).join('')
    + `</ol></nav><script>(${follow.toString()})()</script><!-- toc:end -->\n`;
}

function projectPage(file, lang) {
  let s = fs.readFileSync(file, 'utf8').replace(MARK, '');
  const start = s.indexOf('<main');
  const end = s.indexOf('</main>');
  if (start < 0 || end < 0) return false;
  const main = s.slice(start, end);
  // Content sections: <section class="section ..."> but not the contact/link boxes.
  const sections = [...main.matchAll(/<section class="([^"]*)"[^>]*>([\s\S]*?)<\/section>/g)]
    .filter((m) => /\bsection\b/.test(m[1]) && !/\bcontact\b|\bproject-hero\b/.test(m[1]));
  if (!sections.length) { fs.writeFileSync(file, s); return false; }
  const items = sections.slice(1).flatMap((m) => headings(m[2]).slice(0, 1));
  if (items.length >= PROJECT_MIN) {
    const first = sections[0];
    const at = start + first.index + first[0].length;
    s = s.slice(0, at) + '\n' + nav(items, lang) + s.slice(at).replace(/^\n/, '');
  }
  fs.writeFileSync(file, s);
  return items.length >= PROJECT_MIN;
}

function postPage(file, lang) {
  let s = fs.readFileSync(file, 'utf8').replace(MARK, '');
  const open = s.indexOf('<div class="article-body">');
  if (open < 0) return false;
  const close = s.indexOf('</div>\n', open);
  const items = headings(s.slice(open, close));
  if (items.length >= POST_MIN) {
    // A sibling of the article body: a sidebar on wide screens, a box above the text otherwise.
    s = s.slice(0, open) + nav(items, lang) + s.slice(open);
  }
  fs.writeFileSync(file, s);
  return items.length >= POST_MIN;
}

/** Rebuilds the table of contents on every project page and blog post. Returns how many pages have one. */
export function syncToc(ROOT) {
  let n = 0;
  for (const lang of ['en', 'vi']) {
    const base = lang === 'vi' ? path.join(ROOT, 'vi') : ROOT;
    for (const [dir, fn] of [['projects', projectPage], ['blog', postPage]]) {
      const root = path.join(base, dir);
      if (!fs.existsSync(root)) continue;
      for (const d of fs.readdirSync(root, { withFileTypes: true })) {
        const file = path.join(root, d.name, 'index.html');
        if (d.isDirectory() && fs.existsSync(file) && fn(file, lang)) n++;
      }
    }
  }
  return n;
}
