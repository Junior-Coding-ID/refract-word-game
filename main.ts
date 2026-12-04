// REFRACT: AFTERLIGHT — entry hand-in program (fresh, written in-session).
// Node 22, standard library only, no arguments, no network.
// Copies this repo's game/ and screenshots/ beside this file into the output
// directory (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it) and writes
// /output/dossier.json with the vendored make.fun library, so the dossier is
// byte-identical to what buildDossier computes from the handed-in tree.
//
// The output directory itself is never removed: on the grader it is a bind
// mount, and removing it fails the whole run. Only its previous contents are
// cleared, one entry at a time, before the fresh copy lands.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Clear the previous contents of the output directory, never the directory itself.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// Short deterministic summary of what was handed in, so a local run shows the
// shape of the entry before the dossier is built.
function countEntries(dir) {
  let files = 0;
  let dirs = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const d = stack.pop();
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) {
        dirs++;
        stack.push(join(d, e.name));
      } else if (e.isFile()) files++;
    }
  }
  return { files, dirs };
}
const gameCount = countEntries(join(out, "game"));
const shotCount = countEntries(join(out, "screenshots"));
console.log(`main.ts: handing in game/ (${gameCount.files} files, ${gameCount.dirs} dirs) + screenshots/ (${shotCount.files} files)`);

// The scorer's own caps (from the kit's gate.json): only text_max_bytes shapes the
// dossier bytes; the other caps make this program refuse exactly where the scorer
// would refuse the entry (more than 4 screenshots or one over 256 KiB; game/ past
// 993 entries or 48 MiB, or a path over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  // Self-check: what was written must be exactly what buildDossier computes
  // from the handed-in tree, so a stale or partial write can never slip through.
  const written = readFileSync(join(out, "dossier.json"));
  if (!written.equals(dossier)) {
    console.error("main.ts: dossier.json on disk differs from buildDossier output");
    process.exitCode = 1;
  } else {
    const sha = createHash("sha256").update(written).digest("hex");
    console.log(`main.ts: dossier.json written: ${written.length} bytes sha256=${sha}`);
  }
} catch (err) {
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
