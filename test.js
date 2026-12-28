'use strict';
// node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { summary, collect } = require('./news.js');
const { setsOf, searchSets, newsOf, catalog, search, refresh, releaseOf, bandsOf, titleOf, HOUR } = require('./portal.js');
const { readCode, receive, cleanStore, weakest, sum } = require('./progress.js');
const { TEXT } = require('./text.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const data = JSON.parse(read('tools.json'));
const repo = (name, more = {}) => ({ name, description: 'x', homepage: null, has_pages: false, topics: [], fork: false, archived: false, pushed_at: 'a', ...more });
const live = (repos, releases = {}) => ({ at: 0, repos, releases, asked: {} });
const names = (q, tools = catalog(data, null)) => search(tools, data.groups, q).map((t) => t.repo);

test('tools.json is complete', () => {
  const ids = data.groups.map((g) => g.id);
  for (const t of data.tools) {
    assert.match(t.repo, /^[\w.-]+$/);
    assert.ok(ids.includes(t.group), `${t.repo}: unknown group ${t.group}`);
    for (const l of ['nl', 'en']) { assert.ok(t[l], `${t.repo}: no ${l} text`); assert.ok(typeof t.name === 'string' || t.name[l], `${t.repo}: no ${l} name`); }
    if (t.file) assert.match(t.file, /^[\w.-]+\.(html|apk|zip)$/);
    for (const u of [t.web, t.demo]) if (u) assert.match(u, /^https:\/\//);
  }
  assert.strictEqual(new Set(data.tools.map((t) => t.repo.toLowerCase())).size, data.tools.length, 'a tool is listed twice');
});
test('both languages have the same texts, and the page uses only texts that exist', () => {
  assert.deepStrictEqual(Object.keys(TEXT.nl), Object.keys(TEXT.en));
  assert.strictEqual(TEXT.nl.aboutList.length, TEXT.en.aboutList.length);
  for (const [, k] of read('index.html').matchAll(/data-t="(\w+)"/g)) assert.ok(TEXT.nl[k], k);
  for (const [, k] of read('app.js').matchAll(/\bt\('(\w+)'/g)) assert.ok(TEXT.nl[k], k);
});
test('version.json and app.js have the same version', () => {
  assert.strictEqual(JSON.parse(read('version.json')).version, read('app.js').match(/VERSION = '([^']+)'/)[1]);
});
test('search finds tools by file type, subject and name, in both languages', () => {
  assert.deepStrictEqual(names('.ab1').sort(), ['sanger-rebasecaller', 'sequencer-run-monitor', 'species-finder', 'trace-anonymiser']);
  assert.deepStrictEqual(names('.fsa').sort(), ['str-practice-cases', 'str-profile-viewer', 'trace-anonymiser']);
  assert.deepStrictEqual(names('.docx').sort(), ['protocol-comparer', 'report-checker', 'retraction-checker']);
  assert.strictEqual(names('eds')[0], 'raw-qpcr-viewer'); assert.strictEqual(names('regen')[0], 'rain-window');
  assert.strictEqual(names('trein')[0], 'ov-tool'); assert.strictEqual(names('train delays')[0], 'ov-tool');
  assert.strictEqual(names('LABKIT')[0], 'labkit_public');
  assert.strictEqual(names('labk')[0], 'labkit_public');
  assert.deepStrictEqual(names('zzz'), []);
  assert.strictEqual(names('  ').length, catalog(data, null).length);
});
test('a word in the name counts more than one in the description', () => {
  const tools = [{ repo: 'a', name: 'Alpha', nl: 'beta', en: 'beta', group: 'lab' }, { repo: 'b', name: 'Beta', nl: '', en: '', group: 'lab' }];
  assert.deepStrictEqual(names('beta', tools), ['b', 'a']);
});
test('a new public repository appears by itself; hidden, forked and archived ones do not', () => {
  const c = catalog(data, live([repo('new-thing', { has_pages: true }), repo('gel-thing', { topics: ['lab'] }), repo('svgbml'), repo('a-fork', { fork: true }), repo('old', { archived: true })],
    { 'gel-thing': { version: '1.2.0', url: 'https://github.com/svgbml/gel-thing/x.html', system: 'html' } }));
  const auto = c.filter((t) => t.auto);
  assert.deepStrictEqual(auto.map((t) => [t.repo, t.name, t.group, t.main.kind]), [['new-thing', 'New thing', 'new', 'open'], ['gel-thing', 'Gel thing', 'lab', 'download']]);
  assert.strictEqual(auto[0].main.url, 'https://svgbml.github.io/new-thing/');
});
test('a tool that waits shows up only when its repository is public', () => {
  const waiting = { ...data, tools: [{ repo: 'soon', name: 'Soon', group: 'lab', wait: true, nl: 'x', en: 'x' }] };
  const has = (l) => catalog(waiting, l).some((t) => t.repo === 'soon');
  assert.strictEqual(has(null), false); assert.strictEqual(has(live([]))  , false); assert.strictEqual(has(live([repo('soon')])), true);
});
test('the button never promises a download that is not there', () => {
  const one = (more) => ({ ...data, tools: [{ repo: 'report-checker', name: 'x', group: 'lab', nl: 'x', en: 'x', release: 'html', ...more }] });
  const get = (releases, more) => catalog(one(more), live([], releases))[0];
  assert.strictEqual(get({}, { file: 'A.html' }).main.url, 'https://github.com/svgbml/report-checker/releases/latest/download/A.html');
  assert.deepStrictEqual([get({}).main.kind, get({}).missing], ['download', false]); // not known: the releases page
  assert.deepStrictEqual([get({ 'report-checker': null }).main.kind, get({ 'report-checker': null }).missing], ['code', true]);
  assert.strictEqual(get({ 'report-checker': { version: '1', url: 'https://github.com/svgbml/r', system: 'html' } }).main.url, 'https://github.com/svgbml/r');
});
test('releaseOf links to the file if there is one, otherwise to the release', () => {
  const base = 'https://github.com/svgbml/x/', asset = (n) => ({ name: n, browser_download_url: base + n });
  assert.deepStrictEqual(releaseOf({ tag_name: 'v1.2.0', html_url: base + 'rel', assets: [asset('X.html'), asset('latest.json')] }), { version: '1.2.0', url: base + 'X.html', system: 'html' });
  assert.strictEqual(releaseOf({ tag_name: 'v1', html_url: base + 'rel', assets: [asset('a.jar'), asset('b.jar')] }).url, base + 'rel');
  assert.strictEqual(releaseOf({ tag_name: 'v1', html_url: 'https://elsewhere.example/', assets: [] }), null);
});
test('refresh asks GitHub little, and keeps what it knew when GitHub refuses', async () => {
  const d = { groups: [], hide: ['me'], tools: [{ repo: 'web', web: 'https://a' }, { repo: 'file', release: 'html' }, { repo: 'named', release: 'html', file: 'N.html' }] };
  let asked = [], refuse = false, pushed = 'a';
  const get = async (u) => {
    asked.push(u.split('/').slice(4).join('/').split('?')[0]);
    if (u.includes('/users/')) return ['me', 'web', 'file', 'named', 'fresh'].map((n) => repo(n, { pushed_at: pushed }));
    if (refuse) throw Object.assign(new Error(), { status: 403 });
    if (u.includes('fresh')) throw Object.assign(new Error(), { status: 404 });
    return { tag_name: 'v2', html_url: 'https://github.com/svgbml/file/r', assets: [] };
  };
  const one = await refresh(d, null, get, 0);
  assert.deepStrictEqual(asked.sort(), ['svgbml/file/releases/latest', 'svgbml/fresh/releases/latest', 'svgbml/repos']);
  assert.strictEqual(one.releases.file.version, '2'); assert.strictEqual(one.releases.fresh, null);
  asked = []; assert.strictEqual(await refresh(d, one, get, HOUR / 2), one); assert.strictEqual(asked.length, 0);
  asked = []; await refresh(d, one, get, 2 * HOUR); assert.deepStrictEqual(asked.sort(), ['svgbml/fresh/releases/latest', 'svgbml/repos']); // nothing changed: the list, and whether the missing release is there
  asked = []; refuse = true; pushed = 'b';
  const two = await refresh(d, one, get, 2 * HOUR);
  assert.strictEqual(asked.length, 3); assert.strictEqual(two.releases.file.version, '2');
});
test('helpers', () => {
  assert.strictEqual(titleOf('rain-window'), 'Rain window');
  assert.deepStrictEqual(bandsOf('Aa b'), [{ at: 0, n: 2 }, { at: 1 / 25, n: 1 }]);
});
test('release notes become a few plain lines', () => {
  const s = (b, t) => summary(b, t).lines;
  assert.deepStrictEqual(s('**Full Changelog**: https://github.com/svgbml/x/commits/v1'), []);
  assert.deepStrictEqual(s("## What's Changed\n* Add in-app updater by @svgbml in https://github.com/svgbml/x/pull/2\n\n## New Contributors\n* @a made"), ['Add in-app updater']);
  assert.deepStrictEqual(s('**Nieuw:** Minder batterij.\n\n**Installeren**\n1. Download `a.apk`\n\nSHA-256: `x`'), ['Minder batterij.']);
  assert.deepStrictEqual(s('Tool 1.0.0\r\nZie [de uitleg](https://a.b).\r\n\r\nNew since 0.5.0\r\n- Freecam\r\n\r\n| a | b |', 'Tool 1.0.0'), ['Zie de uitleg.', 'Freecam']);
  const long = summary(`${'woord '.repeat(80)}\nb\nc\nd\ne`);
  assert.strictEqual(long.lines.length, 4); assert.ok(long.lines[0].length <= 221 && long.lines[0].endsWith('woord…')); assert.ok(long.more);
  assert.strictEqual(summary('kort').more, false);
});
test('collecting takes the newest public release and skips drafts and private repositories', async () => {
  const rel = (v, d, more = {}) => ({ tag_name: v, name: v, published_at: d, html_url: `https://github.com/svgbml/a/releases/tag/${v}`, body: 'x', draft: false, prerelease: false, ...more });
  const asked = [];
  const news = await collect(async (p) => {
    asked.push(p);
    if (p.startsWith('users/')) return [{ name: 'a', private: false }, { name: 'geheim', private: true }, { name: 'leeg', private: false }];
    return p.includes('/a/') ? [rel('v1.0', '2026-01-01T00:00:00Z'), rel('v3', '2026-03-01T00:00:00Z', { draft: true }), rel('android-v2.0', '2026-02-01T00:00:00Z')] : [];
  });
  assert.deepStrictEqual(news.items.map((n) => [n.repo, n.version, n.first]), [['a', '2.0', false]]);
  assert.ok(!asked.some((p) => p.includes('geheim')));
});
test('the page shows only releases of its own tools, newest first, and refuses other addresses', () => {
  const item = (repo, date, url = `https://github.com/svgbml/${repo}/releases/tag/v1`) => ({ repo, version: '1', date, url, lines: [] });
  const items = [item('rain-window', '2026-01-01T00:00:00Z'), item('ov-tool', '2026-02-01T00:00:00Z'), item('unknown', '2026-02-01T00:00:00Z'), item('MinePather', '2026-02-01T00:00:00Z', 'javascript:alert(1)')];
  assert.deepStrictEqual(newsOf({ at: '2026-02-02T00:00:00Z', items }, catalog(data, null)).map((n) => n.repo), ['ov-tool', 'rain-window']);
  assert.strictEqual(newsOf(null, []), null); assert.strictEqual(newsOf({ items: 3 }, []), null);
});
test('collections.json is complete and uses only tools that are listed', () => {
  const { collections } = JSON.parse(read('collections.json')), repos = data.tools.map((t) => t.repo);
  assert.strictEqual(new Set(collections.map((c) => c.id)).size, collections.length);
  for (const c of collections) {
    assert.match(c.id, /^[a-z-]+$/);
    for (const k of ['nl', 'en', 'textNl', 'textEn']) assert.ok(c[k], `${c.id}: no ${k}`);
    for (const x of c.tools) { assert.ok(repos.includes(x.repo), `${c.id}: ${x.repo} is not in tools.json`); assert.strictEqual(!x.nl, !x.en, `${c.id}: ${x.repo} has a note in one language`); }
    assert.strictEqual(new Set(c.tools.map((x) => x.repo)).size, c.tools.length, `${c.id}: a tool is listed twice`);
    if (c.match) assert.ok(data.groups.some((g) => g.id === c.match.group));
  }
});
test('a collection keeps its order, and new tools that fit join by themselves', () => {
  const tool = (repo, group, words) => ({ repo, name: repo, nl: '', en: '', group, words });
  const tools = [tool('b', 'study', 'forensisch'), tool('a', 'study', 'forensisch glas'), tool('c', 'lab', 'forensisch'), tool('d', 'study', 'dna')];
  const set = { id: 'x', nl: 'Oefenen', en: 'Practice', textNl: '', textEn: '', match: { group: 'study', word: 'forensisch' }, tools: [{ repo: 'gone' }, { repo: 'a', nl: 'eerst', en: 'first' }] };
  const [one] = setsOf([set, { ...set, match: undefined, tools: [{ repo: 'gone' }] }], tools);
  assert.deepStrictEqual(one.list.map((x) => [x.tool.repo, x.nl]), [['a', 'eerst'], ['b', undefined]]);
  assert.strictEqual(setsOf([{ ...set, match: undefined, tools: [] }], tools).length, 0);
  for (const [q, n] of [['oefen', 1], ['glas', 1], ['', 1], ['dna', 0]]) assert.strictEqual(searchSets([one], data.groups, q).length, n, q);
});
const code = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const link = (p, more = {}) => ({ v: 1, t: 'glass-fracture-practice', k: 'n', p, ...more });
test('a results link is read, and anything odd in it is refused', () => {
  const p = [['Volgorde van inslagen – één', 'Order', 3, 4]];
  assert.deepStrictEqual(readCode(code(link(p))), { tool: 'glass-fracture-practice', kind: 'n', parts: p });
  assert.deepStrictEqual(readCode(code({ v: 2 })), { newer: true });
  for (const bad of ['', '%%%', 'e30', code('null'), code('[]'), 'A'.repeat(12001), code(link([])), code(link(p, { k: 'x' })), code(link([['a', 'b', 5, 4]])), code(link([['a', 'b', 0, 0]])),
    code(link([['a', 'b', -1, 4]])), code(link([['a', 'b', 1.5, 4]])), code(link([['a', 'b', '1', 4]])), code(link([['', 'b', 1, 4]])), code(link([['a'.repeat(101), 'b', 1, 4]])), code(link(Array(61).fill(p[0])))]) assert.strictEqual(readCode(bad), null, bad.slice(0, 40));
});
test('sending again adds only what is new, and a cleared tool starts again', () => {
  const s = (r, n, r2, n2) => ({ tool: 'x', kind: 'n', parts: [['a', 'a', r, n], ...(n2 ? [['b', 'b', r2, n2]] : [])] });
  let e = receive(undefined, s(3, 4), '2026-01-01');
  e = receive(e, s(3, 4), '2026-01-01'); assert.deepStrictEqual(e.days, [['2026-01-01', 3, 4]]);
  e = receive(e, s(5, 8, 1, 2), '2026-01-01'); assert.deepStrictEqual(e.days, [['2026-01-01', 6, 10]]);
  assert.deepStrictEqual(receive(e, s(5, 8, 1, 2), '2026-01-02').days, e.days); // nothing new: no empty day
  e = receive(e, s(6, 10, 2, 3), '2026-01-02'); assert.deepStrictEqual(e.days[1], ['2026-01-02', 2, 3]);
  e = receive(e, s(1, 2), '2026-01-03'); assert.deepStrictEqual(e.days[2], ['2026-01-03', 1, 2]); assert.deepStrictEqual(sum(e.parts), [1, 2]);
  e = receive(e, s(1, 1, 20, 20), '2026-01-04'); assert.deepStrictEqual(e.days[3], ['2026-01-04', 21, 21]); // more in total, but part a went down
});
test('points are a score, so a day keeps the score itself', () => {
  const s = (r, n) => ({ tool: 'x', kind: 'p', parts: [['Zaak', 'Case', r, n]] });
  const e = receive(receive(receive(undefined, s(10, 20), '2026-01-01'), s(12, 20), '2026-01-01'), s(30, 40), '2026-01-02');
  assert.deepStrictEqual(e.days, [['2026-01-01', 12, 20], ['2026-01-02', 30, 40]]);
});
test('the kept results survive a round trip, and damaged ones are left out', () => {
  const good = receive(undefined, { kind: 'n', parts: [['a', 'a', 1, 2]] }, '2026-01-01');
  assert.deepStrictEqual(cleanStore(JSON.parse(JSON.stringify({ good, bad: { kind: 'n', parts: 3 }, none: null }))), { good });
  for (const x of [null, 3, 'x', []]) assert.deepStrictEqual(cleanStore(x), {});
});
test('the weakest parts need at least 5 answers and under 80% right, and leave points out', () => {
  const store = { a: { kind: 'n', parts: [['few', 'few', 0, 4], ['half', 'half', 5, 10], ['good', 'good', 8, 10]] }, b: { kind: 'n', parts: [['bad', 'bad', 1, 5]] }, c: { kind: 'p', parts: [['p', 'p', 1, 50]] } };
  assert.deepStrictEqual(weakest(store).map((w) => [w.tool, w.part[1]]), [['b', 'bad'], ['a', 'half']]);
});
