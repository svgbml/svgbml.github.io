'use strict';
const VERSION = '1.4.0'; // same as version.json
const FILES = ['./', 'app.js', 'portal.js', 'progress.js', 'text.js', 'style.css']; // what an update fetches again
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
let sets = null; // from collections.json
const SET = '#verzameling-';
const inSets = () => location.hash === '#verzamelingen' || location.hash.startsWith(SET);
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

const mainLink = (x) => { const a = el('a', { href: x.main.url, className: x.main.kind === 'code' ? 'main plain' : 'main', textContent: x.main.kind === 'code' ? t('codeMain') : t(x.main.kind) }); a.setAttribute('aria-label', `${a.textContent}: ${nameOf(x)}`); return a; };

function row(x, why) {
  const name = nameOf(x), on = pins.has(x.repo);
  const star = el('button', { type: 'button', className: 'star', textContent: on ? '★' : '☆' });
  star.setAttribute('aria-pressed', on);
  star.setAttribute('aria-label', t(on ? 'unpin' : 'pin', { n: name }));
  star.dataset.pin = x.repo;
  const main = mainLink(x);
  const more = x.more.map((l) => { const a = el('a', { href: l.url, textContent: linkText(l) }); a.setAttribute('aria-label', `${a.textContent}: ${name}`); return a; });
  const li = el('li', { className: 'tool' }, star,
    el('div', {}, el('h3', { textContent: name }), ...(why ? [el('p', { className: 'why', textContent: why })] : []), el('p', { textContent: x[lang] || t('noText') }), el('p', { className: 'how', textContent: howText(x) })),
    el('div', { className: 'go' }, main, ...(more.length ? [el('div', { className: 'more' }, ...more)] : [])));
  li.dataset.repo = x.repo;
  return li;
}
const block = (title, list, make = row) => el('section', { className: 'group' }, el('h2', { textContent: title }), el('ul', {}, ...list.map((x) => make(x))));

function newsRow(n) {
  const name = nameOf(n.tool);
  const lines = n.lines.length ? n.lines : [n.first ? `${t('first')} ${n.tool[lang] || ''}`.trim() : t('plain')];
  const main = mainLink(n.tool), read = el('a', { href: n.url, textContent: t(n.more ? 'read' : 'release') });
  read.setAttribute('aria-label', `${read.textContent}: ${name}`);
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

// The bands of a name, used in the big gel and in the small one of a collection.
const bands = (x, top, thick) => bandsOf(inLang(x.name, 'en')).map((b) => {
  const i = el('i'); i.style.top = `calc(${top}px + (100% - ${2 * top}px) * ${b.at.toFixed(3)})`; i.style.height = `${(2 + b.n * 2) * thick}px`; i.style.opacity = Math.min(1, 0.45 + b.n * 0.2); return i;
});
function setRow(s) {
  const open = el('a', { href: SET + s.id, className: 'main', textContent: t('view') });
  open.setAttribute('aria-label', `${t('view')}: ${s[lang]}`);
  const strip = el('div', { className: 'strip' }, ...s.list.map((x) => el('div', { className: 'lane' }, ...bands(x.tool, 9, 0.6))));
  strip.setAttribute('aria-hidden', true);
  return el('li', { className: 'tool set' }, strip,
    el('div', {}, el('h2', {}, el('a', { href: SET + s.id, textContent: s[lang] })), el('p', { textContent: lang === 'nl' ? s.textNl : s.textEn }),
      el('p', { className: 'how', textContent: s.list.map((x) => nameOf(x.tool)).join(', ') })),
    el('div', { className: 'go' }, open));
}
function drawSets(q) {
  const all = setsOf(sets || [], tools), one = location.hash.startsWith(SET) ? all.find((s) => s.id === location.hash.slice(SET.length)) : null;
  $('groups').hidden = true;
  first = null;
  const nothing = (key) => { drawGel(tools); $('status').textContent = t(key); $('list').replaceChildren(); };
  const none = () => { drawGel([]); $('status').replaceChildren(t('none', { q }), ' ', el('button', { type: 'button', id: 'clear', textContent: t('clear') })); $('list').replaceChildren(); };
  if (!sets) return nothing(sets === null ? 'loading' : 'noSets');
  $('status').textContent = '';
  if (!one && location.hash.startsWith(SET)) { $('setHead').hidden = false; $('setTitle').textContent = $('setText').textContent = ''; return nothing('noSet'); }
  if (one) {
    $('setHead').hidden = false; $('setTitle').textContent = one[lang]; $('setText').textContent = lang === 'nl' ? one.textNl : one.textEn;
    document.title = `${one[lang]} – ${t('title')}`;
    const found = search(one.list.map((x) => x.tool), data.groups, q), list = one.list.filter((x) => found.includes(x.tool)); // keeps the order of the job
    if (!list.length) return none();
    if (q) first = list[0].tool.main.url;
    drawGel(list.map((x) => x.tool));
    return $('list').replaceChildren(el('ul', { className: 'plainList' }, ...list.map((x) => row(x.tool, x[lang]))));
  }
  const found = searchSets(all, data.groups, q);
  if (!found.length) return none();
  if (q) first = SET + found[0].id;
  drawGel(tools.filter((x) => found.some((s) => s.list.some((y) => y.tool === x))));
  $('list').replaceChildren(el('ul', { className: 'plainList' }, ...found.map(setRow)));
}

/* ---- progress of the practice tools ---- */
const inProgress = () => location.hash === '#voortgang' || location.hash.startsWith(RECEIVE);
const results = () => cleanStore(recall('progress')); // read again each time: another tab may have received something
let received = null; // { key, vars, back }: the message after a link or a deletion; back is the store before it
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function takeLink() {
  if (!location.hash.startsWith(RECEIVE)) return;
  const sent = readCode(location.hash.slice(RECEIVE.length)), tool = sent && data.tools.find((x) => x.repo === sent.tool);
  history.replaceState(null, '', '#voortgang'); // so that a reload or a bookmark does not send it again
  if (!tool) { received = { key: sent?.newer ? 'sentNewer' : 'sentBad' }; return; }
  const before = results(), after = { ...before, [sent.tool]: receive(before[sent.tool], sent, dayOf(new Date())) };
  remember('progress', after);
  if (JSON.stringify(recall('progress')) !== JSON.stringify(after)) { received = { key: 'sentNotKept' }; return; }
  const same = before[sent.tool] && JSON.stringify(before[sent.tool].parts) === JSON.stringify(sent.parts);
  received = { key: same ? 'sentSame' : 'sent', tool, back: same ? null : before };
}
const share = (r, n) => `${Math.round((100 * r) / n)}%`;
const scoreText = (kind, r, n) => t(kind === 'p' ? 'points' : 'right', { r: r.toLocaleString(locale()), n: n.toLocaleString(locale()), p: share(r, n) });
const bar = (r, n) => { const i = el('i'), b = el('div', { className: 'share' }, i); i.style.width = share(r, n); b.setAttribute('aria-hidden', true); return b; };
const dateText = (day) => { const [y, m, d] = day.split('-').map(Number); return dayName(new Date(y, m - 1, d)); };
const scores = (rows) => el('table', {}, ...rows.map(([name, kind, r, n]) => el('tr', {}, el('th', { scope: 'row', textContent: name }), el('td', {}, bar(r, n)), el('td', { textContent: scoreText(kind, r, n) }))));
function resultRow([repo, e]) {
  const x = tools.find((y) => y.repo === repo), name = x ? nameOf(x) : titleOf(repo), [r, n] = sum(e.parts);
  const more = el('details', {}, el('summary', { textContent: t('perPart') }), scores(e.parts.map((p) => [p[lang === 'nl' ? 0 : 1], e.kind, p[2], p[3]])),
    ...(e.days.length ? [el('h4', { textContent: t(e.kind === 'p' ? 'perDayPoints' : 'perDay') }), scores([...e.days].reverse().filter((d) => d[2]).map((d) => [dateText(d[0]), e.kind, d[1], d[2]]))] : []));
  more.open = opened.has(repo);
  more.addEventListener('toggle', () => { if (more.open) opened.add(repo); else opened.delete(repo); });
  const drop = el('button', { type: 'button', textContent: t('drop') });
  drop.dataset.drop = repo; drop.setAttribute('aria-label', `${t('drop')}: ${name}`);
  const li = el('li', { className: 'tool result' }, el('div', {}, el('h3', { textContent: name }), el('p', { textContent: `${scoreText(e.kind, r, n)}. ${t('lastSent', { d: dateText(e.last) })}` }), bar(r, n), more), el('div', { className: 'go' }, ...(x ? [Object.assign(mainLink(x), { className: 'main plain' })] : []), drop));
  li.dataset.repo = repo;
  return li;
}
const opened = new Set();
function waitingRow(x) {
  const li = el('li', { className: 'tool result' }, el('div', {}, el('h3', { textContent: nameOf(x) }), el('p', { textContent: x[lang] })), el('div', { className: 'go' }, mainLink(x)));
  li.dataset.repo = x.repo;
  return li;
}
function weakRow({ tool, part }) {
  const x = tools.find((y) => y.repo === tool);
  const li = el('li', { className: 'tool result' }, el('div', {}, el('h3', { textContent: part[lang === 'nl' ? 0 : 1] }), el('p', { textContent: `${x ? nameOf(x) : titleOf(tool)}: ${scoreText('n', part[2], part[3])}` }), bar(part[2], part[3])));
  li.dataset.repo = tool;
  return li;
}
function drawProgress() {
  const store = results(), list = Object.entries(store).sort((a, b) => (a[1].last < b[1].last ? 1 : a[1].last > b[1].last ? -1 : 0));
  const weak = weakest(store), waiting = tools.filter((x) => x.progress && !store[x.repo]);
  document.title = `${t('progress')} – ${t('title')}`;
  $('search').hidden = $('groups').hidden = true;
  first = null;
  $('received').hidden = !received;
  $('receivedText').textContent = received ? t(received.key, { n: received.tool ? nameOf(received.tool) : '' }) : '';
  $('undo').hidden = !received?.back;
  $('status').textContent = t(list.length ? 'progressText' : 'progressNone');
  drawGel(tools.filter((x) => store[x.repo]));
  $('list').replaceChildren(...[[t('weak'), weak, weakRow], [t('perTool'), list, resultRow], [t('waiting'), waiting, waitingRow]].filter(([, l]) => l.length).map((b) => block(...b)));
}

function drawGel(shown) {
  const on = new Set(shown.map((x) => x.repo));
  const ordered = data.groups.flatMap((g) => tools.filter((x) => x.group === g.id));
  // Lanes are kept between draws, so that they fade instead of jump.
  const have = new Map([...$('gel').children].map((e) => [e.dataset.repo, e]));
  const lanes = ordered.map((x) => {
    const e = have.get(x.repo) || el('div', { className: 'lane' }, ...bands(x, 16, 1));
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
  feedback($('feedback'), { id: 'svgbml.github.io', version: VERSION, lang });
  $('setHead').hidden = $('received').hidden = true;
  $('search').hidden = false;
  $('note').hidden = !silent; $('note').textContent = t('offline');
  if (problem) { $('status').textContent = t(problem); $('search').hidden = $('groups').hidden = true; return; }
  if (!data) return;

  const q = $('q').value.trim(), items = newsOf(news, tools), view = inNews();
  const unseen = items && seen ? items.filter((n) => n.date > seen).length : 0;
  $('unseen').hidden = !unseen; $('unseen').textContent = unseen; $('unseen').title = TEXT[lang].unseen(unseen); $('unseen').setAttribute('aria-label', TEXT[lang].unseen(unseen));
  $('views').setAttribute('aria-label', t('views'));
  for (const [id, on] of [['toTools', !view && !inSets() && !inProgress()], ['toSets', inSets()], ['toNews', view], ['toProgress', inProgress()]]) on ? $(id).setAttribute('aria-current', 'page') : $(id).removeAttribute('aria-current');
  $('toProgress').hidden = !inProgress() && !tools.some((x) => x.progress) && !Object.keys(results()).length; // nothing to see before a tool can send
  if (inProgress()) return drawProgress();
  if (inSets()) return drawSets(q);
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
  takeLink();
  draw();
  loadNews();
  own('collections.json').then((d) => { sets = d.collections; }, () => { sets = undefined; }).then(draw);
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
$('search').addEventListener('submit', (e) => { e.preventDefault(); if (first) { if (first[0] === '#') { $('q').value = ''; $('q').blur(); } location.assign(first); } });
addEventListener('hashchange', () => { received = null; if (data) takeLink(); if (!inNews()) marked = seen; look(); scrollTo(0, 0); });
$('groups').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { group = b.dataset.group; draw(); } });
$('status').addEventListener('click', (e) => { if (e.target.id === 'clear') { $('q').value = ''; group = ''; draw(); $('q').focus(); } });
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pin]'); if (!b) return;
  const id = b.dataset.pin;
  if (!pins.delete(id)) pins.add(id);
  remember('pins', [...pins]); draw();
  $('list').querySelector(`[data-pin="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
});
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-drop]'); if (!b) return;
  const back = results(), { [b.dataset.drop]: _, ...rest } = back;
  remember('progress', rest);
  received = { key: 'dropped', tool: data.tools.find((x) => x.repo === b.dataset.drop), back };
  draw(); $('undo').focus();
});
$('undo').addEventListener('click', () => { remember('progress', received.back); received = { key: 'undone' }; draw(); $('received').focus(); });
addEventListener('storage', (e) => { if (e.key === 'tool-portal:progress' && inProgress()) draw(); });
$('gel').addEventListener('click', (e) => {
  const lane = e.target.closest('.lane'); if (!lane) return;
  let li = $('list').querySelector(`[data-repo="${CSS.escape(lane.dataset.repo)}"]`);
  if (!li) { if (location.hash) history.replaceState(null, '', location.pathname); $('q').value = ''; group = ''; draw(); li = $('list').querySelector(`[data-repo="${CSS.escape(lane.dataset.repo)}"]`); }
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
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.tagName !== 'INPUT' && !$('aboutBox').open && !$('search').hidden) { e.preventDefault(); $('q').focus(); $('q').select(); }
});

draw();
start();
checkVersion();
