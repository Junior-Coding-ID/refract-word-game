// REFRACT: AFTERLIGHT — game engine (fresh, written in-session).
// Pure logic, no DOM: splitting, validation, one-swap detection, hints, scoring,
// daily puzzle picking. The UI in ui.js renders state produced here.
//
// Core rule: the player picks letters for the CYAN lane; every letter NOT picked
// automatically forms the AMBER lane. Original order is always kept. A split is a
// solution when both lanes are words in the dictionary and match the target lengths.

/** Build a lookup set from a word list (lowercase). */
export function buildDictionary(words) {
  return new Set(words.map((w) => String(w).toLowerCase()));
}

/** Split a source word by a set of selected indices: selected -> cyan, rest -> amber. */
export function lanesOf(source, selected) {
  const letters = source.split("");
  let cyan = "";
  let amber = "";
  letters.forEach((ch, i) => {
    if (selected.has(i)) cyan += ch;
    else amber += ch;
  });
  return { cyan, amber };
}

/** Status of one lane word against its target length and the dictionary. */
export function laneStatus(word, target, dict) {
  const w = word.toLowerCase();
  if (w.length < target) return { kind: "short", text: `Needs ${target - w.length} more letter${target - w.length === 1 ? "" : "s"}` };
  if (w.length > target) return { kind: "over", text: `Remove ${w.length - target} letter${w.length - target === 1 ? "" : "s"}` };
  if (dict.has(w)) return { kind: "valid", text: "✓ Valid word" };
  return { kind: "invalid", text: "Not in word list" };
}

/** All valid splits of a source word for the given targets (unordered-pair deduped by caller). */
export function allSplits(source, cyanLen, amberLen, dict) {
  const letters = source.toLowerCase().split("");
  const n = letters.length;
  const out = [];
  for (let mask = 0; mask < (1 << n); mask++) {
    let cyan = "";
    let amber = "";
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) cyan += letters[i];
      else amber += letters[i];
    }
    if (cyan.length !== cyanLen || amber.length !== amberLen) continue;
    if (dict.has(cyan) && dict.has(amber)) out.push({ cyan, amber });
  }
  return out;
}

/** Canonical key of a split: lane order does not matter, the pair does. */
export function splitKey(cyan, amber) {
  const a = cyan.toLowerCase();
  const b = amber.toLowerCase();
  return a < b ? `${a}+${b}` : `${b}+${a}`;
}

/** Bit mask of the selected indices. */
export function maskOf(selected) {
  let m = 0;
  for (const i of selected) m |= 1 << i;
  return m;
}

/** Mask of a split (which indices form its cyan lane). */
function maskForSplit(source, cyanWord) {
  const letters = source.toLowerCase().split("");
  const want = cyanWord.toLowerCase().split("");
  let m = 0;
  let j = 0;
  for (let i = 0; i < letters.length && j < want.length; i++) {
    if (letters[i] === want[j]) {
      m |= 1 << i;
      j++;
    }
  }
  return j === want.length ? m : -1;
}

/** Hamming distance between two masks (how many letters differ). */
function hamming(a, b) {
  let d = 0;
  let x = a ^ b;
  while (x) {
    d += x & 1;
    x >>= 1;
  }
  return d;
}

/**
 * Is there a solution exactly one swap away? A swap exchanges one cyan letter
 * with one amber letter, so the solution mask differs from the current mask in
 * exactly two positions. Only true when lengths already match the targets.
 */
export function isOneSwapAway(source, selected, cyanLen, amberLen, dict) {
  const { cyan, amber } = lanesOf(source, selected);
  if (cyan.length !== cyanLen || amber.length !== amberLen) return false;
  const cur = maskOf(selected);
  for (const s of allSplits(source, cyanLen, amberLen, dict)) {
    const m = maskForSplit(source, s.cyan);
    if (m >= 0 && hamming(cur, m) === 2) return true;
  }
  return false;
}

/**
 * One hint: a single action moving the player toward the nearest solution.
 * Returns { action: "add"|"remove"|"swap", letter, index, text } or null when the
 * current split is already a solution. Never auto-plays; the player still taps.
 */
export function hintFor(source, selected, cyanLen, amberLen, dict) {
  const letters = source.split("");
  const solutions = allSplits(source, cyanLen, amberLen, dict);
  if (solutions.length === 0) return null;
  const cur = maskOf(selected);
  let best = null;
  let bestDist = Infinity;
  for (const s of solutions) {
    const m = maskForSplit(source, s.cyan);
    if (m < 0) continue;
    const d = hamming(cur, m);
    if (d === 0) return null; // already solved
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  if (best === null) return null;
  const diff = cur ^ best;
  const { cyan, amber } = lanesOf(source, selected);
  // Both lanes full: the single useful move is a swap, not a bare add/remove.
  if (cyan.length === cyanLen && amber.length === amberLen) {
    let outLetter = null;
    let inLetter = null;
    for (let i = 0; i < letters.length; i++) {
      if (!(diff & (1 << i))) continue;
      if (best & (1 << i)) inLetter = letters[i];
      else outLetter = letters[i];
    }
    if (outLetter && inLetter) {
      return { action: "swap", letter: inLetter, index: -1, text: `Try swapping ${outLetter} (cyan) with ${inLetter} (amber)` };
    }
  }
  for (let i = 0; i < letters.length; i++) {
    if (!(diff & (1 << i))) continue;
    const adding = !!(best & (1 << i));
    const letter = letters[i];
    if (adding) return { action: "add", letter, index: i, text: `Try adding ${letter} to cyan` };
    return { action: "remove", letter, index: i, text: `Try moving ${letter} back to amber` };
  }
  return null;
}

/** Star rank for a finished session (0-10 stars). */
export function rankFor(stars) {
  if (stars >= 10) return "Perfect Spectrum";
  if (stars >= 9) return "Brilliant Spectrum";
  if (stars >= 7) return "Clear Spectrum";
  if (stars >= 5) return "First Light";
  return "Dim Light";
}

/** Deterministic PRNG (mulberry32) from an integer seed. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed from a Date (local YYYYMMDD) — the Daily Spectrum is the same for everyone, daily. */
export function dateSeed(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return Number(`${y}${m}${d}`);
}

/**
 * Pick 5 Daily Spectrum puzzles deterministically from the date: 2 six-letter,
 * 2 seven-letter, 1 eight-letter, shuffled by the date seed.
 */
export function dailyPuzzles(pool, date) {
  const rand = mulberry32(dateSeed(date));
  const byLen = { 6: [], 7: [], 8: [] };
  for (const p of pool) byLen[p.source.length].push(p);
  const pick = (arr, n) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, n);
  };
  const chosen = [...pick(byLen[6], 2), ...pick(byLen[7], 2), ...pick(byLen[8], 1)];
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  return chosen;
}

/** Shuffle a copy of the pool with a random seed (Free Play). */
export function shuffledPool(pool) {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 5);
}

/** Share text for a finished session (no answers, no spoilers). */
export function shareText(modeName, dayLabel, stars, solved, withoutHint, encoresFound, encoresTotal) {
  const rank = rankFor(stars);
  return [
    `REFRACT: AFTERLIGHT — ${modeName} ${dayLabel}`,
    "★".repeat(stars) + "☆".repeat(10 - stars),
    `${solved}/5 splits · ${stars}/10 stars · ${rank}`,
    `No-hint splits: ${withoutHint}/5 · Encore: ${encoresFound}/${encoresTotal}`,
    "One word. Two hidden words. Another way to split.",
  ].join("\n");
}
