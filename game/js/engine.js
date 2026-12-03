// REFRACT engine — pure wordplay logic (no DOM, no timer, no audio).
// A prism: one source word is split into two beams, letter by letter, without
// changing the letter order. `assign[i]` is the beam of the i-th letter:
//   BEAM_UP (0) = Sinar Sian, the cyan beam above; BEAM_DOWN (1) = Sinar Amber,
//   the amber beam below. Both beams must be valid English words of at least 3
//   letters, and no letter may be left unassigned.
//
// Scoring (locked by the curation audit — see curation.md):
//   base      = 100 x source length x weave multiplier
//   symmetry  = +150 when both beams have the same length
//   streak    = +50 x (streak after this solve - 1)   [the streak is raised first]
//   time      = +10 x seconds left, once, at the end of the run (not per solve)
//   multiplier from crossings (beam switches in the assignment):
//     0-1 crossings -> 1.0x (a lazy single cut), 2-3 -> 2.0x, 4+ -> 3.0x
// Cover check: PAINTERS, 3.0x, symmetric, streak 4 -> 5:
//   100*8*3.0 + 150 + 50*4 = 2400 + 150 + 200 = 2750.

export const BEAM_UP = 0;
export const BEAM_DOWN = 1;
export const MIN_BEAM_WORD = 3;

/** Number of beam switches in an assignment (0 when all letters share a beam). */
export function crossingsOf(assign) {
  let crossings = 0;
  for (let i = 1; i < assign.length; i++) {
    if (assign[i] !== assign[i - 1]) crossings++;
  }
  return crossings;
}

/** Weave multiplier for a crossing count. */
export function multiplierFor(crossings) {
  if (crossings >= 4) return 3.0;
  if (crossings >= 2) return 2.0;
  return 1.0;
}

/** The two beam words for a source word and an assignment, order preserved. */
export function beamWords(word, assign) {
  let upper = '';
  let lower = '';
  for (let i = 0; i < word.length; i++) {
    if (assign[i] === BEAM_UP) upper += word[i];
    else lower += word[i];
  }
  return [upper, lower];
}

/**
 * Validate a split. Returns { ok, upper, lower, crossings, multiplier, symmetric }
 * on success, or { ok: false, reason } naming the problem in plain words.
 */
export function validateSplit(word, assign, dict) {
  const [upper, lower] = beamWords(word, assign);
  if (upper.length < MIN_BEAM_WORD || lower.length < MIN_BEAM_WORD) {
    const short = upper.length < MIN_BEAM_WORD ? 'Sinar Sian' : 'Sinar Amber';
    return { ok: false, reason: `${short} is too short — each beam needs at least 3 letters.` };
  }
  if (!dict.has(upper.toLowerCase())) {
    return { ok: false, reason: `${upper} is not a word — Sinar Sian must read as a real word.` };
  }
  if (!dict.has(lower.toLowerCase())) {
    return { ok: false, reason: `${lower} is not a word — Sinar Amber must read as a real word.` };
  }
  const crossings = crossingsOf(assign);
  return {
    ok: true,
    upper,
    lower,
    crossings,
    multiplier: multiplierFor(crossings),
    symmetric: upper.length === lower.length,
  };
}

/**
 * Score one solve. `streakAfter` is the streak INCLUDING this solve (the streak
 * is raised before the bonus is computed — that is what makes the cover's +2.750
 * come out right).
 */
export function scoreSolve({ length, multiplier, symmetric, streakAfter }) {
  const base = Math.round(100 * length * multiplier);
  const symmetry = symmetric ? 150 : 0;
  const streak = 50 * Math.max(0, streakAfter - 1);
  return { base, symmetry, streak, total: base + symmetry + streak };
}

/** End-of-run rank. S needs a perfect run (6/6, no skips) at 10.500 or more. */
export function rankFor({ total, solved, skips }) {
  if (total >= 10500 && solved === 6 && skips === 0) return 'S';
  if (total >= 7500) return 'A';
  return 'B';
}

/** Human name for a multiplier, shown on the solve popup. */
export function multiplierName(multiplier) {
  if (multiplier >= 3.0) return '3.0x FULL SPECTRUM';
  if (multiplier >= 2.0) return '2.0x DOUBLE WEAVE';
  return '1.0x SINGLE CUT';
}

/**
 * The best valid split of a word: most crossings first, then symmetric beams, then
 * the longest short beam. Deterministic. Returns
 * { assign, upper, lower, crossings, multiplier, symmetric } or null when the word
 * cannot be split at all (e.g. ARRESTED under this dictionary).
 */
export function bestSplit(word, dict) {
  const n = word.length;
  let best = null;
  let bestKey = null;
  for (let m = 0; m < 1 << n; m++) {
    const assign = [];
    for (let i = 0; i < n; i++) assign.push((m >> i) & 1);
    const [upper, lower] = beamWords(word, assign);
    if (upper.length < MIN_BEAM_WORD || lower.length < MIN_BEAM_WORD) continue;
    if (!dict.has(upper.toLowerCase()) || !dict.has(lower.toLowerCase())) continue;
    const crossings = crossingsOf(assign);
    const symmetric = upper.length === lower.length;
    const key = [crossings, symmetric ? 1 : 0, Math.min(upper.length, lower.length)];
    if (bestKey === null || key[0] > bestKey[0] || (key[0] === bestKey[0] && (key[1] > bestKey[1] || (key[1] === bestKey[1] && key[2] > bestKey[2])))) {
      bestKey = key;
      best = { assign, upper, lower, crossings, multiplier: multiplierFor(crossings), symmetric };
    }
  }
  return best;
}

/** The canonical mask of a puzzle entry ("01011001"), as an assignment array. */
export function maskToAssign(mask) {
  return [...mask].map((c) => (c === '1' ? BEAM_DOWN : BEAM_UP));
}
