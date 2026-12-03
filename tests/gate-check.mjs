// Gate check for the built /output directory (mirrors the bounty's gate rows that
// can be checked locally): game_files caps, screenshot caps + dimensions, references
// scan, dossier byte-equality. Run AFTER main.ts:
//   MAKEFUN_OUTPUT_DIR=out node main.ts && node tests/gate-check.mjs out
// Exits 0 when every check passes, 1 otherwise, printing one line per check.
import { readdirSync, readFileSync, statSync, lstatSync } from 'node:fs';
import { join, extname } from 'node:path';
import { buildDossier } from '../vendor/makefun-game.ts';

const outDir = process.argv[2] ?? 'out';
const failures = [];
const passes = [];
function check(name, ok, detail = '') {
  if (ok) passes.push(name);
  else failures.push(`${name} — ${detail}`);
}

function walk(dir, rel = '') {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(join(dir, e.name), p));
    else out.push(p);
  }
  return out;
}

function pngSize(buf) {
  if (buf[0] !== 0x89 || buf[1] !== 0x50) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length - 1) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

// ---- game_files ----
const gameDir = join(outDir, 'game');
const gameFiles = walk(gameDir);
const gameDirs = new Set(gameFiles.map((f) => f.split('/').slice(0, -1).join('/')).filter(Boolean));
const gameEntries = gameFiles.length + gameDirs.size + 1; // +1 for game/ itself
let gameBytes = 0;
for (const f of gameFiles) gameBytes += statSync(join(gameDir, f)).size;
check('game_files: entries <= 993', gameEntries <= 993, `${gameEntries} entries`);
check('game_files: bytes <= 48 MiB', gameBytes <= 50331648, `${gameBytes} bytes`);
check('game_files: no symlinks', gameFiles.every((f) => lstatSync(join(gameDir, f)).isFile()));
const indexSize = statSync(join(gameDir, 'index.html')).size;
check('game_files: index.html <= 1 MiB', indexSize <= 1048576, `${indexSize} bytes`);
check('game_files: paths <= 1000 bytes', gameFiles.every((f) => Buffer.byteLength(f) <= 1000));

// ---- screenshots ----
const shotsDir = join(outDir, 'screenshots');
const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
check('screenshots: 3 to 4 images', shots.length >= 3 && shots.length <= 4, `${shots.length} files`);
for (const name of shots) {
  const buf = readFileSync(join(shotsDir, name));
  const size = buf.length;
  const dims = pngSize(buf) ?? jpegSize(buf);
  check(`screenshots: ${name} <= 256 KiB`, size <= 262144, `${size} bytes`);
  check(`screenshots: ${name} is PNG or JPEG`, dims !== null);
  if (dims) {
    const long = Math.max(dims.w, dims.h);
    const short = Math.min(dims.w, dims.h);
    check(`screenshots: ${name} long side <= 1280`, long <= 1280, `${dims.w}x${dims.h}`);
    check(`screenshots: ${name} short side >= 480`, short >= 480, `${dims.w}x${dims.h}`);
  }
}

// ---- references (conservative scan: no network URLs in reachable files) ----
const indexHtml = readFileSync(join(gameDir, 'index.html'), 'utf8');
check('references: index.html has no http(s) URL', !/https?:\/\//.test(indexHtml));
check('references: index.html has no protocol-relative URL', !/["']\/\//.test(indexHtml));
const jsFiles = gameFiles.filter((f) => f.endsWith('.js') || f.endsWith('.mjs'));
let jsClean = true;
let jsOffender = '';
for (const f of jsFiles) {
  const text = readFileSync(join(gameDir, f), 'utf8');
  if (/https?:\/\//.test(text) || /from\s+['"][^.'"/][^'"]*['"]/.test(text) && /node:/.test(text)) {
    jsClean = false;
    jsOffender = f;
    break;
  }
  if (/\bfrom\s+['"](node:|[^./][^'"]*)['"]/.test(text)) {
    jsClean = false;
    jsOffender = `${f} (bare/node specifier)`;
    break;
  }
}
check('references: scripts name nothing outside game/', jsClean, jsOffender);

// ---- dossier_matches ----
const dossierOnDisk = readFileSync(join(outDir, 'dossier.json'));
const rebuilt = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
check('dossier_matches: byte-for-byte identical to buildDossier', Buffer.compare(dossierOnDisk, rebuilt) === 0,
  `${dossierOnDisk.length} vs ${rebuilt.length} bytes`);
check('dossier: <= 1.5 MiB', dossierOnDisk.length <= 1572864, `${dossierOnDisk.length} bytes`);

// ---- dossier text coverage: which source files made it into the 160 KiB text? ----
const dossierText = JSON.parse(dossierOnDisk.toString('utf8')).text ?? '';
const leftOut = dossierText.match(/left out[^\n]*/i)?.[0] ?? '(no cut line found)';
console.log(`dossier text: ${Buffer.byteLength(dossierText)} bytes; cut line: ${leftOut}`);

console.log(`\nPASS ${passes.length} / ${passes.length + failures.length}`);
for (const p of passes) console.log(`  ok ${p}`);
if (failures.length > 0) {
  for (const f of failures) console.log(`  FAIL ${f}`);
  process.exitCode = 1;
}
