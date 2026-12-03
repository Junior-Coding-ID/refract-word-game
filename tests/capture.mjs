// Screenshot + console-error capture for REFRACT (headless Chromium via puppeteer-core).
// Usage:
//   node tests/capture.mjs <url> <out.png> <width> <height> [waitMs]
// Waits for window.__shotReady (shot mode) or network idle + 800ms, collects
// console errors + failed requests + page errors, prints them, exits 1 on any.
import puppeteer from '/usr/lib/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const [url, out, w, h, waitMsArg] = process.argv.slice(2);
const width = Number(w ?? 1280);
const height = Number(h ?? 720);
const waitMs = Number(waitMsArg ?? 800);

const browser = await puppeteer.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
  args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width, height });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => {
  if (r.url().endsWith('/favicon.ico')) return; // browser default, not a game reference
  errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`);
});
page.on('response', (r) => {
  if (r.url().endsWith('/favicon.ico')) return;
  if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`);
});

await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
try {
  await page.waitForFunction('window.__shotReady === true', { timeout: 5000 });
} catch {
  await new Promise((r) => setTimeout(r, waitMs));
}
await page.screenshot({ path: out });
const info = await page.evaluate(() => ({
  title: document.title,
  hudPrism: document.querySelector('#hud-prism')?.textContent ?? null,
  hudScore: document.querySelector('#hud-score')?.textContent ?? null,
  hudTime: document.querySelector('#hud-time')?.textContent ?? null,
  tiles: document.querySelectorAll('.tile').length,
  popup: document.querySelector('#popup')?.hidden === false
    ? document.querySelector('#popup').textContent.replace(/\s+/g, ' ').trim() : null,
  overlay: document.querySelector('#overlay')?.hidden === false
    ? document.querySelector('#overlay h1, #overlay h2')?.textContent ?? '(overlay)' : null,
}));
console.log(JSON.stringify(info));
if (errors.length > 0) {
  console.log('ERRORS:');
  for (const e of errors) console.log(`  ${e}`);
  process.exitCode = 1;
}
await browser.close();
