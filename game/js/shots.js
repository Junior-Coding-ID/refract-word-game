// Screenshot scenes for ?shot= — deterministic frozen states of the real game,
// played forward from a fresh run with the canonical splits, so every frame is
// what a short game really looks like and the same seed always gives the same frame.
//   title — the title screen (default state, nothing to do)
//   play  — mid-play on prism 2, three letters already placed
//   cover — prism 5 (PAINTERS) just solved: popup +2.750, 3.0x FULL SPECTRUM,
//           HUD PRISM 5/6, STREAK 4 (pre-solve streak, see renderer), 46s left
//   end   — summary of a perfect run (rank S, total 14.700)
// The timer never ticks in shot mode (main.js skips the loop), so the frame is frozen.

import { startRun, assignLetter, submitSolve, settle } from './state.js';

/** Solve the current prism with its canonical split and move on. */
function solveCanonical(run) {
  const prism = run.prisms[run.prismIndex];
  for (let i = 0; i < prism.word.length; i++) assignLetter(run, i, prism.canonical[i]);
  const r = submitSolve(run);
  if (!r.ok) throw new Error(`shot setup failed to solve ${prism.word}: ${r.reason}`);
  settle(run);
  return r;
}

export function stageShot(name, run) {
  if (name === 'play') {
    startRun(run);
    solveCanonical(run); // prism 1 solved: 68s, streak 1, score 1.950
    // Prism 2 (CHAINS): place the first three letters, leave the rest mid-air.
    const prism = run.prisms[run.prismIndex];
    for (let i = 0; i < 3; i++) assignLetter(run, i, prism.canonical[i]);
    return;
  }
  if (name === 'cover') {
    startRun(run);
    solveCanonical(run); // FLOORS  +1.950
    solveCanonical(run); // CHAINS  +2.000
    solveCanonical(run); // BENNETT +2.200
    solveCanonical(run); // GROUNDS +2.250  (score 8.400, streak 4, 75s capped)
    // Stage the clock so the solve lands on 46s: 38 + 8 per solve.
    run.timeLeft = 38;
    // Prism 5 is PAINTERS (tier3[0]): solve it, but do NOT settle — freeze the
    // frame on the solve popup (+2.750, 3.0x FULL SPECTRUM, PIER + ANTS).
    const prism = run.prisms[run.prismIndex];
    if (prism.word !== 'PAINTERS') throw new Error(`cover expects PAINTERS, got ${prism.word}`);
    for (let i = 0; i < prism.word.length; i++) assignLetter(run, i, prism.canonical[i]);
    const r = submitSolve(run);
    if (!r.ok) throw new Error(`cover failed to solve PAINTERS: ${r.reason}`);
    if (r.total !== 2750) throw new Error(`cover solve should be +2.750, got ${r.total}`);
    return;
  }
  if (name === 'end') {
    startRun(run);
    for (let k = 0; k < 6; k++) solveCanonical(run);
    // Perfect run: score 13.950 + time bonus 750 = 14.700, rank S.
    return;
  }
  // 'title' and anything unknown: leave the default TITLE state.
}
