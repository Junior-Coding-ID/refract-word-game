// REFRACT bootstrap — wires the run state, the renderer and the sounds together.
// Normal play: a shuffled run (seeded from the clock). Screenshot mode (?shot=):
// a frozen deterministic scene, no timer, for the dossier screenshots.
//   ?shot=title  — title screen
//   ?shot=play   — mid-play, prism 2, three letters placed
//   ?shot=cover  — prism 5 (PAINTERS) just solved: +2.750, 3.0x FULL SPECTRUM
//   ?shot=end    — summary of a perfect run (rank S)
//   ?seed=N      — fixes the shuffle seed (default: clock)

import { PUZZLES } from '../data/puzzles.js';
import { WORD_SET } from '../data/dictionary.js';
import {
  STATES,
  createRun,
  startRun,
  showTutorial,
  backToTitle,
  assignLetter,
  toggleLetter,
  submitSolve,
  useHint,
  skipPrism,
  settle,
  tick,
} from './state.js';
import { BEAM_UP, BEAM_DOWN } from './engine.js';
import { createRenderer, render, renderTime } from './renderer.js';
import {
  unlockAudio,
  clickSound,
  assignUpSound,
  assignDownSound,
  errorSound,
  hintSound,
  solveSound,
  winSound,
  loseSound,
} from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') ?? '');
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : (Date.now() % 2147483647);

const app = document.getElementById('app');
const run = createRun(PUZZLES, { seed, dict: WORD_SET, shuffle: shotName === null });
let focusedTile = 0;
let settleTimer = null;

const cb = {
  onTile(i) {
    if (run.state !== STATES.PLAYING) return;
    unlockAudio();
    focusedTile = i;
    const before = run.assign[i];
    toggleLetter(run, i);
    const after = run.assign[i];
    if (after === BEAM_UP) assignUpSound();
    else if (after === BEAM_DOWN) assignDownSound();
    else if (before !== null) clickSound();
    render(R, run, cb);
  },
  onRefract() {
    if (run.state !== STATES.PLAYING) return;
    unlockAudio();
    const r = submitSolve(run);
    if (!r.ok) {
      errorSound();
      render(R, run, cb);
      return;
    }
    solveSound(r.multiplier);
    render(R, run, cb);
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settle(run);
      if (run.state === STATES.SUMMARY_WIN) winSound();
      if (run.state === STATES.SUMMARY_LOSS) loseSound();
      render(R, run, cb);
    }, 1400);
  },
  onHint() {
    if (run.state !== STATES.PLAYING) return;
    unlockAudio();
    const h = useHint(run);
    if (!h.ok) {
      errorSound();
      run.lastError = h.reason;
      render(R, run, cb);
      return;
    }
    hintSound();
    focusedTile = h.index;
    render(R, run, cb);
  },
  onSkip() {
    if (run.state !== STATES.PLAYING) return;
    unlockAudio();
    const s = skipPrism(run);
    if (!s.ok) return;
    render(R, run, cb);
    if (s.timedOut) {
      loseSound();
      return;
    }
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settle(run);
      if (run.state === STATES.SUMMARY_LOSS) loseSound();
      render(R, run, cb);
    }, 800);
  },
  onPlay() {
    unlockAudio();
    clickSound();
    clearTimeout(settleTimer);
    startRun(run);
    focusedTile = 0;
    render(R, run, cb);
  },
  onHowTo() {
    unlockAudio();
    clickSound();
    showTutorial(run);
    render(R, run, cb);
  },
  onTitle() {
    unlockAudio();
    clickSound();
    clearTimeout(settleTimer);
    backToTitle(run);
    render(R, run, cb);
  },
  onAgain() {
    unlockAudio();
    clickSound();
    clearTimeout(settleTimer);
    startRun(run);
    focusedTile = 0;
    render(R, run, cb);
  },
};

const R = createRenderer(app, cb);

if (shotName) {
  // Frozen scene: stage it, paint once, never tick the timer.
  stageShot(shotName, run);
  render(R, run, cb);
  document.title = `REFRACT — shot ${shotName}`;
  window.__shotReady = true;
} else {
  render(R, run, cb);
  // Timer loop (PLAYING only; tick() ignores every other state).
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (run.state === STATES.PLAYING) {
      const out = tick(run, dt);
      renderTime(R, run);
      if (out === 'timeout') {
        clearTimeout(settleTimer);
        loseSound();
        render(R, run, cb);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('keydown', (e) => {
  if (shotName) return;
  if (run.state === STATES.PLAYING) {
    const prism = run.prisms[run.prismIndex];
    if (e.key >= '1' && e.key <= '8') {
      const i = Number(e.key) - 1;
      if (i < prism.word.length) {
        e.preventDefault();
        cb.onTile(i);
      }
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      focusedTile = (focusedTile + (e.key === 'ArrowRight' ? 1 : -1) + prism.word.length) % prism.word.length;
      const tiles = app.querySelectorAll('.tile');
      if (tiles[focusedTile]) tiles[focusedTile].focus();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      unlockAudio();
      assignLetter(run, focusedTile, e.key === 'ArrowUp' ? BEAM_UP : BEAM_DOWN);
      if (e.key === 'ArrowUp') assignUpSound();
      else assignDownSound();
      render(R, run, cb);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      cb.onRefract();
      return;
    }
    if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      cb.onHint();
      return;
    }
    if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      cb.onSkip();
      return;
    }
  }
  if ((e.key === 'Enter' || e.key === ' ') && (run.state === STATES.TITLE || run.state === STATES.TUTORIAL)) {
    e.preventDefault();
    cb.onPlay();
  }
});
