// REFRACT run state — the state machine and the run's numbers (no DOM).
// States: TITLE, TUTORIAL, PLAYING, SOLVE_ANIM, SKIP_FLASH, SUMMARY_WIN, SUMMARY_LOSS.
// The timer only runs while PLAYING (tick(dt) is called by main.js; in screenshot
// mode the run is frozen and tick is never called).
//
// A run is 6 prisms: tier1[0..1] (6 letters), tier2[0..1] (7 letters), tier3[0..1]
// (8 letters + Crystal Lock). Puzzles arrive as [WORD, lockIndex, lockBeam, mask];
// `mask` is the canonical split ("0" = Sinar Sian, "1" = Sinar Amber) the hint
// system reveals from. By default the prisms play in curated order; main.js may
// pass shuffle: true with a seed for variety (still deterministic per seed).
//
// Scoring lives in engine.js. This module owns: assignment, timer, hints, skips,
// streak, the solve/skip settle step, and the end-of-run time bonus + rank.

import {
  BEAM_UP,
  BEAM_DOWN,
  validateSplit,
  scoreSolve,
  rankFor,
  bestSplit,
  maskToAssign,
} from './engine.js';

export const STATES = {
  TITLE: 'TITLE',
  TUTORIAL: 'TUTORIAL',
  PLAYING: 'PLAYING',
  SOLVE_ANIM: 'SOLVE_ANIM',
  SKIP_FLASH: 'SKIP_FLASH',
  SUMMARY_WIN: 'SUMMARY_WIN',
  SUMMARY_LOSS: 'SUMMARY_LOSS',
};

export const START_TIME = 60;
export const MAX_TIME = 75;
export const TIME_PER_SOLVE = 8;
export const HINT_COST = 5;
export const HINTS_PER_PRISM = 2;
export const SKIP_COST = 10;
export const PRISMS_PER_RUN = 6;

/** Small seeded RNG (mulberry32) so a run is reproducible from its seed. */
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

function shuffled(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Build a run. `puzzles` is { tier1, tier2, tier3 } (see game/data/puzzles.js). */
export function createRun(puzzles, { seed = 1, dict, shuffle = false } = {}) {
  const rand = mulberry32(seed);
  const pick = (tier) => {
    const list = shuffle ? shuffled(puzzles[tier], rand) : puzzles[tier];
    return list.slice(0, 2);
  };
  const chosen = [...pick('tier1'), ...pick('tier2'), ...pick('tier3')];
  const prisms = chosen.map(([word, lockIndex, lockBeam, mask]) => ({
    word,
    lockIndex,
    lockBeam,
    mask,
    canonical: maskToAssign(mask),
  }));
  return {
    state: STATES.TITLE,
    prisms,
    prismIndex: 0,
    assign: [],
    dict,
    seed,
    timeLeft: START_TIME,
    score: 0,
    streak: 0,
    solved: 0,
    skips: 0,
    hintsUsed: 0,
    timeBonus: 0,
    total: 0,
    rank: null,
    lastSolve: null,
    lastSkip: null,
    lastError: null,
    solves: [],
  };
}

function initPrism(run) {
  const prism = run.prisms[run.prismIndex];
  run.assign = new Array(prism.word.length).fill(null);
  if (prism.lockIndex >= 0) run.assign[prism.lockIndex] = prism.lockBeam;
  run.hintsUsed = 0;
  run.lastError = null;
}

export function showTutorial(run) {
  run.state = STATES.TUTORIAL;
  return run;
}

export function backToTitle(run) {
  run.state = STATES.TITLE;
  return run;
}

/** Start (or restart) the run from the title/tutorial screen. */
export function startRun(run) {
  run.prismIndex = 0;
  run.timeLeft = START_TIME;
  run.score = 0;
  run.streak = 0;
  run.solved = 0;
  run.skips = 0;
  run.timeBonus = 0;
  run.total = 0;
  run.rank = null;
  run.lastSolve = null;
  run.lastSkip = null;
  run.solves = [];
  initPrism(run);
  run.state = STATES.PLAYING;
  return run;
}

/** Set one letter's beam. Returns false when the letter is Crystal-Locked. */
export function assignLetter(run, index, beam) {
  const prism = run.prisms[run.prismIndex];
  if (prism.lockIndex === index) return false;
  run.assign[index] = beam;
  return true;
}

/** Cycle one letter: unassigned -> Sian -> Amber -> Sian ... Locked letters refuse. */
export function toggleLetter(run, index) {
  const prism = run.prisms[run.prismIndex];
  if (prism.lockIndex === index) return false;
  const cur = run.assign[index];
  run.assign[index] = cur === null ? BEAM_UP : cur === BEAM_UP ? BEAM_DOWN : BEAM_UP;
  return true;
}

/** Live preview of the current assignment (for the HUD multiplier + beam words). */
export function preview(run) {
  const prism = run.prisms[run.prismIndex];
  const assigned = run.assign.every((a) => a !== null);
  if (!assigned) return { assigned: false, upper: '', lower: '', crossings: 0, multiplier: 1.0 };
  const v = validateSplit(prism.word, run.assign, run.dict);
  return {
    assigned: true,
    upper: v.upper ?? '',
    lower: v.lower ?? '',
    crossings: v.crossings ?? 0,
    multiplier: v.multiplier ?? 1.0,
    valid: v.ok,
    reason: v.reason ?? null,
  };
}

/**
 * Submit the current assignment as the solve. On success the score, streak and
 * timer update, the state becomes SOLVE_ANIM, and the caller must call settle()
 * after the animation to move to the next prism (or the summary).
 */
export function submitSolve(run) {
  if (run.state !== STATES.PLAYING) return { ok: false, reason: 'Not playing.' };
  const prism = run.prisms[run.prismIndex];
  if (run.assign.some((a) => a === null)) {
    run.lastError = 'Some letters are still in the middle — send every letter to a beam.';
    return { ok: false, reason: run.lastError };
  }
  const v = validateSplit(prism.word, run.assign, run.dict);
  if (!v.ok) {
    run.lastError = v.reason;
    return { ok: false, reason: v.reason };
  }
  run.lastError = null;
  run.streak += 1;
  const parts = scoreSolve({
    length: prism.word.length,
    multiplier: v.multiplier,
    symmetric: v.symmetric,
    streakAfter: run.streak,
  });
  run.score += parts.total;
  run.solved += 1;
  run.timeLeft = Math.min(MAX_TIME, run.timeLeft + TIME_PER_SOLVE);
  const solve = {
    prismIndex: run.prismIndex,
    word: prism.word,
    upper: v.upper,
    lower: v.lower,
    crossings: v.crossings,
    multiplier: v.multiplier,
    ...parts,
    streakAfter: run.streak,
  };
  run.lastSolve = solve;
  run.solves.push(solve);
  run.state = STATES.SOLVE_ANIM;
  return { ok: true, ...solve };
}

/**
 * Reveal one letter's canonical beam. Costs HINT_COST seconds, at most
 * HINTS_PER_PRISM per prism. Returns { ok, index, beam } or { ok: false, reason }.
 */
export function useHint(run) {
  if (run.state !== STATES.PLAYING) return { ok: false, reason: 'Not playing.' };
  if (run.hintsUsed >= HINTS_PER_PRISM) {
    return { ok: false, reason: 'No hints left on this prism (max 2).' };
  }
  if (run.timeLeft <= HINT_COST) {
    return { ok: false, reason: 'Not enough time for a hint (−5s).' };
  }
  const prism = run.prisms[run.prismIndex];
  // First letter that is unassigned or on the wrong beam (skipping the lock).
  let target = -1;
  for (let i = 0; i < prism.word.length; i++) {
    if (i === prism.lockIndex) continue;
    if (run.assign[i] !== prism.canonical[i]) {
      target = i;
      break;
    }
  }
  if (target === -1) return { ok: false, reason: 'This prism already matches its best weave.' };
  run.assign[target] = prism.canonical[target];
  run.hintsUsed += 1;
  run.timeLeft -= HINT_COST;
  return { ok: true, index: target, beam: prism.canonical[target] };
}

/** Abandon the prism: −10s, streak resets, state becomes SKIP_FLASH (settle after). */
export function skipPrism(run) {
  if (run.state !== STATES.PLAYING) return { ok: false, reason: 'Not playing.' };
  const prism = run.prisms[run.prismIndex];
  run.timeLeft = Math.max(0, run.timeLeft - SKIP_COST);
  run.streak = 0;
  run.skips += 1;
  run.lastSkip = { prismIndex: run.prismIndex, word: prism.word };
  run.state = STATES.SKIP_FLASH;
  if (run.timeLeft <= 0) {
    finishRun(run);
    return { ok: true, timedOut: true };
  }
  return { ok: true };
}

/** Move on after a solve animation or a skip flash. */
export function settle(run) {
  if (run.state !== STATES.SOLVE_ANIM && run.state !== STATES.SKIP_FLASH) return run;
  run.prismIndex += 1;
  if (run.prismIndex >= PRISMS_PER_RUN) {
    finishRun(run);
    return run;
  }
  initPrism(run);
  run.state = STATES.PLAYING;
  return run;
}

/** Advance the timer (PLAYING only). Returns 'timeout' when time runs out. */
export function tick(run, dtSeconds) {
  if (run.state !== STATES.PLAYING) return null;
  run.timeLeft = Math.max(0, run.timeLeft - dtSeconds);
  if (run.timeLeft <= 0) {
    run.timeBonus = 0;
    finishRun(run);
    return 'timeout';
  }
  return null;
}

function finishRun(run) {
  if (run.timeLeft > 0) run.timeBonus = Math.round(run.timeLeft) * 10;
  else run.timeBonus = 0;
  run.total = run.score + run.timeBonus;
  run.rank = rankFor({ total: run.total, solved: run.solved, skips: run.skips });
  run.state = run.solved === PRISMS_PER_RUN ? STATES.SUMMARY_WIN : STATES.SUMMARY_LOSS;
  return run;
}

/** Best split of the current prism (for the tutorial / solution reveal). */
export function currentBest(run) {
  const prism = run.prisms[run.prismIndex];
  return bestSplit(prism.word, run.dict);
}
