// Home page extras kept in sync by `node tools/build-blog.mjs`:
// - email, phone and LinkedIn under the portrait (the footer has every link);
// - the section headings ("Featured projects", "Latest writing") and the "see all" links with
//   how many projects and posts there are.

import fs from 'node:fs';
import path from 'node:path';
import { socialNav } from './footer.mjs';

const SOCIAL = /<!-- social:start -->[\s\S]*?<!-- social:end -->/;

export function syncHomeExtras(ROOT, postCount) {
  for (const [home, list, lang] of [['index.html', 'projects/index.html', 'en'], ['vi/index.html', 'vi/projects/index.html', 'vi']]) {
    const file = path.join(ROOT, home);
    let s = fs.readFileSync(file, 'utf8');
    const projects = (fs.readFileSync(path.join(ROOT, list), 'utf8').match(/<a class="project-card"/g) || []).length;
    const posts = postCount(lang);

    // Contact icons under the portrait.
    const nav = `<!-- social:start -->${socialNav(lang, 'portrait-social', ['email', 'phone', 'linkedin'])}<!-- social:end -->`;
    s = SOCIAL.test(s) ? s.replace(SOCIAL, nav) : s.replace(/(<figure class="portrait">[\s\S]*?<\/picture>)/, `$1${nav}`);

    // Headings carry no number; the "see all" links do. No ← → buttons beside them.
    const heads = lang === 'vi' ? ['Dự án nổi bật', 'Bài viết mới'] : ['Featured projects', 'Latest writing'];
    s = s.replace(/(<h2 id="projects-title">)[\s\S]*?<\/h2>/, `$1${heads[0]}</h2>`);
    s = s.replace(/(<h2 id="blog-home-title">)[\s\S]*?<\/h2>/, `$1${heads[1]}</h2>`);
    const count = n => ` <span class="see-all-count">${n}</span>`;
    const all = lang === 'vi' ? ['Tất cả dự án', 'Tất cả bài viết'] : ['All projects', 'All posts'];
    s = s.replace(/(<a class="see-all" href="projects\/">)[\s\S]*?(<\/a>)/, `$1${all[0]}${count(projects)} →$2`);
    s = s.replace(/(<a class="see-all" href="blog\/">)[\s\S]*?(<\/a>)/, `$1${all[1]}${count(posts)} →$2`);
    s = s.replace(/<div class="scroll-nav" data-scroll="[^"]*">[\s\S]*?<\/div>/g, '');
    fs.writeFileSync(file, s);
  }
}
