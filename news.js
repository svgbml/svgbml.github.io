'use strict';
// node news.js news.json    Collects the newest release of every public repository. Runs in .github/workflows/news.yml.
const OWNER = 'svgbml';
const LINES = 4, LENGTH = 220;

// What a release says is new, as a few plain lines: without install steps, tables, checksums and GitHub's own headings.
function summary(body, title = '') {
  const lines = [];
  for (const raw of String(body || '').split(/\r?\n/)) {
    if (/^\W*(installeren|installing|installation|new contributors|sha-256|full changelog)\b/i.test(raw)) break;
    const s = raw.replace(/^\s*(?:[-*+]|\d+\.|#+|>)\s+/, '').replace(/ by @\S+ in https:\S+$/, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '')
      .replace(/^(nieuw|new):\s*/i, '').replace(/\s+/g, ' ').trim();
    if (!s || /^[|<]/.test(s) || s === title) continue;
    if (/^(download|pick the jar)\b/i.test(s) || /^(what's changed|(nieuw|new)( (since|sinds) [\d.]+)?)\W*$/i.test(s)) continue;
    lines.push(s);
  }
  const short = lines.slice(0, LINES).map((s) => (s.length > LENGTH ? `${s.slice(0, LENGTH).replace(/\s+\S*$/, '')}…` : s));
  return { lines: short, more: lines.length > LINES || short.some((s, i) => s !== lines[i]) };
}

async function collect(get, now = new Date()) {
  const repos = [];
  for (let page = 1; ; page++) {
    const part = await get(`users/${OWNER}/repos?per_page=100&page=${page}`);
    repos.push(...part);
    if (part.length < 100) break;
  }
  const items = await Promise.all(repos.filter((r) => r.private === false && !r.fork && !r.archived).map(async ({ name }) => {
    const all = (await get(`repos/${OWNER}/${name}/releases?per_page=10`)).filter((r) => !r.draft && !r.prerelease);
    if (!all.length) return null;
    const [r] = all.sort((a, b) => b.published_at.localeCompare(a.published_at));
    return { repo: name, version: r.tag_name.replace(/^\D+(?=\d)/, ''), date: r.published_at, url: r.html_url, first: all.length === 1, ...summary(r.body, r.name) };
  }));
  return { at: now.toISOString(), items: items.filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || a.repo.localeCompare(b.repo)) };
}

if (typeof module !== 'undefined') module.exports = { summary, collect };
if (typeof require !== 'undefined' && require.main === module) {
  const get = async (path) => {
    const r = await fetch(`https://api.github.com/${path}`, { headers: { accept: 'application/vnd.github+json', ...(process.env.GH_TOKEN && { authorization: `Bearer ${process.env.GH_TOKEN}` }) } });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  collect(get).then((news) => { require('node:fs').writeFileSync(process.argv[2], JSON.stringify(news)); console.log(`${news.items.length} tools with a release`); })
    .catch((e) => { console.error(e.message); process.exit(1); }); // the page keeps the previous list
}
