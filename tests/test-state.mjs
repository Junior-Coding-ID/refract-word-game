// Tests for game/js/state.js — run state machine, timer, hints, skips, Crystal Lock.
// No DOM: the state module takes an injected clock (tick(dt)) so tests are deterministic.
// Run: node tests/test-state.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, startRun, assignLetter, toggleLetter, submitSolve, useHint, skipPrism, tick, settle, STATES } from '../game/js/state.js';
import { PUZZLES } from '../game/data/puzzles.js';
import { WORD_SET } from '../game/data/dictionary.js';
import { bestSplit } from '../game/js/engine.js';

// A fixed 6-prism run: tier1[0..1], tier2[0..1], tier3[0..1] (PAINTERS is tier3[0]).
function fixedRun() {
  const run = createRun(PUZZLES, { seed: 1, dict: WORD_SET });
  startRun(run);
  return run;
}

function solveCurrentByBest(run) {
  // Solve with the prism's CANONICAL split (the hint source of truth). A plain
  // bestSplit can return the swapped beam order, which the Crystal Lock forbids
  // on tier 3 (the lock pins a letter to its canonical beam).
  const p = run.prisms[run.prismIndex];
  for (let i = 0; i < p.word.length; i++) assignLetter(run, i, p.canonical[i]);
  const r = submitSolve(run);
  assert.equal(run.state, STATES.SOLVE_ANIM, 'solve shows the animation first');
  settle(run);
  return r;
}

test('run starts in PLAYING with prism 1 and 60s', () => {
  const run = fixedRun();
  assert.equal(run.state, STATES.PLAYING);
  assert.equal(run.prismIndex, 0);
  assert.equal(run.prisms.length, 6);
  assert.equal(run.timeLeft, 60);
  assert.equal(run.score, 0);
  assert.equal(run.streak, 0);
});

test('solving prism 1 scores, adds +8s, advances', () => {
  const run = fixedRun();
  const r = solveCurrentByBest(run);
  assert.equal(r.ok, true);
  assert.equal(run.prismIndex, 1);
  assert.equal(run.streak, 1);
  assert.equal(run.timeLeft, 68, '60 + 8 per solve');
  assert.ok(run.score > 0);
  assert.equal(run.solved, 1);
});

test('a perfect run wins with rank S or A and a time bonus', () => {
  const run = fixedRun();
  for (let k = 0; k < 6; k++) {
    const r = solveCurrentByBest(run);
    assert.equal(r.ok, true, `prism ${k + 1} should solve`);
  }
  assert.equal(run.state, STATES.SUMMARY_WIN);
  assert.equal(run.solved, 6);
  assert.equal(run.skips, 0);
  assert.ok(run.timeBonus > 0, 'time bonus = 10 * seconds left');
  assert.equal(run.timeBonus, Math.round(run.timeLeft) * 10);
  assert.ok(run.total >= 7500, `perfect run total ${run.total} should reach at least A`);
  assert.equal(run.rank, run.total >= 10500 ? 'S' : 'A');
});

test('hint reveals a letter, costs 5s, max 2 per prism', () => {
  const run = fixedRun();
  const h1 = useHint(run);
  assert.equal(h1.ok, true);
  assert.equal(run.timeLeft, 55);
  assert.equal(run.hintsUsed, 1);
  const h2 = useHint(run);
  assert.equal(h2.ok, true);
  assert.equal(run.timeLeft, 50);
  const h3 = useHint(run);
  assert.equal(h3.ok, false, 'third hint refused');
  assert.equal(run.timeLeft, 50, 'refused hint costs nothing');
});

test('skip costs 10s, resets streak, moves on', () => {
  const run = fixedRun();
  solveCurrentByBest(run);
  assert.equal(run.streak, 1);
  const s = skipPrism(run);
  assert.equal(s.ok, true);
  assert.equal(run.state, STATES.SKIP_FLASH);
  settle(run);
  assert.equal(run.prismIndex, 2);
  assert.equal(run.streak, 0);
  assert.equal(run.skips, 1);
  assert.equal(run.timeLeft, 58, '68 - 10');
});

test('invalid submit changes nothing', () => {
  const run = fixedRun();
  // Assign everything up: lower beam empty.
  for (let i = 0; i < run.prisms[0].word.length; i++) assignLetter(run, i, 0);
  const r = submitSolve(run);
  assert.equal(r.ok, false);
  assert.equal(run.prismIndex, 0);
  assert.equal(run.streak, 0);
  assert.equal(run.score, 0);
});

test('timer hitting zero ends the run as a loss', () => {
  const run = fixedRun();
  const end = tick(run, 60);
  assert.equal(end, 'timeout');
  assert.equal(run.state, STATES.SUMMARY_LOSS);
  assert.equal(run.timeLeft, 0);
});

test('Crystal Lock: the locked letter cannot move (tier 3)', () => {
  const run = fixedRun();
  // Solve prisms 1-4, then prism 5 is PAINTERS (tier3[0]) with a lock at index 2.
  for (let k = 0; k < 4; k++) solveCurrentByBest(run);
  const p = run.prisms[run.prismIndex];
  assert.equal(p.word, 'PAINTERS');
  assert.equal(p.lockIndex, 2);
  const before = run.assign.slice();
  const moved = assignLetter(run, p.lockIndex, 1 - p.lockBeam);
  assert.equal(moved, false, 'locked letter refuses reassignment');
  assert.deepEqual(run.assign, before);
  // ...but the canonical beam is already set, so the prism still solves.
  const r = solveCurrentByBest(run);
  assert.equal(r.ok, true);
});

test('determinism: same seed, same event log', () => {
  const logA = [];
  const runA = fixedRun();
  for (let k = 0; k < 6; k++) logA.push(solveCurrentByBest(runA));
  const runB = fixedRun();
  const logB = [];
  for (let k = 0; k < 6; k++) logB.push(solveCurrentByBest(runB));
  assert.deepEqual(logA, logB);
  assert.equal(runA.total, runB.total);
});
