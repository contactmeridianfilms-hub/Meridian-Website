// FAQs, client logos, results and reviews. All are edited in the dashboard.
// Logos, results and reviews appear on the homepage only when there is something to show.
import fs from 'node:fs';
import path from 'node:path';

export function sections({ ROOT, read, esc, marked, vars, problems }) {
  const load = f => JSON.parse(read(f));
  const plain = h => h.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,?!])/g, '$1').trim();
  const out = {};

  // ---------- FAQs: one file per page ----------
  for (const f of fs.readdirSync(path.join(ROOT, 'content/faqs')).filter(f => f.endsWith('.json'))) {
    const key = f.replace('.json', ''), items = load('content/faqs/' + f).items ?? [];
    const bad = t => problems.push(`FAQs (${key}): ${t}`);
    if (!items.length) bad('keep at least one question.');
    const done = items.map(({ question, answer }, i) => {
      if (!question?.trim() || !answer?.trim()) { bad(`question ${i + 1} needs both a question and an answer.`); return { q: '', a: '' }; }
      const a = marked.parse(answer).trim().replace(/\{\{(\w+)\}\}/g, (m, k) => { if (k in vars) return vars[k]; bad(`${m} in "${question}" is not a known shortcut.`); return ''; });
      return { q: question.trim(), a };
    });
    out['faq_' + key] = done.map(({ q, a }, i) => `<details class="qa"${i ? '' : ' open'}><summary><h3>${esc(q)}</h3></summary>${a}</details>`).join('');
    out['faq_schema_' + key] = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: done.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) }).replace(/</g, '\\u003c');
  }

  // ---------- homepage: logos, results, reviews ----------
  const need = (what, list, keys) => list.forEach((x, i) => { for (const [k, label] of keys) if (!String(x[k] ?? '').trim()) problems.push(`${what} ${i + 1}: the ${label} is missing.`); });
  const web = (what, u) => { if (u && !/^https:\/\/[^\s]+$/.test(u)) problems.push(`${what}: the link must start with https://`); };
  const wrap = (id, title, intro, body) => `<section id="${id}" class="proof" style="background: #FFFFFF; color: #0E0E10"><div class="in4"><h2>${title}</h2>${intro ? `<p>${intro}</p>` : ''}${body}</div></section>`;
  const card = inner => `<div style="border-radius: 22px" class="pf">${inner}</div>`;

  const clients = load('content/home/clients.json').items ?? [];
  need('Client logo', clients, [['name', 'client name'], ['logo', 'logo picture']]);
  for (const x of clients) if (x.logo && !fs.existsSync(path.join(ROOT, 'src', decodeURI(x.logo)))) problems.push(`Client logo "${x.name}": the picture was not found.`);
  out.clients = clients.length ? wrap('clients', 'Businesses we work with', '', `<ul class="lgs">${clients.map(x => `<li><img src="${esc(x.logo)}" alt="${esc(x.name)}" loading="lazy"></li>`).join('')}</ul>`) : '';

  const results = load('content/home/results.json').items ?? [];
  need('Result', results, [['number', 'main number'], ['label', 'line under the number'], ['client', 'client name']]);
  out.results = results.length ? wrap('results', 'Results for our clients', '', `<div class="pg">${results.map(x => card(`<h3><b>${esc(x.number)}</b>${esc(x.label)}</h3>${x.story ? `<p>${esc(x.story)}</p>` : ''}<div class="who"><strong>${esc(x.client)}</strong>${[x.service, x.period].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('')}</div>`)).join('')}</div>`) : '';

  const reviews = load('content/home/reviews.json').items ?? [];
  need('Review', reviews, [['text', 'review text'], ['name', 'customer name']]);
  const star = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z"/></svg>';
  out.reviews = reviews.length ? wrap('reviews', 'What our clients say', '', `<div class="pg">${reviews.map(x => {
    const n = Math.min(5, Math.max(0, parseInt(x.stars, 10) || 0));
    web(`Review by ${x.name}`, x.link);
    return card(`${n ? `<div class="st" role="img" aria-label="${n} out of 5 stars">${star.repeat(n)}</div>` : ''}<p>${esc(String(x.text ?? '').trim()).replace(/\n+/g, '<br>')}</p><div class="who"><strong>${esc(x.name)}</strong>${x.business ? `<span>${esc(x.business)}</span>` : ''}${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">Read the original review</a>` : ''}</div>`);
  }).join('')}</div>`) : '';
  return out;
}
