// REFRACT renderer — DOM + SVG. Builds the page once, then syncs it from the run
// state on every change (render(run)). No game logic lives here: it reads state.js
// and engine.js and paints what they say.
//
// Layout (desktop 1280x720, responsive down to 390px wide):
//   HUD: REFRACT wordmark | PRISM n/6 + dots | SCORE | STREAK | TIMER
//   Stage: a glass prism (left) splits a white beam into Sinar Sian (cyan, above)
//     and Sinar Amber (amber, below) — two SVG beams, opacity 0.55, anchored off
//     the left and right edges so they never tangle, even at 8 letters.
//     Between them: the source letter tiles; above/below: the two beam rows where
//     assigned letters gather in order, as coloured chips.
//   Actions: REFRACT / HINT / SKIP + a feedback line (live multiplier, errors).
//   Overlays: title, tutorial, summary (win/loss), solve popup, skip flash.

import { STATES, preview } from './state.js';
import { BEAM_UP, BEAM_DOWN, multiplierName } from './engine.js';

const CYAN = '#22d3ee';
const AMBER = '#fbbf24';

export function createRenderer(root, cb) {
  root.innerHTML = `
  <div class="shell">
    <header class="hud">
      <div class="brand"><span class="prism-glyph" aria-hidden="true">◢</span><span class="brand-name">REFRACT</span><span class="brand-sub">split one word through glass</span></div>
      <div class="hud-mid"><div class="prism-label" id="hud-prism">PRISM 1/6</div><div class="dots" id="hud-dots"></div></div>
      <div class="hud-stats">
        <div class="stat"><span class="stat-label">SCORE</span><span class="stat-value" id="hud-score">0</span></div>
        <div class="stat"><span class="stat-label">STREAK</span><span class="stat-value" id="hud-streak">0</span></div>
        <div class="stat stat-time"><span class="stat-label">TIME</span><span class="stat-value" id="hud-time">60</span></div>
      </div>
    </header>
    <main class="stage" id="stage">
      <svg class="beams" id="beams" viewBox="0 0 1200 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="beamUpGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.25" stop-color="${CYAN}" stop-opacity="0.75"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0.55"/>
          </linearGradient>
          <linearGradient id="beamDownGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.25" stop-color="${AMBER}" stop-opacity="0.75"/><stop offset="1" stop-color="${AMBER}" stop-opacity="0.55"/>
          </linearGradient>
        </defs>
        <polygon class="prism" points="60,150 60,310 170,230" />
        <line x1="0" y1="230" x2="60" y2="230" class="ray-in" />
        <path class="ray ray-up" d="M 170 218 C 420 120, 800 96, 1200 84" stroke="url(#beamUpGrad)" />
        <path class="ray ray-down" d="M 170 242 C 420 340, 800 364, 1200 376" stroke="url(#beamDownGrad)" />
      </svg>
      <div class="beam-row beam-up" id="beam-up" aria-label="Sinar Sian, upper beam"></div>
      <div class="letters" id="letters" role="group" aria-label="Source word letters"></div>
      <div class="beam-row beam-down" id="beam-down" aria-label="Sinar Amber, lower beam"></div>
      <div class="crystal-note" id="crystal-note" hidden>◆ CRYSTAL LOCK — one letter is pinned to its beam</div>
      <div class="popup" id="popup" hidden></div>
      <div class="flash" id="flash" hidden></div>
    </main>
    <div class="feedback" id="feedback" role="status"></div>
    <div class="actions">
      <button class="btn btn-primary" id="btn-refract">Refract ⏎</button>
      <button class="btn" id="btn-hint">Hint −5s <span class="key">H</span></button>
      <button class="btn" id="btn-skip">Skip −10s <span class="key">S</span></button>
    </div>
    <div class="controls-note">Click a letter (or press 1–8) to move it between beams · Up/Down moves the focused letter · Enter refracts</div>
    <div class="overlay" id="overlay" hidden></div>
  </div>`;

  const el = (id) => root.querySelector(`#${id}`);
  const R = {
    root,
    hudPrism: el('hud-prism'),
    hudDots: el('hud-dots'),
    hudScore: el('hud-score'),
    hudStreak: el('hud-streak'),
    hudTime: el('hud-time'),
    stage: el('stage'),
    beamUp: el('beam-up'),
    beamDown: el('beam-down'),
    letters: el('letters'),
    crystalNote: el('crystal-note'),
    feedback: el('feedback'),
    btnRefract: el('btn-refract'),
    btnHint: el('btn-hint'),
    btnSkip: el('btn-skip'),
    overlay: el('overlay'),
    popup: el('popup'),
    flash: el('flash'),
  };

  R.btnRefract.addEventListener('click', () => cb.onRefract());
  R.btnHint.addEventListener('click', () => cb.onHint());
  R.btnSkip.addEventListener('click', () => cb.onSkip());
  R.overlay.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    if (t.dataset.act === 'play') cb.onPlay();
    if (t.dataset.act === 'howto') cb.onHowTo();
    if (t.dataset.act === 'again') cb.onAgain();
    if (t.dataset.act === 'title') cb.onTitle();
  });

  return R;
}

function chip(letter, beam) {
  const s = document.createElement('span');
  s.className = `chip ${beam === BEAM_UP ? 'chip-up' : 'chip-down'}`;
  s.textContent = letter;
  return s;
}

function renderTiles(R, run, cb) {
  const prism = run.prisms[run.prismIndex];
  R.letters.innerHTML = '';
  prism.word.split('').forEach((letter, i) => {
    const b = document.createElement('button');
    b.className = 'tile';
    b.type = 'button';
    b.textContent = letter;
    b.setAttribute('data-index', String(i));
    b.setAttribute('aria-label', `Letter ${i + 1}: ${letter}`);
    const assigned = run.assign[i];
    if (assigned === BEAM_UP) b.classList.add('to-up');
    if (assigned === BEAM_DOWN) b.classList.add('to-down');
    if (prism.lockIndex === i) {
      b.classList.add('locked');
      b.title = 'Crystal Lock — pinned to its beam';
    }
    b.addEventListener('click', () => cb.onTile(i));
    R.letters.appendChild(b);
  });
}
/** Sync the whole page from the run state. `cb` carries the input callbacks. */
export function render(R, run, cb) {
  const inGame = run.state === STATES.PLAYING || run.state === STATES.SOLVE_ANIM || run.state === STATES.SKIP_FLASH;

  // HUD
  R.hudPrism.textContent = `PRISM ${Math.min(run.prismIndex + 1, 6)}/6`;
  R.hudDots.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const d = document.createElement('span');
    d.className = 'dot' + (i < run.solved ? ' done' : i === run.prismIndex && inGame ? ' current' : '');
    R.hudDots.appendChild(d);
  }
  R.hudScore.textContent = run.score.toLocaleString('en-US');
  // During the solve popup the HUD shows the streak the player HAD when they hit
  // REFRACT (the popup's streak bonus is computed from the streak AFTER the solve,
  // which is what makes the cover's +2.750 come out right — see curation.md).
  const shownStreak = run.state === STATES.SOLVE_ANIM && run.lastSolve
    ? run.lastSolve.streakAfter - 1
    : run.streak;
  R.hudStreak.textContent = `×${shownStreak}`;
  renderTime(R, run);

  // Stage
  R.stage.classList.toggle('dim', !inGame);
  if (inGame) {
    const prism = run.prisms[run.prismIndex];
    renderTiles(R, run, cb);
    const pv = preview(run);
    R.beamUp.innerHTML = '';
    R.beamDown.innerHTML = '';
    if (pv.assigned) {
      [...pv.upper].forEach((ch) => R.beamUp.appendChild(chip(ch, BEAM_UP)));
      [...pv.lower].forEach((ch) => R.beamDown.appendChild(chip(ch, BEAM_DOWN)));
    } else {
      // Show assigned letters so far, in beam order.
      prism.word.split('').forEach((ch, i) => {
        if (run.assign[i] === BEAM_UP) R.beamUp.appendChild(chip(ch, BEAM_UP));
        if (run.assign[i] === BEAM_DOWN) R.beamDown.appendChild(chip(ch, BEAM_DOWN));
      });
    }
    R.crystalNote.hidden = prism.lockIndex < 0;
    // Feedback: live multiplier, or the last error.
    if (run.lastError) {
      R.feedback.textContent = `✕ ${run.lastError}`;
      R.feedback.className = 'feedback error';
    } else if (pv.assigned && pv.valid) {
      R.feedback.textContent = `WEAVE ${pv.multiplier.toFixed(1)}x — ${multiplierName(pv.multiplier)} · ${pv.crossings} crossings`;
      R.feedback.className = 'feedback good';
    } else if (pv.assigned) {
      R.feedback.textContent = `✕ ${pv.reason ?? ''}`;
      R.feedback.className = 'feedback error';
    } else {
      const left = run.assign.filter((a) => a === null).length;
      R.feedback.textContent = `${left} letter${left === 1 ? '' : 's'} still in the middle — every letter must join a beam.`;
      R.feedback.className = 'feedback';
    }
    const canAct = run.state === STATES.PLAYING;
    R.btnRefract.disabled = !canAct;
    R.btnHint.disabled = !canAct || run.hintsUsed >= 2;
    R.btnSkip.disabled = !canAct;
    R.btnHint.innerHTML = `Hint −5s <span class="key">H</span> <span class="muted">(${2 - run.hintsUsed} left)</span>`;
  }

  // Solve popup
  if (run.state === STATES.SOLVE_ANIM && run.lastSolve) {
    const s = run.lastSolve;
    R.popup.hidden = false;
    const chips = (word, cls) => [...word].map((ch) => `<span class="chip ${cls}">${ch}</span>`).join('');
    R.popup.innerHTML = `
      <div class="popup-score">+${s.total.toLocaleString('en-US')}</div>
      <div class="popup-mult">${multiplierName(s.multiplier)}</div>
      <div class="popup-words">${chips(s.upper, 'chip-up')}<span class="plus">+</span>${chips(s.lower, 'chip-down')}</div>
      <div class="popup-break">100 × ${s.word.length} × ${s.multiplier.toFixed(1)} = ${s.base.toLocaleString('en-US')}${s.symmetry ? ` + symmetry ${s.symmetry}` : ''}${s.streak ? ` + streak ${s.streak}` : ''}</div>`;
  } else {
    R.popup.hidden = true;
  }

  // Skip flash
  R.flash.hidden = run.state !== STATES.SKIP_FLASH;
  if (run.state === STATES.SKIP_FLASH) R.flash.textContent = 'SKIPPED −10s';

  // Overlays
  renderOverlay(R, run, cb);
}

/** Timer text only (called on a fast interval while playing). */
export function renderTime(R, run) {
  const t = Math.ceil(run.timeLeft);
  R.hudTime.textContent = `${t}s`;
  R.hudTime.parentElement.classList.toggle('low', t <= 15 && run.state === STATES.PLAYING);
}

function renderOverlay(R, run, cb) {
  const o = R.overlay;
  if (run.state === STATES.TITLE) {
    o.hidden = false;
    const best = Number(localStorage.getItem('refract-best') ?? 0);
    o.innerHTML = `
      <div class="panel title-panel">
        <div class="title-prism" aria-hidden="true">◢</div>
        <h1>REFRACT</h1>
        <p class="tagline">Split one word through glass into two interwoven words — never changing letter order.</p>
        <div class="title-example"><span class="chip chip-up">P</span><span class="chip chip-up">I</span><span class="chip chip-up">E</span><span class="chip chip-up">R</span> <span class="plus">+</span> <span class="chip chip-down">A</span><span class="chip chip-down">N</span><span class="chip chip-down">T</span><span class="chip chip-down">S</span></div>
        <p class="title-example-cap">PAINTERS → PIER + ANTS · 5 crossings · 3.0x FULL SPECTRUM · +2.750</p>
        <div class="title-buttons">
          <button class="btn btn-primary btn-big" data-act="play">▶ Play — 6 prisms</button>
          <button class="btn btn-big" data-act="howto">How to play</button>
        </div>
        <p class="title-foot">90 verified prisms · 11.728-word dictionary · 60 seconds on the clock${best ? ` · your best: ${best.toLocaleString('en-US')}` : ''}</p>
      </div>`;
    return;
  }
  if (run.state === STATES.TUTORIAL) {
    o.hidden = false;
    o.innerHTML = `
      <div class="panel howto-panel">
        <h2>How to play</h2>
        <ol class="howto-steps">
          <li><b>One word, two beams.</b> Each prism shows one source word. Send every letter to <span class="cyan">Sinar Sian</span> (above, cyan) or <span class="amber">Sinar Amber</span> (below, amber) — <b>without changing the letter order</b>.</li>
          <li><b>Both beams must be real words</b> (at least 3 letters each, no letter left over). Click a letter — or press <b>1–8</b> — to move it between beams; <b>Up/Down</b> moves the focused letter.</li>
          <li><b>Weave tight, score big.</b> A lazy single cut earns 1.0x. A 2–3 crossing weave earns 2.0x. A 4+ crossing weave earns <b>3.0x FULL SPECTRUM</b>. Equal-length beams add +150; every solve in a row adds +50 per streak step.</li>
          <li><b>Beat the clock.</b> 60 seconds, +8s per solve. Hint (−5s, max 2 per prism) reveals one letter. Skip (−10s) abandons a prism and breaks your streak. Tier-3 prisms carry a ◆ Crystal Lock — one letter pinned to its beam.</li>
        </ol>
        <div class="howto-example">
          <div class="howto-word">P A I N T E R S</div>
          <div class="howto-arrows">↗ P I E R &nbsp;·&nbsp; ↘ A N T S</div>
          <p>PAINTERS splits into PIER + ANTS — 5 crossings, 3.0x, +2.750 with streak 5.</p>
        </div>
        <div class="title-buttons">
          <button class="btn btn-primary btn-big" data-act="play">▶ Play</button>
          <button class="btn btn-big" data-act="title">← Back</button>
        </div>
      </div>`;
    return;
  }
  if (run.state === STATES.SUMMARY_WIN || run.state === STATES.SUMMARY_LOSS) {
    o.hidden = false;
    const win = run.state === STATES.SUMMARY_WIN;
    const best = Number(localStorage.getItem('refract-best') ?? 0);
    if (run.total > best) localStorage.setItem('refract-best', String(run.total));
    const rows = run.solves.map((s) => `
      <tr><td>${s.word}</td><td>${s.upper} + ${s.lower}</td><td>${s.multiplier.toFixed(1)}x</td><td class="num">+${s.total.toLocaleString('en-US')}</td></tr>`).join('');
    o.innerHTML = `
      <div class="panel summary-panel">
        <div class="rank rank-${run.rank}">${run.rank}</div>
        <h2>${win ? 'FULL SPECTRUM — YOU WIN' : 'THE LIGHT FADES'}</h2>
        <p class="summary-line">${run.solved}/6 prisms solved · ${run.skips} skipped · best streak ${Math.max(...run.solves.map((s) => s.streakAfter), 0)}</p>
        <table class="breakdown">
          <tr><th>Prism</th><th>Split</th><th>Weave</th><th>Score</th></tr>
          ${rows}
          <tr class="total-row"><td colspan="3">Time bonus (+10 × ${Math.round(run.timeLeft)}s left)</td><td class="num">+${run.timeBonus.toLocaleString('en-US')}</td></tr>
          <tr class="total-row"><td colspan="3"><b>TOTAL</b></td><td class="num"><b>${run.total.toLocaleString('en-US')}</b></td></tr>
        </table>
        <p class="summary-foot">Rank S needs 10.500+ with 6/6 solved and 0 skips. ${run.rank === 'S' ? 'You did it.' : 'Weave tighter — chase the 3.0x.'}</p>
        <div class="title-buttons">
          <button class="btn btn-primary btn-big" data-act="again">↻ Play again</button>
          <button class="btn btn-big" data-act="title">Title</button>
        </div>
      </div>`;
    return;
  }
  o.hidden = true;
  o.innerHTML = '';
}
