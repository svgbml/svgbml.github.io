'use strict';
// node check-browser.js [folder for screenshots]    (needs Playwright; GitHub's answers are made up)
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const shots = process.argv[2];
const SITE = 'https://svgbml.github.io/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const RELEASES = { 'sanger-rebasecaller': 'Sanger-Rebasecaller.html', 'trace-anonymiser': 'Trace-Anonymiser.html', labkit_public: 'Labkit-setup.exe', 'NewsFeeder-releases': 'NewsFeeder.apk', 'pocket-puzzles-releases': 'PocketPuzzles.apk', MinePather: 'a.jar', 'ov-tool': 'OV-tool.apk' };
const listed = JSON.parse(fs.readFileSync(path.join(__dirname, 'tools.json'))).tools.filter((t) => t.repo !== 'tool-starter').map((t) => t.repo);
const repo = (name, more = {}) => ({ name, description: 'Zoekt het droogste moment om te vertrekken.', homepage: '', has_pages: false, topics: [], fork: false, archived: false, pushed_at: 'a', ...more });

async function open(browser, { github = 'ok', version = null, ...options } = {}) {
  const ctx = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 }, ...options });
  const state = { version, calls: 0 };
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (u.host === 'api.github.com') {
      state.calls++;
      if (github !== 'ok') return json({ message: 'rate limit' }, 403);
      if (u.pathname.startsWith('/users/')) return json([...listed.map((n) => repo(n)), repo('rain-window', { has_pages: true }), repo('svgbml')]);
      const name = u.pathname.split('/')[3], f = RELEASES[name], base = `https://github.com/svgbml/${name}/releases/`;
      return f ? json({ tag_name: 'v1.2.0', html_url: `${base}tag/v1.2.0`, assets: [{ name: f, browser_download_url: `${base}download/v1.2.0/${f}` }] }) : json({}, 404);
    }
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
  await page.goto(SITE);
  await page.waitForSelector('.tool');
  return page;
}
const names = (p) => p.locator('.tool h3').allTextContents();
const shot = async (p, name) => { if (shots) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(shots, `${name}.png`) }); } };

(async () => {
  const browser = await chromium.launch();
  const p = await open(browser, { deviceScaleFactor: 2 });
  await p.waitForSelector('[data-repo="rain-window"].tool');
  await shot(p, 'overview');

  // a new repository, a tool that waited, a release and a missing release
  assert.ok((await names(p)).includes('Back-up van web-apps')); assert.ok(!(await names(p)).includes('Tool starter'));
  assert.match(await p.locator('.tool[data-repo="sanger-rebasecaller"] .main').getAttribute('href'), /download\/v1\.2\.0\/Sanger-Rebasecaller\.html$/);
  assert.strictEqual(await p.locator('.tool[data-repo="report-checker"] .how').textContent(), 'Nog geen download');
  assert.strictEqual(await p.locator('.lane').count(), await p.locator('.tool').count());

  // search
  await p.keyboard.press('/'); await p.keyboard.type('.ab1');
  assert.deepStrictEqual((await names(p)).sort(), ['Sanger Rebasecaller', 'Sequencer Run Monitor', 'Trace-anonimiseerder']);
  assert.strictEqual(await p.locator('.lane:not(.off)').count(), 3);
  await shot(p, 'search');
  await p.fill('#q', '<img src=x>zzz'); assert.match(await p.textContent('#status'), /Geen tool gevonden/);
  await p.click('#clear'); assert.strictEqual(await p.inputValue('#q'), '');
  await p.click('#groups button[data-group=games]'); assert.deepStrictEqual(await names(p), ['MinePather', 'Pocket Puzzles']);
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

  // GitHub refuses: the list still works and says what may be missing
  const no = await open(browser, { github: 'refuse' });
  await no.waitForSelector('#note:visible'); assert.ok((await names(no)).length >= 18); assert.deepStrictEqual(no.errors, []);

  for (const [name, o] of [['phone', { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 }], ['dark', { colorScheme: 'dark', deviceScaleFactor: 2 }], ['zoomed', { viewport: { width: 320, height: 600 } }]]) {
    const q = await open(browser, o); await q.waitForSelector('[data-repo="rain-window"].tool');
    assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: scrolls sideways`);
    await shot(q, name);
  }
  await browser.close();
  console.log('ok');
})().catch((e) => { console.error(e); process.exit(1); });
