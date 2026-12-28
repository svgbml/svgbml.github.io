'use strict';
// Which tools to show and how to find them. No interface here; see app.js.
const OWNER = 'svgbml';
const REPO_URL = `https://github.com/${OWNER}/`;
const HOUR = 36e5;

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const wordsOf = (s) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
const inLang = (v, lang) => (v && typeof v === 'object' ? v[lang] : v) || '';

// "rain-window" -> "Rain window"
const titleOf = (repo) => { const s = repo.replace(/[-_]+/g, ' ').trim(); return s[0].toUpperCase() + s.slice(1); };
const safeUrl = (u) => (/^https:\/\//.test(u || '') ? u : '');

// The list in tools.json plus every other public repository. live is what GitHub said, or null.
function catalog(data, live) {
  const seen = new Map((live ? live.repos : []).map((r) => [r.name.toLowerCase(), r]));
  const listed = new Set([...data.hide, ...data.tools.map((t) => t.repo)].map((s) => s.toLowerCase()));
  const out = [];
  for (const t of data.tools) {
    const r = seen.get(t.repo.toLowerCase());
    if (t.wait && !r) continue; // not public yet
    out.push(complete({ ...t, web: t.web || (r && siteOf(r)) || '' }, live));
  }
  for (const r of seen.values()) {
    if (listed.has(r.name.toLowerCase()) || r.fork || r.archived) continue;
    const group = data.groups.find((g) => (r.topics || []).includes(g.id));
    out.push(complete({ repo: r.name, name: titleOf(r.name), group: group ? group.id : 'new', nl: r.description, en: r.description,
      words: (r.topics || []).join(' '), web: siteOf(r), release: 'any', auto: true }, live));
  }
  return out;
}
const siteOf = (r) => safeUrl(r.homepage) || (r.has_pages ? `https://${OWNER}.github.io/${r.name}/` : '');

// main: the one button a tool gets. more: smaller links next to it.
function complete(t, live) {
  const code = REPO_URL + t.repo, known = !!t.file || (live && t.repo in live.releases);
  // GitHub sends this address on to the newest release, so a known file name needs no question.
  const rel = t.file ? { url: `${code}/releases/latest/download/${t.file}`, version: '', system: t.release } : known ? live.releases[t.repo] : null;
  const system = rel && rel.system ? rel.system : t.release === 'any' ? '' : t.release;
  const download = !t.release || (known && !rel) ? null
    : rel ? { kind: 'download', url: rel.url, version: rel.version, system }
      : t.release === 'any' ? null : { kind: 'download', url: `${code}/releases/latest`, version: '', system };
  const main = t.web ? { kind: 'open', url: t.web } : download || { kind: 'code', url: code };
  const more = [];
  if (t.demo) more.push({ kind: 'demo', url: t.demo });
  // Next to a web app a download only shows when it is certain that it exists.
  if (t.web && download && rel) more.push(download);
  if (main.kind !== 'code') more.push({ kind: 'code', url: code });
  return { ...t, main, more, missing: !!(t.release && t.release !== 'any' && !t.web && known && !rel) };
}

// Every typed word must match the start of a word of the tool. The best match comes first.
function search(tools, groups, query) {
  const asked = wordsOf(query);
  if (!asked.length) return tools;
  const scored = tools.map((t, i) => {
    const g = groups.find((x) => x.id === t.group) || {};
    const fields = [[8, [inLang(t.name, 'nl'), inLang(t.name, 'en'), t.repo]], [4, [t.words]], [2, [t.nl, t.en]], [1, [g.nl, g.en]]]
      .map(([points, texts]) => [points, wordsOf(texts.join(' ')), plain(texts.join(' '))]);
    let score = 0;
    for (const a of asked) {
      const hit = fields.map(([p, words, text]) => (words.includes(a) ? p * 1.5 : words.some((w) => w.startsWith(a)) ? p : a.length > 3 && text.includes(a) ? p / 2 : 0));
      const best = Math.max(...hit);
      if (!best) return null;
      score += best;
    }
    return { t, i, score };
  }).filter(Boolean);
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).map((s) => s.t);
}

/* ---- what GitHub knows ---- */
const SYSTEMS = { html: 'html', apk: 'Android', exe: 'Windows', msi: 'Windows', jar: 'Minecraft' };
function releaseOf(json) {
  const files = (json.assets || []).filter((a) => /\.(html|apk|exe|msi|jar|zip)$/i.test(a.name));
  const system = files.length ? SYSTEMS[files[0].name.split('.').pop().toLowerCase()] || '' : '';
  const url = files.length === 1 ? files[0].browser_download_url : json.html_url;
  if (!String(url).startsWith(REPO_URL)) return null;
  return { version: String(json.tag_name || '').replace(/^v(?=\d)/, ''), url, system };
}
// Asks as little as possible: GitHub allows 60 questions an hour per internet address without an account.
// A release is asked for again when the repository changed or after a day;
// a tool without a release is checked every time, because the first one may just be on its way.
async function refresh(data, old, get, now = Date.now()) {
  if (old && now - old.at < HOUR && now >= old.at) return old;
  const list = await get(`https://api.github.com/users/${OWNER}/repos?per_page=100&sort=pushed`);
  const repos = list.map(({ name, description, homepage, has_pages, topics, fork, archived, pushed_at }) => ({ name, description, homepage, has_pages, topics, fork, archived, pushed_at }));
  const live = { at: now, repos, releases: {}, asked: {} };
  const listed = new Map(data.tools.map((t) => [t.repo, t]));
  const want = repos.filter((r) => !data.hide.includes(r.name) && !r.fork && !r.archived && (!listed.has(r.name) || (listed.get(r.name).release && !listed.get(r.name).file)));
  await Promise.all(want.map(async ({ name, pushed_at }) => {
    const before = old && old.asked[name];
    if (before && old.releases[name] && before.pushed === pushed_at && now - before.at < 24 * HOUR) { live.releases[name] = old.releases[name]; live.asked[name] = before; return; }
    try { live.releases[name] = releaseOf(await get(`https://api.github.com/repos/${OWNER}/${name}/releases/latest`)); } catch (e) {
      if (e.status === 404) live.releases[name] = null; // no release
      else { if (before) { live.releases[name] = old.releases[name]; live.asked[name] = before; } return; } // unknown: keep what we had
    }
    live.asked[name] = { at: now, pushed: pushed_at };
  }));
  return live;
}

// The releases of the tools on this page, newest first. Notes come from outside, so everything is checked.
const DAY = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/;
function newsOf(news, tools) {
  if (!news || !Array.isArray(news.items) || !DAY.test(news.at)) return null;
  return news.items.filter((n) => n && DAY.test(n.date) && String(n.url).startsWith(REPO_URL) && Array.isArray(n.lines))
    .map((n) => ({ ...n, tool: tools.find((t) => t.repo === n.repo) })).filter((n) => n.tool)
    .sort((a, b) => b.date.localeCompare(a.date));
}

// Collections from collections.json with their tools: the listed ones first, then every other tool that fits "match".
// A tool that is not on the page is left out, and so is an empty collection.
function setsOf(sets, tools) {
  return sets.map((s) => {
    const list = s.tools.map(({ repo, nl, en }) => ({ tool: tools.find((t) => t.repo === repo), nl, en })).filter((x) => x.tool);
    if (s.match) for (const tool of tools) if (tool.group === s.match.group && wordsOf(tool.words).includes(plain(s.match.word)) && !list.some((x) => x.tool === tool)) list.push({ tool });
    return { ...s, list };
  }).filter((s) => s.list.length);
}
// A collection is found by its own words or by those of its tools; its own words come first.
function searchSets(sets, groups, query) {
  const asked = wordsOf(query);
  const own = sets.filter((s) => { const w = wordsOf([s.nl, s.en, s.textNl, s.textEn].join(' ')); return asked.every((a) => w.some((x) => x.startsWith(a))); });
  return [...own, ...sets.filter((s) => !own.includes(s) && search(s.list.map((x) => x.tool), groups, query).length)];
}

// Bands for the lane of a tool: one for each letter of its name, A at the top.
function bandsOf(name) {
  const count = new Map();
  for (const c of plain(name).replace(/[^a-z]/g, '')) count.set(c, (count.get(c) || 0) + 1);
  return [...count].map(([c, n]) => ({ at: 'abcdefghijklmnopqrstuvwxyz'.indexOf(c) / 25, n }));
}

if (typeof module !== 'undefined') module.exports = { setsOf, searchSets, newsOf, catalog, search, refresh, releaseOf, bandsOf, titleOf, wordsOf, HOUR };
