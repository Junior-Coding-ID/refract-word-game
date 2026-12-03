// Tests for game/js/engine.js — pure wordplay logic (no DOM, no timer).
// Ground truth comes from the curation audit (curation.md / data/curation-result.json).
// Run: node tests/test-engine.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEAM_UP,
  BEAM_DOWN,
  crossingsOf,
  multiplierFor,
  beamWords,
  validateSplit,
  scoreSolve,
  rankFor,
  bestSplit,
} from '../game/js/engine.js';
import { WORD_SET } from '../game/data/dictionary.js';

// PAINTERS -> PIER + ANTS, assignment up/down per letter:
// P(up) A(down) I(up) N(down) T(down) E(up) R(up) S(down)
const PAINTERS = 'PAINTERS';
const PAINTERS_BEST = [BEAM_UP, BEAM_DOWN, BEAM_UP, BEAM_DOWN, BEAM_DOWN, BEAM_UP, BEAM_UP, BEAM_DOWN];

test('crossingsOf counts beam switches', () => {
  assert.equal(crossingsOf(PAINTERS_BEST), 5);
  assert.equal(crossingsOf([0, 0, 0, 1, 1, 1]), 1, 'single cut = 1 crossing');
  assert.equal(crossingsOf([0, 1, 0, 1, 0, 1]), 5, 'full alternation');
  assert.equal(crossingsOf([0, 0, 0, 0, 0, 0]), 0, 'all one beam');
});

test('multiplierFor bands', () => {
  assert.equal(multiplierFor(0), 1.0);
  assert.equal(multiplierFor(1), 1.0);
  assert.equal(multiplierFor(2), 2.0);
  assert.equal(multiplierFor(3), 2.0);
  assert.equal(multiplierFor(4), 3.0);
  assert.equal(multiplierFor(5), 3.0);
  assert.equal(multiplierFor(7), 3.0);
});

test('beamWords preserves letter order', () => {
  const [up, down] = beamWords(PAINTERS, PAINTERS_BEST);
  assert.equal(up, 'PIER');
  assert.equal(down, 'ANTS');
});

test('validateSplit accepts the cover split', () => {
  const r = validateSplit(PAINTERS, PAINTERS_BEST, WORD_SET);
  assert.equal(r.ok, true);
  assert.equal(r.upper, 'PIER');
  assert.equal(r.lower, 'ANTS');
  assert.equal(r.crossings, 5);
  assert.equal(r.multiplier, 3.0);
  assert.equal(r.symmetric, true);
});

test('validateSplit rejects a short beam', () => {
  // Everything up: lower beam empty.
  const r = validateSplit(PAINTERS, [0, 0, 0, 0, 0, 0, 0, 0], WORD_SET);
  assert.equal(r.ok, false);
  assert.match(r.reason, /short/i);
});

test('validateSplit rejects a non-word beam', () => {
  // P,A,I,N up; T,E,R,S down -> PAIN + TERS (TERS is not a word).
  const r = validateSplit(PAINTERS, [0, 0, 0, 0, 1, 1, 1, 1], WORD_SET);
  assert.equal(r.ok, false);
  assert.match(r.reason, /not a word/i);
});

test('validateSplit accepts a lazy single-cut at 1.0x', () => {
  // FRIENDS -> FRI + ENDS is a valid single-cut (verified in the curation audit).
  const r = validateSplit('FRIENDS', [0, 0, 0, 1, 1, 1, 1], WORD_SET);
  assert.equal(r.ok, true);
  assert.equal(r.upper, 'FRI');
  assert.equal(r.lower, 'ENDS');
  assert.equal(r.crossings, 1);
  assert.equal(r.multiplier, 1.0);
});

test('scoreSolve: the cover number +2.750', () => {
  // PAINTERS, 3.0x, symmetric, streak 4 -> 5 after this solve:
  // 100*8*3.0 = 2400 + 150 + 50*(5-1) = 200  => 2750.
  const s = scoreSolve({ length: 8, multiplier: 3.0, symmetric: true, streakAfter: 5 });
  assert.deepEqual(s, { base: 2400, symmetry: 150, streak: 200, total: 2750 });
});

test('scoreSolve: first solve, lazy 1.0x, asymmetric', () => {
  const s = scoreSolve({ length: 6, multiplier: 1.0, symmetric: false, streakAfter: 1 });
  assert.deepEqual(s, { base: 600, symmetry: 0, streak: 0, total: 600 });
});

test('scoreSolve: 2.0x symmetric, streak 3', () => {
  const s = scoreSolve({ length: 7, multiplier: 2.0, symmetric: false, streakAfter: 3 });
  assert.deepEqual(s, { base: 1400, symmetry: 0, streak: 100, total: 1500 });
});

test('rankFor thresholds', () => {
  assert.equal(rankFor({ total: 10500, solved: 6, skips: 0 }), 'S');
  assert.equal(rankFor({ total: 14000, solved: 6, skips: 0 }), 'S');
  assert.equal(rankFor({ total: 10500, solved: 6, skips: 1 }), 'A', 'a skip blocks S');
  assert.equal(rankFor({ total: 10500, solved: 5, skips: 0 }), 'A', '5/6 blocks S');
  assert.equal(rankFor({ total: 10499, solved: 6, skips: 0 }), 'A');
  assert.equal(rankFor({ total: 7500, solved: 6, skips: 0 }), 'A');
  assert.equal(rankFor({ total: 7499, solved: 6, skips: 0 }), 'B');
  assert.equal(rankFor({ total: 0, solved: 0, skips: 6 }), 'B');
});

test('bestSplit finds the cover split and is deterministic', () => {
  const a = bestSplit(PAINTERS, WORD_SET);
  const b = bestSplit(PAINTERS, WORD_SET);
  assert.deepEqual(a, b, 'deterministic');
  // Either beam order is a valid best split (PIER+ANTS or ANTS+PIER).
  assert.deepEqual([a.upper, a.lower].sort(), ['ANTS', 'PIER']);
  assert.equal(a.crossings, 5);
  assert.equal(a.multiplier, 3.0);
});

test('bestSplit returns null when no split exists', () => {
  // ARRESTED has zero valid splits under the strict dictionary (curation audit).
  assert.equal(bestSplit('ARRESTED', WORD_SET), null);
});

test('dictionary size sanity', () => {
  assert.ok(WORD_SET.size >= 11000 && WORD_SET.size <= 12500, `size ${WORD_SET.size}`);
  assert.ok(WORD_SET.has('pier'));
  assert.ok(WORD_SET.has('ants'));
  assert.ok(!WORD_SET.has('fbi'), 'junk abbreviations excluded');
  assert.ok(!WORD_SET.has('rss'), 'junk abbreviations excluded');
});
