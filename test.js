'use strict';
// node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { catalog, search, refresh, releaseOf, bandsOf, titleOf, HOUR } = require('./portal.js');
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
    if (t.file) assert.match(t.file, /^[\w.-]+\.(html|apk)$/);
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
