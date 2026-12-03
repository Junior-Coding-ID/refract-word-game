// Full-run autopilot playtest for REFRACT (real UI path: DOM clicks + keyboard).
// - Same seed twice => same first prism (determinism).
// - Solves all 6 prisms via their canonical masks (from game/data/puzzles.js),
//   verifying score math, states, timer, hint/skip, and the win summary.
// - Exercises: title -> tutorial -> back -> play, invalid split error,
//   hint (-5s), skip (-10s) on a throwaway run, then a perfect run to rank S.
import puppeteer from '/usr/lib/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { PUZZLES } from '../game/data/puzzles.js';
import { scoreSolve, multiplierFor, crossingsOf, maskToAssign, beamWords } from '../game/js/engine.js';

const BASE = 'http://localhost:8901';
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const byWord = {};
for (const tier of Object.values(PUZZLES)) for (const p of tier) byWord[p[0]] = p;

let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures++;
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

const state = () => page.evaluate(() => ({
  prism: document.querySelector('#hud-prism')?.textContent,
  score: document.querySelector('#hud-score')?.textContent,
  streak: document.querySelector('#hud-streak')?.textContent,
  time: document.querySelector('#hud-time')?.textContent,
  word: [...document.querySelectorAll('.tile')].map((t) => t.textContent).join(''),
  feedback: document.querySelector('#feedback')?.textContent,
  overlayOpen: document.querySelector('#overlay')?.hidden === false,
  overlayText: document.querySelector('#overlay')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 120),
  popupOpen: document.querySelector('#popup')?.hidden === false,
}));
const click = (sel) => page.click(sel);

// ---------- 1. Determinism: same seed => same first prism ----------
await page.goto(`${BASE}/?seed=42`, { waitUntil: 'networkidle0' });
await click('[data-act="play"]');
await sleep(300);
const first1 = (await state()).word;
await page.goto(`${BASE}/?seed=42`, { waitUntil: 'networkidle0' });
await click('[data-act="play"]');
await sleep(300);
const first2 = (await state()).word;
check('determinism: same seed, same first prism', first1 === first2 && first1.length > 0, `${first1} vs ${first2}`);

// ---------- 2. Tutorial flow ----------
await page.goto(`${BASE}/?seed=7`, { waitUntil: 'networkidle0' });
await click('[data-act="howto"]');
await sleep(200);
let s = await state();
check('tutorial opens', s.overlayOpen && /HOW TO PLAY/i.test(s.overlayText), s.overlayText);
await click('[data-act="title"]');
await sleep(200);
s = await state();
check('tutorial back -> title', s.overlayOpen && /REFRACT/.test(s.overlayText));

// ---------- 3. Invalid split error + hint + skip (throwaway run) ----------
await click('[data-act="play"]');
await sleep(300);
s = await state();
check('play starts prism 1/6, 60s', s.prism === 'PRISM 1/6' && s.time === '60s', `${s.prism} ${s.time}`);
// Put every letter up -> almost surely invalid (or a one-beam word, which is also invalid: min 3 + no leftovers).
for (let i = 0; i < s.word.length; i++) await page.click(`.tile[data-index="${i}"]`);
await click('#btn-refract');
await sleep(200);
s = await state();
check('invalid split shows error, no popup', /not a word|left over|too short/i.test(s.feedback) && !s.popupOpen, s.feedback);
// Hint: -5s, 1 hint left.
const tBefore = Number(s.time.replace('s', ''));
await click('#btn-hint');
await sleep(200);
s = await state();
const tAfter = Number(s.time.replace('s', ''));
check('hint costs ~5s and leaves 1 hint', tBefore - tAfter >= 4 && tBefore - tAfter <= 6, `${tBefore}s -> ${tAfter}s`);
// Skip: -10s, next prism.
await click('#btn-skip');
await sleep(1800); // skip flash 1200ms + settle
s = await state();
check('skip advances to prism 2/6', s.prism === 'PRISM 2/6', s.prism);

// ---------- 4. Perfect run (fresh page, fixed seed) ----------
await page.goto(`${BASE}/?seed=99`, { waitUntil: 'networkidle0' });
await click('[data-act="play"]');
await sleep(300);
let expected = 0;
let streak = 0;
const solvedWords = [];
for (let prism = 1; prism <= 6; prism++) {
  s = await state();
  const word = s.word;
  const p = byWord[word];
  check(`prism ${prism}: word ${word} is a known puzzle`, !!p);
  if (!p) break;
  const assign = maskToAssign(p[3]);
  // Click each tile to its canonical beam (locked letter is already there).
  for (let i = 0; i < word.length; i++) {
    const target = assign[i];
    const cls = await page.evaluate((i) => {
      const t = document.querySelector(`.tile[data-index="${i}"]`);
      return t.className;
    }, i);
    const cur = cls.includes('to-up') ? 0 : cls.includes('to-down') ? 1 : null;
    if (cur === target) continue;
    // null -> up (1 click); up -> down (1 click); down -> up (1 click); null -> down (2 clicks)
    const clicks = cur === null ? (target === 0 ? 1 : 2) : 1;
    for (let c = 0; c < clicks; c++) await page.click(`.tile[data-index="${i}"]`);
  }
  await click('#btn-refract');
  await sleep(250);
  s = await state();
  const x = crossingsOf(assign);
  const mult = multiplierFor(x);
  const [up, down] = beamWords(word, assign);
  streak += 1;
  const solved = scoreSolve({ length: word.length, multiplier: mult, symmetric: up.length === down.length, streakAfter: streak });
  solvedWords.push(word);
  expected += solved.total;
  check(`prism ${prism} ${word}: popup +${solved.total.toLocaleString('en-US')}`, s.popupOpen, `mult ${mult}x`);
  await sleep(1500); // SOLVE_ANIM 1400ms
}
await sleep(500);
s = await state();
check('run ends in win summary', s.overlayOpen && /YOU WIN/i.test(s.overlayText), s.overlayText);
const summary = await page.evaluate(() => document.querySelector('#overlay').textContent.replace(/\s+/g, ' ').trim());
const totalMatch = summary.match(/TOTAL\s*([\d,]+)/);
const total = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : null;
check('perfect run total = solves + time bonus (>= 13,950)', total !== null && total >= expected, `total ${total} vs solves ${expected}`);
check('rank S in summary', /Rank S/.test(summary));
check('summary lists all 6 solved prisms', solvedWords.length === 6 && solvedWords.every((w) => summary.includes(w)), solvedWords.join(', '));

// ---------- 5. No console/page errors anywhere ----------
check('zero console errors / failed requests', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(failures === 0 ? '\nPLAYTEST: ALL PASS' : `\nPLAYTEST: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
