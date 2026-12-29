// Scroll and pointer motion. The page is complete without this file.
window.mfMotion = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const card = '[style*="border-radius: 22px"]';
  const later = el => el.getBoundingClientRect().top > innerHeight * 0.92;

  // Items rise in, one after another, the first time they are reached
  const seen = new IntersectionObserver(list => {
    let i = 0;
    for (const e of list) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      seen.unobserve(el);
      el.style.setProperty('--i', Math.min(i++, 7));
      el.classList.add('in');
      el.addEventListener('animationend', ev => { if (ev.target === el) el.classList.remove('rv', 'in'); });
      el.querySelectorAll('svg').forEach(s => {
        s.querySelectorAll('path,circle,rect').forEach(p => p.setAttribute('pathLength', 1));
        s.classList.add('dr');
        setTimeout(() => s.classList.remove('dr'), 2200);
      });
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('main>section:not(:first-child) :is(h2,p,li,form,.pt,.qa,' + card + ',[style*="border-top"])').forEach(el => {
    if (el.parentElement.closest(card + ',form,.pt,.qa,[style*="border-top"],section:last-child:not(:has(ul))') || !later(el)) return;
    el.classList.add('rv');
    seen.observe(el);
  });

  // The step line and the closing panel light up once
  const lit = new IntersectionObserver(list => list.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('lit'); lit.unobserve(e.target); }
  }), { threshold: 0.35 });
  const line = document.querySelector('#process [style*="grid"]');
  if (line) { [...line.children].forEach((c, n) => c.style.setProperty('--n', n)); line.classList.add('line'); lit.observe(line); }
  const partner = document.querySelector('.partner');
  if (partner && later(partner)) { partner.querySelectorAll('svg path').forEach((p, n) => p.style.setProperty('--p', n)); partner.classList.add('wait'); new IntersectionObserver((l, o) => { if (l[0].isIntersecting) { partner.classList.add('lit'); o.disconnect(); } }, { threshold: 0.2 }).observe(partner.querySelector('svg')); }
  const last = document.querySelector('main>section:last-child');
  if (last && (last.id === 'contact' || /#FFC21A/i.test(last.getAttribute('style')))) { last.firstElementChild.classList.add('panel'); lit.observe(last.firstElementChild); }
};
mfMotion();
// A soft light follows the pointer across cards
document.addEventListener('pointermove', e => {
  const c = e.pointerType === 'mouse' && e.target.closest('main [style*="border-radius: 22px"],.pick');
  if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', e.clientX - r.left + 'px');
  c.style.setProperty('--my', e.clientY - r.top + 'px');
}, { passive: true });
// Every enquiry is saved in Zoho CRM as a lead, then WhatsApp opens as well.
// The codes below only let the website add a lead. They come from Zoho CRM > Setup > Webforms > Website Enquiry.
const saveLead = ({ name, phone, business, need }) => {
  if (!/^(www\.)?meridianfilms\.co\.in$/.test(location.hostname)) return; // never from a test copy
  fetch('https://crm.zoho.in/crm/WebToLeadForm', {
    method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true,
    body: new URLSearchParams({
      xnQsjsdp: '5b456f007975dac0ad393201e813916d42dcf56997d421202d72a50a355ebb4a', zc_gad: '',
      xmIwtLD: 'f98ecce53889c9601b49e0adaa116fffe9bbfac746040ab5f95028950acfb97a4b06f5ad2dbe42a55b4602afb3202b30',
      actionType: 'TGVhZHM=', returnURL: 'https://meridianfilms.co.in/', aG9uZXlwb3Q: '',
      'Last Name': name.slice(0, 80), Company: (business || 'Not given').slice(0, 200), Mobile: phone.slice(0, 30),
      Description: `${need}\n\nSent from: ${location.pathname}`,
    }),
  }).catch(() => {});
};
const hello = d => `Hello Meridian Films, I am ${d.name}${d.business ? ' from ' + d.business : ''}. I need help with: ${d.need.replace(/\.$/, '')}.`;

// Enquiry form on the contact page
document.querySelector('#write')?.addEventListener('submit', e => {
  const f = e.target.elements, v = k => f[k].value.trim();
  const d = { name: v('cf-n'), phone: v('cf-p'), business: v('cf-b'), need: v('msg') };
  f.text.value = hello(d);
  saveLead(d);
});

// Enquiry card: slides in halfway down the page, and opens from the yellow button. Never blocks reading.
window.mfEnquiry = () => {
  document.querySelector('.enq')?.remove();
  if (document.querySelector('main form')) return; // the contact page already has a form
  // Closed: stays away for this visit. Sent: stays away for a week.
  const KEY = 'mf-enquiry-sent', SHUT = 'mf-enquiry-closed', WEEK = 6048e5, test = window.MF_PREVIEW;
  const keep = (store, k) => { try { window[store].setItem(k, Date.now()); } catch (e) {} };
  let quiet = false;
  try { quiet = !test && (!!sessionStorage.getItem(SHUT) || Date.now() - (+localStorage.getItem(KEY) || 0) < WEEK); } catch (e) {}
  const show = () => {
    const h = document.documentElement;
    if (scrollY / (h.scrollHeight - innerHeight) >= 0.4) open();
  };
  const open = () => {
    removeEventListener('scroll', show);
    if (document.querySelector('.enq')) return;
    const box = document.createElement('section');
    box.className = 'enq';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', 'enq-t');
    box.innerHTML = `<button type="button" class="x" aria-label="Close this form"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg></button>
<h2 id="enq-t">Want more enquiries?</h2>
<p>Tell us about your business. We reply on WhatsApp, {{days}}.</p>
<button type="button" class="open">Tell us what you need</button>
<form action="https://wa.me/{{whatsapp_digits}}" method="get" target="_blank">
<label for="enq-n">Your name</label><input id="enq-n" autocomplete="name" required>
<label for="enq-p">WhatsApp or phone number</label><input id="enq-p" type="tel" autocomplete="tel" pattern="[+0-9][0-9 \\-]{9,16}" title="Please enter your full number, at least 10 digits" required>
<label for="enq-b">Business name (optional)</label><input id="enq-b" autocomplete="organization">
<label for="enq-s">What do you need?</label><select id="enq-s"><option>Get found on Google (SEO)</option><option>Google and Meta ads</option><option>Social media</option><option>Video or ad film</option><option>Logo and branding</option><option>Not sure yet</option></select>
<input type="hidden" name="text"><button type="submit">Continue on WhatsApp</button>
<p class="pv">We save these details so we can reply. <a href="/privacy-policy/">Privacy policy</a></p></form>`;
    document.body.append(box);
    document.body.classList.add('enq-on');
    const close = () => { keep('sessionStorage', SHUT); box.remove(); document.body.classList.remove('enq-on'); };
    const form = box.querySelector('form'), v = id => box.querySelector(id).value.trim();
    box.querySelector('.x').onclick = close;
    box.querySelector('.open').onclick = () => { box.classList.add('full'); box.querySelector('#enq-n').focus(); };
    box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    form.addEventListener('submit', () => {
      const d = { name: v('#enq-n'), phone: v('#enq-p'), business: v('#enq-b'), need: v('#enq-s') };
      form.elements.text.value = hello(d);
      saveLead(d);
      keep('localStorage', KEY);
      setTimeout(close, 400);
    });
  };
  if (window.mfShow) removeEventListener('scroll', window.mfShow);
  window.mfShow = show;
  if (!quiet) addEventListener('scroll', show, { passive: true });
  const chat = document.querySelector('a.chat');
  if (chat) {
    chat.setAttribute('aria-label', 'Open the enquiry form');
    chat.onclick = e => { e.preventDefault(); open(); document.querySelector('.enq .open').click(); };
  }
};
mfEnquiry();


// Google Analytics. Runs only on the live website, after the page has loaded, so it does not slow it down.
if (/^(www\.)?meridianfilms\.co\.in$/.test(location.hostname)) {
  const GA = 'G-4MG1WKZ4Z5';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', GA);
  const load = () => {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA;
    document.head.append(s);
  };
  if (document.readyState === 'complete') load(); else addEventListener('load', load);

  // Count enquiries: WhatsApp, phone and email clicks, and sent forms. Nothing the visitor types is sent.
  const lead = method => gtag('event', 'generate_lead', { method });
  document.addEventListener('click', e => {
    if (e.defaultPrevented) return; // the yellow button opens the form instead
    const h = e.target.closest?.('a[href]')?.href || '';
    if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(h)) lead('whatsapp');
    else if (h.startsWith('tel:')) lead('phone');
    else if (h.startsWith('mailto:')) lead('email');
  });
  document.addEventListener('submit', e => { if (/^https:\/\/wa\.me\//.test(e.target.getAttribute('action') || '')) lead('form'); });
}
