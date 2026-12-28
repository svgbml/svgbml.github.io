'use strict';
// The practice results that a tool sends along in a link. No interface here; see app.js.
// Downloaded tools can't share storage with this page, so a tool opens
//   https://svgbml.github.io/#voortgang=<code>
// with its totals in the code. The part after # stays in the browser: it is never sent to a server.
// The code is base64url of the JSON { v: 1, t: repository, k: 'n' or 'p', p: [[name nl, name en, right, total], ...] }.
//   k: 'n' counts questions, 'p' counts points (best score per case)
// The totals count everything since the results in the tool were last cleared, so sending twice does no harm.
const RECEIVE = '#voortgang=';

function readCode(code) {
  if (typeof code !== 'string' || !code || code.length > 12000) return null;
  let x;
  try { x = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch { return null; }
  return x && x.v > 1 ? { newer: true } : checked(x);
}
const whole = (n) => Number.isInteger(n) && n >= 0 && n <= 1e6;
const label = (s) => typeof s === 'string' && s.trim() && s.length <= 100;
// Anyone can make a link, so everything in it is checked before it is kept.
function checked(x) {
  if (!x || x.v !== 1 || typeof x.t !== 'string' || !['n', 'p'].includes(x.k) || !Array.isArray(x.p) || !x.p.length || x.p.length > 60) return null;
  if (!x.p.every((p) => Array.isArray(p) && label(p[0]) && label(p[1]) && whole(p[2]) && whole(p[3]) && p[3] > 0 && p[2] <= p[3])) return null;
  return { tool: x.t, kind: x.k, parts: x.p.map((p) => p.slice(0, 4)) };
}

const sum = (parts) => parts.reduce(([r, n], p) => [r + p[2], n + p[3]], [0, 0]);

// old: what was kept for this tool, or undefined. day: 'YYYY-MM-DD'.
// days holds what was added on each day (questions) or the score on that day (points).
function receive(old, sent, day) {
  const [r, n] = sum(sent.parts), now = { kind: sent.kind, parts: sent.parts, last: day };
  if (sent.kind === 'p') return { ...now, days: [...(old?.days ?? []).filter((d) => d[0] !== day), [day, r, n]].slice(-400) };
  const had = old?.kind === 'n' ? old : null, [r0, n0] = had ? sum(had.parts) : [0, 0];
  // Fewer questions than before: the results in the tool were cleared, so everything in this link is new.
  const cleared = had && (n < n0 || had.parts.some((p) => sent.parts.some((q) => q[1] === p[1] && q[3] < p[3])));
  const dn = cleared ? n : n - n0, dr = cleared ? r : Math.max(0, Math.min(dn, r - r0));
  const days = had ? had.days.map((d) => [...d]) : [], today = days.find((d) => d[0] === day);
  if (today) { today[1] += dr; today[2] += dn; } else if (dn) days.push([day, dr, dn]);
  return { ...now, days: days.slice(-400) };
}

// What this browser kept, without anything that does not look right.
function cleanStore(x) {
  const out = {};
  for (const [tool, e] of Object.entries(x && typeof x === 'object' && !Array.isArray(x) ? x : {})) {
    const ok = checked({ v: 1, t: tool, k: e?.kind, p: e?.parts });
    if (!ok || !Array.isArray(e.days)) continue;
    const days = e.days.filter((d) => Array.isArray(d) && /^\d{4}-\d\d-\d\d$/.test(d[0]) && whole(d[1]) && whole(d[2]) && d[1] <= d[2]);
    out[tool] = { kind: ok.kind, parts: ok.parts, days, last: /^\d{4}-\d\d-\d\d$/.test(e.last) ? e.last : days.at(-1)?.[0] ?? '' };
  }
  return out;
}

// The parts with the lowest share of right answers, below 80%. With fewer than 5 answers the share says little.
const weakest = (store, count = 5) => Object.entries(store).filter(([, e]) => e.kind === 'n')
  .flatMap(([tool, e]) => e.parts.filter((p) => p[3] >= 5 && p[2] / p[3] < 0.8).map((part) => ({ tool, part, share: part[2] / part[3] })))
  .sort((a, b) => a.share - b.share || b.part[3] - a.part[3]).slice(0, count);

if (typeof module !== 'undefined') module.exports = { RECEIVE, readCode, receive, cleanStore, weakest, sum };
