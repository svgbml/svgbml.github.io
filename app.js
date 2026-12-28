'use strict';
const VERSION = '1.1.0'; // same as version.json
const FILES = ['./', 'app.js', 'portal.js', 'text.js', 'style.css']; // what an update fetches again
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const recall = (k) => { try { return JSON.parse(localStorage.getItem(`tool-portal:${k}`)); } catch { return null; } };
const remember = (k, v) => { try { localStorage.setItem(`tool-portal:${k}`, JSON.stringify(v)); } catch { /* not remembered */ } };

let lang = ['nl', 'en'].includes(recall('lang')) ? recall('lang') : navigator.language.startsWith('nl') ? 'nl' : 'en';
let pins = new Set(Array.isArray(recall('pins')) ? recall('pins') : []);
let data = null, live = null, tools = [], group = '', newer = '', silent = false, problem = '';
let news; // undefined: still loading, null: not available
let seen = recall('seen'), marked = seen; // date of the newest release seen; marked keeps the marks while you look
const inNews = () => location.hash === '#nieuw';
const t = (key, vars = {}) => TEXT[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const nameOf = (x) => inLang(x.name, lang);

const howText = (x) => {
  const m = x.main;
  if (x.missing) return t('missing');
  if (m.kind === 'open') return t('web');
  if (m.kind === 'code') return t('source');
  return [m.system === 'html' ? t('html') : m.system ? t('on', { s: m.system }) : '', m.version && t('version', { v: m.version })].filter(Boolean).join(', ');
};
const linkText = (l) => (l.kind === 'download' ? l.system && l.system !== 'html' ? l.system : t('download') : t(l.kind));

function row(x) {
  const name = nameOf(x), on = pins.has(x.repo);
  const star = el('button', { type: 'button', className: 'star', textContent: on ? '★' : '☆' });
  star.setAttribute('aria-pressed', on);
  star.setAttribute('aria-label', t(on ? 'unpin' : 'pin', { n: name }));
  star.dataset.pin = x.repo;
  const main = el('a', { href: x.main.url, className: x.main.kind === 'code' ? 'main plain' : 'main', textContent: x.main.kind === 'code' ? t('codeMain') : t(x.main.kind) });
  main.setAttribute('aria-label', `${main.textContent}: ${name}`);
  const more = x.more.map((l) => { const a = el('a', { href: l.url, textContent: linkText(l) }); a.setAttribute('aria-label', `${a.textContent}: ${name}`); return a; });
  const li = el('li', { className: 'tool' }, star,
    el('div', {}, el('h3', { textContent: name }), el('p', { textContent: x[lang] || t('noText') }), el('p', { className: 'how', textContent: howText(x) })),
    el('div', { className: 'go' }, main, ...(more.length ? [el('div', { className: 'more' }, ...more)] : [])));
  li.dataset.repo = x.repo;
  return li;
}
const block = (title, list, make = row) => el('section', { className: 'group' }, el('h2', { textContent: title }), el('ul', {}, ...list.map(make)));

function newsRow(n) {
  const name = nameOf(n.tool), m = n.tool.main;
  const lines = n.lines.length ? n.lines : [n.first ? `${t('first')} ${n.tool[lang] || ''}`.trim() : t('plain')];
  const main = el('a', { href: m.url, className: m.kind === 'code' ? 'main plain' : 'main', textContent: m.kind === 'code' ? t('codeMain') : t(m.kind) });
  const read = el('a', { href: n.url, textContent: t(n.more ? 'read' : 'release') });
  for (const a of [main, read]) a.setAttribute('aria-label', `${a.textContent}: ${name}`);
  const li = el('li', { className: 'tool release' },
    el('div', {}, el('h3', {}, name, ' ', el('span', { className: 'version', textContent: n.version }), ...(marked && n.date > marked ? [' ', el('span', { className: 'badge', textContent: t('badge') })] : [])),
      lines.length > 1 ? el('ul', { className: 'notes' }, ...lines.map((s) => el('li', { textContent: s }))) : el('p', { textContent: lines[0] })),
    el('div', { className: 'go' }, main, el('div', { className: 'more' }, read)));
  li.dataset.repo = n.repo;
  return li;
}
const locale = () => (lang === 'nl' ? 'nl-NL' : 'en-GB');
function dayName(date) {
  const now = new Date(), at = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), days = Math.round((at(now) - at(date)) / 864e5);
  return days === 0 ? t('today') : days === 1 ? t('yesterday')
    : date.toLocaleDateString(locale(), { day: 'numeric', month: 'long', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}
function newsBlocks(items) {
  const days = new Map();
  for (const n of items) { const d = dayName(new Date(n.date)); days.set(d, [...(days.get(d) || []), n]); }
  return [...days].map(([d, l]) => block(d, l, newsRow));
}

function drawGel(shown) {
  const on = new Set(shown.map((x) => x.repo));
  const ordered = data.groups.flatMap((g) => tools.filter((x) => x.group === g.id));
  // Lanes are kept between draws, so that they fade instead of jump.
  const have = new Map([...$('gel').children].map((e) => [e.dataset.repo, e]));
  const lanes = ordered.map((x) => {
    const e = have.get(x.repo) || el('div', { className: 'lane' }, ...bandsOf(inLang(x.name, 'en')).map((b) => {
      const i = el('i'); i.style.top = `calc(16px + (100% - 32px) * ${b.at.toFixed(3)})`; i.style.height = `${2 + b.n * 2}px`; i.style.opacity = Math.min(1, 0.45 + b.n * 0.2); return i;
    }));
    e.dataset.repo = x.repo; e.title = nameOf(x);
    e.classList.toggle('off', !on.has(x.repo));
    return e;
  });
  if (lanes.length !== have.size || lanes.some((e, i) => $('gel').children[i] !== e)) $('gel').replaceChildren(...lanes);
}

let first = null; // what Enter opens
function draw() {
  document.documentElement.lang = lang;
  document.title = t('title');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  $('lang').textContent = t('other'); $('lang').lang = lang === 'nl' ? 'en' : 'nl';
  $('q').placeholder = t('hint');
  $('groups').setAttribute('aria-label', t('groups'));
  $('update').hidden = !newer; $('update').textContent = t('update', { v: newer });
  $('aboutList').replaceChildren(...TEXT[lang].aboutList.map((s) => el('li', { textContent: s })));
  $('own').textContent = t('own', { v: VERSION });
  $('note').hidden = !silent; $('note').textContent = t('offline');
  if (problem) { $('status').textContent = t(problem); $('search').hidden = $('groups').hidden = true; return; }
  if (!data) return;

  const q = $('q').value.trim(), items = newsOf(news, tools), view = inNews();
  const unseen = items && seen ? items.filter((n) => n.date > seen).length : 0;
  $('unseen').hidden = !unseen; $('unseen').textContent = unseen; $('unseen').title = TEXT[lang].unseen(unseen); $('unseen').setAttribute('aria-label', TEXT[lang].unseen(unseen));
  $('views').setAttribute('aria-label', t('views'));
  for (const [id, on] of [['toTools', !view], ['toNews', view]]) on ? $(id).setAttribute('aria-current', 'page') : $(id).removeAttribute('aria-current');
  const pool = view ? (items || []).map((n) => n.tool) : tools;
  const found = search(pool, data.groups, q);
  const groups = data.groups.filter((g) => tools.some((x) => x.group === g.id));
  if (!groups.some((g) => g.id === group)) group = '';
  const shown = group ? found.filter((x) => x.group === group) : found;
  const listed = view ? pool.filter((x) => shown.includes(x)) : shown; // releases stay newest first
  first = q && listed.length ? listed[0].main.url : null;

  const focused = document.activeElement && document.activeElement.dataset.group;
  $('groups').replaceChildren(...[{ id: '', nl: t('all'), en: t('all') }, ...groups].map((g) => {
    const b = el('button', { type: 'button' }, g[lang], el('span', { textContent: found.filter((x) => !g.id || x.group === g.id).length }));
    b.dataset.group = g.id; b.setAttribute('aria-pressed', g.id === group);
    return b;
  }));
  if (focused !== undefined) $('groups').querySelector(`[data-group="${focused}"]`)?.focus();

  $('groups').hidden = view && !items;
  drawGel(view && !items ? tools : shown);
  if (view && !items) { $('status').textContent = t(news === undefined ? 'loading' : 'noNews'); return $('list').replaceChildren(); }
  if (view) {
    const bare = tools.filter((x) => !pool.includes(x)).map(nameOf).join(', ');
    $('note').hidden = false;
    $('note').textContent = [t('newsAt', { d: new Date(news.at).toLocaleString(locale(), { dateStyle: 'long', timeStyle: 'short' }) }), bare && t('without', { l: bare })].filter(Boolean).join(' ');
  }
  if (!shown.length) {
    const g = groups.find((x) => x.id === group);
    $('status').replaceChildren(g ? t('noneIn', { q, g: g[lang] }) : t('none', { q }), ' ', el('button', { type: 'button', id: 'clear', textContent: t('clear') }));
    return $('list').replaceChildren();
  }
  $('status').textContent = q ? TEXT[lang].count(shown.length) : '';
  if (view) return $('list').replaceChildren(...newsBlocks(items.filter((n) => shown.includes(n.tool)))); // always newest first
  if (q) return $('list').replaceChildren(block(t('results'), shown));
  const pinned = shown.filter((x) => pins.has(x.repo)), rest = shown.filter((x) => !pins.has(x.repo));
  $('list').replaceChildren(...(pinned.length ? [block(t('pinned'), pinned)] : []),
    ...groups.map((g) => [g, rest.filter((x) => x.group === g.id)]).filter(([, l]) => l.length).map(([g, l]) => block(g[lang], l)));
}

/* ---- loading ---- */
const own = async (file) => { const r = await fetch(file, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return r.json(); };
const github = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw Object.assign(new Error(r.status), { status: r.status }); return r.json(); };
async function start() {
  if (location.protocol === 'file:') problem = 'file';
  else try { data = await own('tools.json'); } catch { problem = 'broken'; }
  if (problem) return draw();
  const old = recall('live');
  live = old && Array.isArray(old.repos) && old.releases && old.asked ? old : null;
  tools = catalog(data, live);
  draw();
  loadNews();
  try { live = await refresh(data, live, github); remember('live', live); } catch { silent = true; }
  tools = catalog(data, live);
  draw();
}
async function loadNews() {
  try { news = await github(`https://raw.githubusercontent.com/${OWNER}/${OWNER}.github.io/news/news.json`); } catch { news = null; }
  if (!newsOf(news, [])) news = null;
  look();
}
// Looking at the list makes everything in it seen. On the very first visit nothing counts as new.
function look() {
  const items = newsOf(news, tools), last = items && items.length ? items[0].date : null;
  if (last && (inNews() || !seen) && (!seen || last > seen)) { marked = seen; seen = last; remember('seen', seen); }
  draw();
}
async function checkVersion() {
  try { const v = (await own('version.json')).version; if (typeof v === 'string' && v !== VERSION) { newer = v; draw(); } } catch { /* next visit */ }
}

/* ---- controls ---- */
$('q').addEventListener('input', draw);
$('search').addEventListener('submit', (e) => { e.preventDefault(); if (first) location.assign(first); });
addEventListener('hashchange', () => { if (!inNews()) marked = seen; look(); scrollTo(0, 0); });
$('groups').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { group = b.dataset.group; draw(); } });
$('status').addEventListener('click', (e) => { if (e.target.id === 'clear') { $('q').value = ''; group = ''; draw(); $('q').focus(); } });
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pin]'); if (!b) return;
  const id = b.dataset.pin;
  if (!pins.delete(id)) pins.add(id);
  remember('pins', [...pins]); draw();
  $('list').querySelector(`[data-pin="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
});
$('gel').addEventListener('click', (e) => {
  const lane = e.target.closest('.lane'); if (!lane) return;
  let li = $('list').querySelector(`[data-repo="${CSS.escape(lane.dataset.repo)}"]`);
  if (!li) { if (inNews()) history.replaceState(null, '', location.pathname); $('q').value = ''; group = ''; draw(); li = $('list').querySelector(`[data-repo="${CSS.escape(lane.dataset.repo)}"]`); }
  li.scrollIntoView({ block: 'center' }); li.querySelector('.main').focus({ preventScroll: true });
});
// Pointing at a lane marks its tool, and the other way round.
for (const box of ['gel', 'list']) for (const type of ['pointerover', 'pointerleave']) $(box).addEventListener(type, (e) => {
  const at = type === 'pointerover' ? e.target.closest('[data-repo]') : null;
  for (const x of document.querySelectorAll('.hot')) x.classList.remove('hot');
  if (at) for (const x of document.querySelectorAll(`[data-repo="${CSS.escape(at.dataset.repo)}"]`)) x.classList.add('hot');
});
$('lang').addEventListener('click', () => { lang = lang === 'nl' ? 'en' : 'nl'; remember('lang', lang); draw(); });
$('about').addEventListener('click', () => $('aboutBox').showModal());
$('update').addEventListener('click', async () => {
  $('update').disabled = true;
  try { await Promise.all(FILES.map((f) => fetch(f, { cache: 'reload' }))); } finally { location.reload(); }
});
addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.tagName !== 'INPUT' && !$('aboutBox').open) { e.preventDefault(); $('q').focus(); $('q').select(); }
});

draw();
start();
checkVersion();
