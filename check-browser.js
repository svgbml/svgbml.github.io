'use strict';
// node check-browser.js [folder for screenshots] [news.json for the pictures]    (needs Playwright; GitHub's answers are made up)
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const shots = process.argv[2], REAL = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3])) : undefined;
const SITE = 'https://svgbml.github.io/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const RELEASES = { 'sanger-rebasecaller': 'Sanger-Rebasecaller.html', 'trace-anonymiser': 'Trace-Anonymiser.html', labkit_public: 'Labkit-setup.exe', 'NewsFeeder-releases': 'NewsFeeder.apk', 'pocket-puzzles-releases': 'PocketPuzzles.apk', MinePather: 'a.jar', 'ov-tool': 'OV-tool.apk' };
const TOOLS = JSON.parse(fs.readFileSync(path.join(__dirname, 'tools.json'))).tools, listed = TOOLS.map((t) => t.repo);
const SETS = JSON.parse(fs.readFileSync(path.join(__dirname, 'collections.json'))).collections;
const repo = (name, more = {}) => ({ name, description: 'Zoekt het droogste moment om te vertrekken.', homepage: '', has_pages: false, topics: [], fork: false, archived: false, pushed_at: 'a', ...more });

const release = (name, date, more = {}) => ({ repo: name, version: '1.2.0', date, url: `https://github.com/svgbml/${name}/releases/tag/v1.2.0`, first: false, more: false, lines: [], ...more });
const NEWS = { at: '2026-12-28T11:00:00Z', items: [
  release('ov-tool', '2026-12-27T14:08:24Z', { lines: ['Gebruikt veel minder batterij.'] }), release('rain-window', '2026-12-27T13:36:57Z', { first: true }),
  release('sanger-rebasecaller', '2026-12-26T12:07:21Z', { more: true, lines: ['Mengpieken herkennen', '<img src=x onerror=alert(1)>'] }), release('not-on-the-page', '2026-12-25T10:00:00Z')] };

async function open(browser, { github = 'ok', news = NEWS, start = '', version = null, ...options } = {}) {
  const ctx = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 }, ...options });
  const state = { version, news, calls: 0 };
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (u.host === 'api.github.com') {
      state.calls++;
      if (github !== 'ok') return json({ message: 'rate limit' }, 403);
      if (u.pathname.startsWith('/users/')) return json([...listed.map((n) => repo(n)), repo('new-thing', { has_pages: true }), repo('svgbml')]);
      const name = u.pathname.split('/')[3], f = RELEASES[name], base = `https://github.com/svgbml/${name}/releases/`;
      return f ? json({ tag_name: 'v1.2.0', html_url: `${base}tag/v1.2.0`, assets: [{ name: f, browser_download_url: `${base}download/v1.2.0/${f}` }] }) : json({}, 404);
    }
    if (u.host === 'raw.githubusercontent.com') return state.news ? json(state.news) : json({}, 404);
    if (u.origin + '/' !== SITE) return route.fulfill({ contentType: 'text/html', body: 'elsewhere' });
    const f = path.join(__dirname, u.pathname === '/' ? 'index.html' : u.pathname);
    if (u.pathname === '/version.json' && state.version) return json({ version: state.version });
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ contentType: 'text/html', body: 'a tool' });
    return route.fulfill({ contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  page.state = state; page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 40[34]/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(SITE + start);
  await page.waitForSelector(news && start !== '#voortgang' ? '.tool' : '#views [aria-current]');
  return page;
}
const names = (p) => p.locator('.tool h3').allTextContents();
const shot = async (p, name) => { if (shots) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(shots, `${name}.png`) }); } };

(async () => {
  const browser = await chromium.launch();
  const p = await open(browser, { deviceScaleFactor: 2 });
  await p.waitForSelector('[data-repo="new-thing"].tool');
  await shot(p, 'overview');

  // a new repository, a file with a fixed name, and one from the newest release
  assert.ok((await names(p)).includes('Back-up van web-apps'));
  assert.match(await p.locator('.tool[data-repo="sanger-rebasecaller"] .main').getAttribute('href'), /latest\/download\/Sanger-Rebasecaller\.html$/);
  assert.match(await p.locator('.tool[data-repo="MinePather"] .main').getAttribute('href'), /download\/v1\.2\.0\/a\.jar$/);
  assert.ok(p.state.calls < 10, `${p.state.calls} questions to GitHub`);
  assert.strictEqual(await p.locator('.lane').count(), await p.locator('.tool').count());

  // search
  await p.keyboard.press('/'); await p.keyboard.type('.ab1');
  assert.deepStrictEqual((await names(p)).sort(), ['Sanger Rebasecaller', 'Sequencer Run Monitor', 'Soortzoeker', 'Trace-anonimiseerder']);
  assert.strictEqual(await p.locator('.lane:not(.off)').count(), 4);
  await shot(p, 'search');
  await p.fill('#q', '<img src=x>zzz'); assert.match(await p.textContent('#status'), /Geen tool gevonden/);
  await p.click('#clear'); assert.strictEqual(await p.inputValue('#q'), '');
  await p.click('#groups button[data-group=games]'); assert.strictEqual(await p.locator('.tool').count(), TOOLS.filter((t) => t.group === 'games').length);
  await p.click('#groups button[data-group=""]');

  // pins and language are remembered, and GitHub is not asked again
  await p.click('[data-pin="ov-tool"]'); assert.strictEqual((await names(p))[0], 'OV-tool');
  await p.click('#lang'); assert.strictEqual(await p.textContent('#lang'), 'Nederlands');
  const calls = p.state.calls; await p.reload(); await p.waitForSelector('.tool');
  assert.strictEqual((await names(p))[0], 'OV-tool'); assert.strictEqual(await p.getAttribute('html', 'lang'), 'en');
  await p.waitForTimeout(200); assert.strictEqual(p.state.calls, calls);

  // a lane leads to its tool, about opens, Enter opens the first result
  await p.fill('#q', 'puzzle'); await p.locator('.lane[data-repo="StatiViewer"]').click();
  assert.strictEqual(await p.evaluate(() => document.activeElement.closest('.tool').dataset.repo), 'StatiViewer');
  await p.click('#about'); assert.ok(await p.isVisible('#aboutBox')); await shot(p, 'about'); await p.click('#aboutBox button');
  await p.fill('#q', 'trein'); await p.press('#q', 'Enter'); await p.waitForURL('**/ov-tool/');
  assert.deepStrictEqual(p.errors, []);

  // updater
  const u = await open(browser, { version: '9.0.0' });
  await u.waitForSelector('#update:visible'); assert.match(await u.textContent('#update'), /9\.0\.0/);
  u.state.version = null; await Promise.all([u.waitForEvent('load'), u.click('#update')]);
  await u.waitForSelector('.tool'); assert.ok(!await u.isVisible('#update')); assert.deepStrictEqual(u.errors, []);

  // what is new: newest first, only tools of this page, searchable; a first visit marks nothing
  const n = await open(browser, { deviceScaleFactor: 2 });
  await n.waitForFunction(() => localStorage.getItem('tool-portal:seen')); assert.ok(!await n.isVisible('#unseen'));
  await n.click('#toNews'); await n.waitForSelector('.release');
  assert.deepStrictEqual(await names(n), ['OV-tool 1.2.0', 'Regenvenster 1.2.0', 'Sanger Rebasecaller 1.2.0']);
  assert.strictEqual(await n.locator('#list img').count(), 0); assert.match(await n.textContent('.release[data-repo="rain-window"] p'), /^Eerste versie\. Zoekt/);
  assert.strictEqual(await n.locator('.lane:not(.off)').count(), 3); assert.match(await n.textContent('#note'), /Leeromgeving BML/);
  await n.fill('#q', '.ab1'); assert.deepStrictEqual(await names(n), ['Sanger Rebasecaller 1.2.0']); await n.fill('#q', '');
  await n.locator('.lane[data-repo="StatiViewer"]').click(); assert.strictEqual(await n.getAttribute('#toTools', 'aria-current'), 'page');
  // a newer release: a number in the menu, a mark in the list, and both gone after looking
  n.state.news = { ...NEWS, items: [release('trip-costs', '2026-12-28T09:00:00Z', { lines: ['Wisselkoersen vanzelf'] }), ...NEWS.items] };
  await n.reload(); await n.waitForSelector('#unseen:visible'); assert.strictEqual(await n.textContent('#unseen'), '1');
  await n.click('#toNews'); await n.waitForSelector('.badge'); assert.strictEqual(await n.locator('.badge').count(), 1); assert.ok(!await n.isVisible('#unseen'));
  await n.click('#lang'); assert.match(await n.textContent('#toNews'), /What’s new/); assert.strictEqual(await n.locator('.badge').count(), 1);
  await n.click('#toTools'); await n.waitForSelector('.star'); await n.goBack(); await n.waitForSelector('.release'); assert.strictEqual(await n.locator('.badge').count(), 0);
  assert.deepStrictEqual(n.errors, []);
  // no list: the page says so, and the tools still work
  const gone = await open(browser, { news: null, start: '#nieuw' });
  await gone.waitForFunction(() => /niet worden geladen/.test(document.querySelector('#status').textContent)); await gone.click('#toTools'); await gone.waitForSelector('.tool'); assert.deepStrictEqual(gone.errors, []);

  // collections: an overview, one collection in its own order, and an address that can be shared
  const c = await open(browser);
  await c.click('#toSets'); await c.waitForSelector('.set'); assert.strictEqual(await c.locator('.set').count(), SETS.length);
  await c.fill('#q', 'colony'); assert.deepStrictEqual(await c.locator('.set h2').allTextContents(), ['Microbiologie en celkweek']);
  await c.press('#q', 'Enter'); await c.waitForSelector('.why'); assert.match(c.url(), /#verzameling-microbiology$/); assert.strictEqual(await c.inputValue('#q'), '');
  assert.strictEqual((await names(c))[0], 'Labkit BML'); assert.strictEqual(await c.locator('#gel .lane:not(.off)').count(), await c.locator('.tool').count());
  await c.click('[data-pin="colony-counter"]'); assert.strictEqual((await names(c))[0], 'Labkit BML'); // a pin does not change the order here
  await c.click('#lang'); assert.strictEqual(await c.textContent('#setTitle'), 'Microbiology and cell culture');
  await c.fill('#q', 'zzz'); await c.click('#clear'); await c.click('#setHead a'); await c.waitForSelector('.set');
  await c.click('#toTools'); await c.waitForSelector('.group'); assert.ok(await c.isVisible('#groups')); assert.ok(!await c.isVisible('#setHead')); assert.deepStrictEqual(c.errors, []);
  await c.goto(`${SITE}#verzameling-bestaat-niet`); await c.waitForFunction(() => /does not exist/.test(document.querySelector('#status').textContent));

  // progress: a link from a tool is kept, counted once, and can be undone; a bad link changes nothing
  const code = (tool, p, k = 'n') => Buffer.from(JSON.stringify({ v: 1, t: tool, k, p })).toString('base64url');
  const g = await open(browser, { start: `#voortgang=${code('glass-fracture-practice', [['Volgorde van inslagen', 'Order of impacts', 6, 14], ['Kant van de kracht', 'Side of the force', 9, 10]])}`, deviceScaleFactor: 2 });
  const receiveIn = async (page, c) => { await page.evaluate((x) => { location.hash = `voortgang=${x}`; }, c); await page.waitForFunction(() => location.hash === '#voortgang'); };
  await g.waitForSelector('.result'); assert.ok(g.url().endsWith('/#voortgang')); assert.match(await g.textContent('#receivedText'), /ontvangen/);
  assert.match(await g.locator('.result[data-repo="glass-fracture-practice"]').last().textContent(), /15 van 24 goed \(63%\)/); assert.ok(!await g.isVisible('#search'));
  await receiveIn(g, code('toxicology-cases', [['Zaak <b>1</b>', 'Case 1', 31, 40]], 'p')); assert.match(await g.textContent('#list'), /31 van 40 punten/); assert.strictEqual(await g.locator('#list b').count(), 0);
  await g.locator('.result[data-repo="glass-fracture-practice"] summary').click(); await shot(g, 'progress');
  await receiveIn(g, code('glass-fracture-practice', [['Volgorde van inslagen', 'Order of impacts', 8, 16], ['Kant van de kracht', 'Side of the force', 9, 10]]));
  assert.strictEqual(await g.evaluate(() => JSON.parse(localStorage['tool-portal:progress'])['glass-fracture-practice'].days[0].slice(1).join()), '17,26');
  await g.click('#undo'); assert.match(await g.textContent('#list'), /15 van 24/);
  await g.click('[data-drop="toxicology-cases"]'); assert.ok(!/31 van 40/.test(await g.textContent('#list'))); await g.click('#undo'); assert.match(await g.textContent('#list'), /31 van 40/);
  for (const bad of ['zzz', code('no-such-tool', [['a', 'b', 1, 2]])]) { await receiveIn(g, bad); assert.match(await g.textContent('#receivedText'), /geen leesbare/); assert.strictEqual(await g.locator('[data-drop]').count(), 2); }
  await g.reload(); await g.waitForSelector('[data-drop]'); assert.ok(!await g.isVisible('#received')); await g.click('#lang'); assert.match(await g.textContent('#list'), /Order of impacts/);
  await g.click('#toTools'); await g.waitForSelector('.star'); assert.ok(await g.isVisible('#search')); assert.ok(await g.isVisible('#toProgress'));
  assert.deepStrictEqual(g.errors, []);
  const many = `#voortgang=${code('hair-fibre-practice', Array.from({ length: 24 }, (_, i) => [`Vergelijking van vezels onder gekruiste polarisatoren ${i}`, `Part ${i}`, i, 30]))}`;

  // GitHub refuses: the list still works and says what may be missing
  const no = await open(browser, { github: 'refuse' });
  await no.waitForSelector('#note:visible'); assert.ok((await names(no)).length >= 18); assert.deepStrictEqual(no.errors, []);

  for (const [name, o] of [['progress-phone', { start: many, viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 }], ['progress-dark', { start: many, colorScheme: 'dark', deviceScaleFactor: 2 }], ['progress-empty', { start: '#voortgang', deviceScaleFactor: 2 }], ['phone', { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 }], ['dark', { colorScheme: 'dark', deviceScaleFactor: 2 }], ['news-phone', { start: '#nieuw', viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 }], ['news', { start: '#nieuw', deviceScaleFactor: 2, news: REAL }], ['news-dark', { start: '#nieuw', colorScheme: 'dark', news: REAL }], ['sets', { start: '#verzamelingen', deviceScaleFactor: 2 }], ['set', { start: '#verzameling-dna' }], ['sets-phone', { start: '#verzamelingen', viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 }], ['zoomed', { viewport: { width: 320, height: 600 } }]]) {
    const q = await open(browser, o); await q.waitForSelector(name === 'progress-empty' ? '#status:not(:empty)' : o.start ? '.tool' : '[data-repo="new-thing"].tool');
    assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: scrolls sideways`);
    await shot(q, name);
  }
  await browser.close();
  console.log('ok');
})().catch((e) => { console.error(e); process.exit(1); });
