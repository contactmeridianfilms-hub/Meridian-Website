// Turns content/ (edited in the dashboard) and src/ (the design) into the finished site in dist/.
// If something is wrong it stops with a clear message, and the live site stays as it was.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Marked } from 'marked';
import YAML from 'yaml';
import { sections } from './sections.mjs';

const ROOT = import.meta.dirname, OUT = path.join(ROOT, 'dist');
const SITE = 'https://meridianfilms.co.in';
const problems = [];
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const write = (f, t) => { const o = path.join(OUT, f); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, t); };
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (t, v) => t.replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in v)) throw new Error('Unknown marker ' + m); return v[k]; });
const jsonLd = o => JSON.stringify(o).replace(/</g, '\\u003c');

// ---------- contact details ----------
const c = JSON.parse(read('content/settings/contact.json'));
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
for (const [k, v] of Object.entries(c)) if (typeof v !== 'string' || !v.trim() || /[<>"\\]/.test(v)) problems.push(`Contact details: "${k}" is empty or has a character that is not allowed (< > " \\).`);
const digits = s => String(s).replace(/\D/g, '');
for (const k of ['phone', 'whatsapp']) if (!/^91\d{10}$/.test(digits(c[k]))) problems.push(`Contact details: ${k} must be +91 and 10 digits.`);
for (const k of ['opens', 'closes']) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c[k])) problems.push(`Contact details: ${k} must look like 10:00 or 18:00.`);
for (const k of ['map_link', 'instagram', 'linkedin']) if (!/^https:\/\//.test(c[k])) problems.push(`Contact details: ${k} must start with https://`);
const a = WEEK.indexOf(c.first_day), b = WEEK.indexOf(c.last_day);
if (a < 0 || b < a) problems.push('Contact details: check the first and last working day.');
const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };

// ---------- blog posts ----------
const DRAW = JSON.parse(read('src/drawings.json'));
const marked = new Marked({
  gfm: true,
  renderer: {
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (/^\s*(javascript|data|vbscript):/i.test(href)) return text;
      if (/^https:\/\/wa\.me\/\d+\/?$/.test(href)) href = 'https://wa.me/' + digits(c.whatsapp); // always the current number
      const own = href.startsWith(SITE) ? href.slice(SITE.length) || '/' : href;
      const out = /^https?:/i.test(own) && !/^https:\/\/wa\.me\//.test(own);
      return `<a ${out ? 'class="ext" ' : ''}href="${esc(own)}"${title ? ` title="${esc(title)}"` : ''}${out ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
    },
    image({ href, text }) { return `<img src="${esc(href)}" alt="${esc(text)}" loading="lazy">`; },
  },
});
// One main heading per page: a "# Heading" typed in an article becomes a section heading
marked.use({ walkTokens(t) { if (t.type === 'heading' && t.depth === 1) t.depth = 2; } });

const posts = [];
for (const f of walk(path.join(ROOT, 'content/blog')).filter(f => f.endsWith('.md'))) {
  const slug = path.basename(f, '.md'), raw = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) { problems.push(`Article ${slug}: the file could not be read.`); continue; }
  const p = YAML.parse(m[1]) ?? {};
  if (p.draft) continue;
  const day = v => v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10);
  p.slug = slug; p.date = day(p.date); p.updated = p.updated ? day(p.updated) : p.date;
  const bad = t => problems.push(`Article "${p.title || slug}": ${t}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) bad('the web address may only have small letters, numbers and dashes.');
  if (!p.title) bad('the title is missing.');
  if (!p.summary) bad('the short summary is missing.');
  if (!/^\d{4}-\d\d-\d\d$/.test(p.date) || Number.isNaN(Date.parse(p.date))) { bad('the date is missing.'); continue; }
  if (p.updated < p.date) p.updated = p.date;
  if (!m[2].trim()) bad('the article has no text.');
  if (p.photo && !fs.existsSync(path.join(ROOT, 'src', decodeURI(p.photo)))) bad('the cover photo was not found.');
  p.category ||= 'Marketing';
  p.seo_title ||= `${p.title} | Meridian Films`;
  p.seo_description ||= p.summary;
  p.short_name ||= p.title;
  p.cta_heading ||= 'Want help with this?';
  p.cta_text ||= 'Send us a message on WhatsApp. We will tell you where to start.';
  p.body = marked.parse(m[2]).replace(/<table>/g, '<div class="tb"><table>').replace(/<\/table>/g, '</table></div>').trim();
  p.mins = Math.max(2, Math.round(p.body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length / 200));
  posts.push(p);
}
if (problems.length) { console.error('\nThe site was NOT updated. Please fix:\n - ' + problems.join('\n - ') + '\n'); process.exit(1); }
posts.sort((x, y) => y.date.localeCompare(x.date) || x.slug.localeCompare(y.slug));

// ---------- page parts ----------
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const ORG = { '@type': 'Organization', '@id': SITE + '/#business', name: 'Meridian Films', url: SITE + '/' };
const PUB = { '@type': 'Organization', '@id': SITE + '/#business', name: 'Meridian Films', logo: { '@type': 'ImageObject', url: SITE + '/assets/logo-icon.png' } };
const crumbs = (...x) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: x.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
const cover = p => p.photo ? `<img class="cv" src="${esc(p.photo)}" alt="" loading="lazy">` : DRAW[p.drawing] ?? DRAW.Checklist;
const card = (p, h = 'h2') => `<div style="border: 1px solid #DDDEE3; border-radius: 22px; padding: 0 0 26px; display: flex; flex-direction: column; gap: 14px" class="bc">${cover(p)}<div class="bm">${esc(p.category)}<span>${p.mins} min read</span></div><${h} style="margin: 0; font-size: 24px; line-height: 1.35">${esc(p.title)}</${h}><p style="margin: 0; font-size: 17px; line-height: 1.6">${esc(p.summary)}</p><a href="/blog/${p.slug}/" aria-label="Read: ${esc(p.title)}" style="margin-top: auto; display: inline-flex; align-items: center; min-height: 44px; font-size: 17px; font-weight: 700; color: #0E0E10">Read article</a></div>`;
const cards = (list, h, head = '') => `<section style="background: #FFFFFF; color: #0E0E10"><div style="max-width: 1200px; margin: 0 auto; box-sizing: border-box; width: 100%; padding: clamp(56px, 7vw, 92px) clamp(20px, 4vw, 40px); display: flex; flex-direction: column; gap: 32px">${head}<div class="bg" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px">${list.map(p => card(p, h)).join('')}</div></div></section>`;
const heading = t => esc(t).replace('Palakkad', '<span style="color: #FFC21A">Palakkad</span>');

const version = crypto.createHash('sha1').update(read('src/pages/assets/site.css')).update(read('src/pages/assets/site.js')).update(JSON.stringify(c)).digest('hex').slice(0, 8);
const vars = {
  phone: esc(c.phone), phone_plain: '+' + digits(c.phone), whatsapp: esc(c.whatsapp), whatsapp_digits: digits(c.whatsapp), email: esc(c.email),
  address: esc(c.address), address_short: esc(c.address_short), pincode: esc(c.pincode), map_link: esc(c.map_link), instagram: esc(c.instagram), linkedin: esc(c.linkedin),
  days: a === b ? c.first_day : `${c.first_day} to ${c.last_day}`, days_json: JSON.stringify(WEEK.slice(a, b + 1)), opens: c.opens, closes: c.closes, hours: `${clock(c.opens)} to ${clock(c.closes)}`, version,
};
Object.assign(vars, sections({ ROOT, read, esc, marked, vars, problems }));
if (problems.length) { console.error('\nThe site was NOT updated. Please fix:\n - ' + problems.join('\n - ') + '\n'); process.exit(1); }
const layout = read('src/blog-layout.html');
const page = v => fill(layout, { ...vars, image: SITE + '/assets/share.png', byline: '', nav_current: '', ...v });

// ---------- write the site ----------
fs.rmSync(OUT, { recursive: true, force: true });
const pagesDir = path.join(ROOT, 'src/pages'), urls = [];
for (const f of walk(pagesDir)) {
  const rel = path.relative(pagesDir, f).split(path.sep).join('/');
  if (/\.(html|js)$/.test(rel)) {
    const t = rel.endsWith('.js') ? fs.readFileSync(f, 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m) : fill(fs.readFileSync(f, 'utf8'), vars);
    write(rel, t);
    if (rel.endsWith('index.html') && !/noindex|http-equiv="refresh"/i.test(t)) urls.push(['/' + rel.replace(/index\.html$/, '')]);
  } else { const o = path.join(OUT, rel); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.copyFileSync(f, o); }
}
if (fs.existsSync(path.join(ROOT, 'src/uploads'))) fs.cpSync(path.join(ROOT, 'src/uploads'), path.join(OUT, 'uploads'), { recursive: true, filter: s => !s.endsWith('.gitkeep') });

for (const p of posts) {
  const u = `/blog/${p.slug}/`, image = p.photo ? SITE + encodeURI(decodeURI(p.photo)) : SITE + '/assets/share.png';
  const next = posts.filter(q => q !== p).sort((x, y) => (x.category !== p.category) - (y.category !== p.category)).slice(0, 3);
  const upd = p.updated > p.date ? `<span>Updated <time datetime="${p.updated}">${nice(p.updated)}</time></span>` : '';
  write(u.slice(1) + 'index.html', page({
    title: esc(p.seo_title), description: esc(p.seo_description), og_type: 'article', url: SITE + u, image,
    heading: heading(p.title), summary: esc(p.summary), cta_heading: esc(p.cta_heading), cta_text: esc(p.cta_text),
    byline: `<div class="by"><a href="/blog/">Blog</a><span>${esc(p.category)}</span><time datetime="${p.date}">${nice(p.date)}</time>${upd}<span>${p.mins} min read</span></div>`,
    schema: jsonLd([{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.seo_description, mainEntityOfPage: SITE + u, image, datePublished: p.date, dateModified: p.updated, inLanguage: 'en-IN', articleSection: p.category, author: ORG, publisher: PUB, isPartOf: { '@type': 'Blog', '@id': SITE + '/blog/#blog', name: 'Meridian Films blog' } }, crumbs(['Home', '/'], ['Blog', '/blog/'], [p.short_name, u])]),
    main: `<section class="read" style="background: #FFFFFF; color: #0E0E10"><div class="prose">${p.body}</div></section>` + (next.length ? cards(next, 'h3', '<h2 style="margin: 0">Read next</h2>') : ''),
  }));
  urls.push([u, p.updated]);
}
const blogDesc = 'Practical digital marketing advice for businesses in Palakkad: Google Maps, SEO, festival campaigns, clinic marketing and direct bookings.';
write('blog/index.html', page({
  title: 'Digital Marketing Blog for Palakkad Businesses | Meridian Films', description: blogDesc, og_type: 'website', url: SITE + '/blog/', nav_current: ' aria-current="page"',
  heading: heading('Digital marketing blog for Palakkad businesses'), summary: 'Practical advice you can use yourself, in simple words.',
  cta_heading: 'Have a question we have not covered?', cta_text: 'Ask us on WhatsApp and we will answer in simple words.',
  schema: jsonLd([{ '@context': 'https://schema.org', '@type': 'Blog', '@id': SITE + '/blog/#blog', name: 'Meridian Films blog', description: blogDesc, url: SITE + '/blog/', inLanguage: 'en-IN', publisher: PUB, blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}/`, datePublished: p.date })) }, crumbs(['Home', '/'], ['Blog', '/blog/'])]),
  main: cards(posts, 'h2'),
}));
urls.push(['/blog/', posts.map(p => p.updated).sort().at(-1)]);

// Privacy policy: the words are in content/pages/privacy-policy.md
const privacyDesc = 'How Meridian Films collects, uses and protects your information when you visit our website or contact us, and the choices you have.';
write('privacy-policy/index.html', page({
  title: 'Privacy Policy | Meridian Films', description: privacyDesc, og_type: 'website', url: SITE + '/privacy-policy/',
  heading: 'Privacy policy', summary: 'What we collect, why we collect it, and the choices you have.',
  cta_heading: 'Have a question about your information?', cta_text: 'Ask us on WhatsApp and we will explain it in simple words.',
  schema: jsonLd([{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Privacy Policy', description: privacyDesc, url: SITE + '/privacy-policy/', inLanguage: 'en-IN', publisher: PUB }, crumbs(['Home', '/'], ['Privacy policy', '/privacy-policy/'])]),
  main: `<section class="read" style="background: #FFFFFF; color: #0E0E10"><div class="prose">${marked.parse(fill(read('content/pages/privacy-policy.md'), vars), { breaks: true }).trim()}</div></section>`,
}).replace(/(<a href="\/blog\/" style="[^"]*color: )#FFC21A/, '$1#FFFFFF'));
urls.push(['/privacy-policy/']);
urls.sort((x, y) => x[0].localeCompare(y[0]));
write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(([u, d]) => `<url><loc>${SITE}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n');

// Every footer links to the privacy policy
const COPY = '© 2026 Meridian Films, Palakkad, Kerala';
for (const f of walk(OUT).filter(f => f.endsWith('.html'))) {
  const t = fs.readFileSync(f, 'utf8');
  if (t.includes(COPY + '</div>')) fs.writeFileSync(f, t.replace(COPY + '</div>', '<span style="margin-right: 16px">' + COPY + '</span><a href="/privacy-policy/" style="display: inline-flex; align-items: center; min-height: 44px; color: #B9BBC4">Privacy policy</a></div>'));
}

// ---------- dashboard ----------
fs.cpSync(path.join(ROOT, 'src/admin'), path.join(OUT, 'admin'), { recursive: true });
fs.cpSync(path.join(ROOT, 'node_modules/@sveltia/cms/dist'), path.join(OUT, 'admin/app'), { recursive: true, filter: s => !/\.(map|mjs)$/.test(s) });

// ---------- final check: every internal link must work ----------
const redirects = new Set(read('src/pages/_redirects').split('\n').map(l => l.split(' ')[0]));
for (const f of walk(OUT).filter(f => f.endsWith('.html') && !f.includes(path.join('dist', 'admin'))))
  for (const [, h] of fs.readFileSync(f, 'utf8').matchAll(/(?:href|src)="(\/(?!\/)[^"#?]*)/g)) {
    const t = path.join(OUT, decodeURI(h));
    if (!redirects.has(h) && !fs.existsSync(h.endsWith('/') ? path.join(t, 'index.html') : t) && !fs.existsSync(path.join(t, 'index.html'))) problems.push(`${path.relative(OUT, f)} links to ${h}, which does not exist.`);
  }
if (problems.length) { fs.rmSync(OUT, { recursive: true, force: true }); console.error('\nThe site was NOT updated. Please fix:\n - ' + [...new Set(problems)].join('\n - ') + '\n'); process.exit(1); }
console.log(`Site ready: ${urls.length} pages, ${posts.length} articles.`);
