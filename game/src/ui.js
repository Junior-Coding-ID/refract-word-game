// REFRACT: AFTERLIGHT — UI (fresh, written in-session).
// Renders engine state to the DOM, handles tap / keyboard input, modes
// (Starter / Daily / Free Play), Encore flow, results + share, and ?shot=
// states used for screenshots (start / play / end).
import {
  buildDictionary, lanesOf, laneStatus, allSplits, splitKey,
  isOneSwapAway, hintFor, rankFor, dailyPuzzles, shuffledPool, shareText,
} from "./engine.js";
import { WORDS } from "../data/words.js";
import { STARTER, POOL } from "../data/puzzles.js";

const dict = buildDictionary(WORDS);
const $ = (id) => document.getElementById(id);

const MODES = {
  starter: { name: "Starter Spectrum", puzzles: () => [...STARTER], dayLabel: "#001" },
  daily: { name: "Daily Spectrum", puzzles: () => dailyPuzzles(POOL, new Date()), dayLabel: "" },
  free: { name: "Free Play", puzzles: () => shuffledPool(POOL), dayLabel: "" },
};

const state = {
  mode: "starter",
  puzzles: [],
  round: 0,
  selected: new Set(),
  history: [],
  hintUsed: false,
  hintText: "",
  solved: false,
  foundSplits: new Set(),
  encoreDone: false,
  feedback: "",
  feedbackKind: "",
  stars: 0,
  solvedCount: 0,
  noHintCount: 0,
  encoresFound: 0,
  encoresTotal: 0,
  sessionDone: false,
  checkCount: 0,
};

function currentPuzzle() {
  return state.puzzles[state.round];
}

function dayLabel() {
  if (state.mode === "starter") return "#001";
  if (state.mode === "daily") {
    const d = new Date();
    return `#${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  }
  return `#${Math.floor(Math.random() * 900 + 100)}`;
}

function startMode(mode) {
  state.mode = mode;
  state.puzzles = MODES[mode].puzzles();
  state.round = 0;
  state.stars = 0;
  state.solvedCount = 0;
  state.noHintCount = 0;
  state.encoresFound = 0;
  state.encoresTotal = state.puzzles.filter((p) => p.encore).length;
  state.sessionDone = false;
  loadRound();
  render();
}

function loadRound() {
  const p = currentPuzzle();
  state.selected = new Set(p.preselect ?? []);
  state.history = [];
  state.hintUsed = false;
  state.hintText = "";
  state.solved = false;
  state.foundSplits = new Set();
  state.encoreDone = false;
  state.feedback = p.hint ?? "Tap letters to move them to cyan. The rest form amber automatically.";
  state.feedbackKind = "info";
  state.checkCount = 0;
}

function pushHistory() {
  state.history.push(new Set(state.selected));
  if (state.history.length > 200) state.history.shift();
}

function toggleLetter(i) {
  if (state.solved && state.encoreDone) return;
  if (state.solved && !currentPuzzle().encore) return;
  pushHistory();
  if (state.selected.has(i)) state.selected.delete(i);
  else state.selected.add(i);
  state.feedback = "";
  state.feedbackKind = "";
  state.hintText = "";
  render();
}

function undo() {
  const prev = state.history.pop();
  if (!prev) return;
  state.selected = prev;
  state.feedback = "";
  state.hintText = "";
  render();
}

function resetRound() {
  pushHistory();
  loadRound();
  render();
}

function useHint() {
  const p = currentPuzzle();
  const hint = hintFor(p.source, state.selected, p.cyan, p.amber, dict);
  if (!hint) {
    state.hintText = state.solved ? "Already solved — look for another split!" : "No hint available.";
    render();
    return;
  }
  state.hintUsed = true;
  state.hintText = `Hint: ${hint.text}.`;
  render();
}

function checkSplit() {
  const p = currentPuzzle();
  const { cyan, amber } = lanesOf(p.source, state.selected);
  const cs = laneStatus(cyan, p.cyan, dict);
  const as = laneStatus(amber, p.amber, dict);
  state.checkCount++;
  if (cs.kind !== "valid" || as.kind !== "valid") {
    if (cs.kind === "valid" || as.kind === "valid") {
      state.feedback = `One word found. Fix the other — ${cs.kind === "valid" ? "amber" : "cyan"} is not a word yet.`;
    } else if (isOneSwapAway(p.source, state.selected, p.cyan, p.amber, dict)) {
      state.feedback = "One swap away — swap one cyan letter with one amber letter.";
    } else {
      state.feedback = "Not a split yet — both words must be in the word list.";
    }
    state.feedbackKind = "warn";
    render();
    return;
  }
  // Both lanes valid: a real split.
  const key = splitKey(cyan, amber);
  const isNew = !state.foundSplits.has(key);
  state.foundSplits.add(key);
  if (!state.solved) {
    state.solved = true;
    state.solvedCount++;
    state.stars += 1;
    if (!state.hintUsed) {
      state.stars += 1;
      state.noHintCount++;
    }
  }
  const foundDistinct = state.foundSplits.size;
  if (p.encore && foundDistinct >= 2 && !state.encoreDone) {
    state.encoreDone = true;
    state.encoresFound++;
    state.feedback = "Encore discovered! A second way to split this word.";
    state.feedbackKind = "encore";
  } else if (p.encore && foundDistinct === 1) {
    state.feedback = "Perfect split! This word hides another split — find it for an Encore.";
    state.feedbackKind = "good";
  } else {
    state.feedback = "Perfect split!";
    state.feedbackKind = "good";
  }
  render();
}

function nextRound() {
  if (state.round + 1 >= state.puzzles.length) {
    finishSession();
    return;
  }
  state.round++;
  loadRound();
  render();
}

function finishSession() {
  state.sessionDone = true;
  try {
    const bestKey = `afterlight-best-${state.mode}`;
    const prev = Number(localStorage.getItem(bestKey) ?? 0);
    if (state.stars > prev) localStorage.setItem(bestKey, String(state.stars));
  } catch {
    // Storage unavailable: the game still works, nothing is lost in-session.
  }
  render();
}

function playAgain() {
  startMode(state.mode);
}

// ---- rendering ----

function laneHtml(word, target, dictRef, lane) {
  const st = laneStatus(word, target, dictRef);
  const tiles = word.split("").map((ch) => `<span class="tile ${lane}">${ch}</span>`).join("")
    || `<span class="tile empty ${lane}">–</span>`;
  return `
    <div class="lane ${lane} ${st.kind}">
      <div class="lane-head"><span class="lane-name">${lane.toUpperCase()}</span>
        <span class="lane-count">${word.length}/${target}</span></div>
      <div class="lane-word">${tiles}</div>
      <div class="lane-status">${st.text}</div>
    </div>`;
}

function render() {
  const p = currentPuzzle();
  const { cyan, amber } = lanesOf(p.source, state.selected);
  const cs = laneStatus(cyan, p.cyan, dict);
  const as = laneStatus(amber, p.amber, dict);
  const canCheck = cs.kind !== "short" && cs.kind !== "over" && as.kind !== "short" && as.kind !== "over";

  $("mode-name").textContent = MODES[state.mode].name.toUpperCase();
  $("round-label").textContent = `Round ${String(state.round + 1).padStart(2, "0")} / 05`;
  $("stars-label").textContent = `${state.stars} / 10 ★`;
  document.querySelectorAll(".mode-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === state.mode);
  });

  // Source letters.
  $("source-row").innerHTML = p.source.split("").map((ch, i) => {
    const sel = state.selected.has(i);
    return `<button class="letter ${sel ? "cyan" : "amber"}" data-i="${i}" aria-label="letter ${ch} ${sel ? "cyan" : "amber"}">${ch}</button>`;
  }).join("");
  document.querySelectorAll("#source-row .letter").forEach((btn) => {
    btn.addEventListener("click", () => toggleLetter(Number(btn.dataset.i)));
  });

  $("lanes").innerHTML = laneHtml(cyan, p.cyan, dict, "cyan") + laneHtml(amber, p.amber, dict, "amber");

  // Feedback.
  const fb = $("feedback");
  const hintLine = state.hintText ? `<div class="hint-line">${state.hintText}</div>` : "";
  fb.className = `feedback ${state.feedbackKind}`;
  fb.innerHTML = (state.feedback ? `<div>${state.feedback}</div>` : "") + hintLine;

  // Controls.
  $("btn-check").disabled = !canCheck || (state.solved && (!currentPuzzle().encore || state.encoreDone));
  $("btn-check").textContent = state.solved && currentPuzzle().encore && !state.encoreDone
    ? "Check Encore Split" : "Check Split";
  $("btn-undo").disabled = state.history.length === 0;
  const encoreNeeded = currentPuzzle().encoreRequired && !state.encoreDone;
  const nextBtn = $("btn-next");
  if (state.solved && !encoreNeeded) {
    nextBtn.hidden = false;
    nextBtn.textContent = state.round + 1 >= state.puzzles.length ? "See Results" : "Next Prism →";
  } else {
    nextBtn.hidden = true;
  }
  $("encore-note").textContent = encoreNeeded
    ? "★ Encore required: find a second, different split to finish this prism."
    : (currentPuzzle().encore && state.solved && !state.encoreDone
      ? "★ Encore available: this word splits a second way. Find it!"
      : "");

  // Progress dots.
  $("progress").innerHTML = state.puzzles.map((_, i) => {
    const cls = i < state.round ? "done" : i === state.round ? "now" : "";
    return `<span class="dot ${cls}">${i + 1}</span>`;
  }).join("");

  // Results.
  const res = $("results");
  if (state.sessionDone) {
    const rank = rankFor(state.stars);
    res.hidden = false;
    $("result-stars").textContent = `${state.stars} / 10`;
    $("result-rank").textContent = rank;
    $("result-lines").innerHTML = `
      <div>${state.solvedCount}/5 splits solved</div>
      <div>${state.noHintCount}/5 without hints</div>
      <div>Encore: ${state.encoresFound}/${state.encoresTotal}</div>`;
    $("share-text").value = shareText(MODES[state.mode].name, dayLabel(), state.stars, state.solvedCount, state.noHintCount, state.encoresFound, state.encoresTotal);
    $("board").hidden = true;
  } else {
    res.hidden = true;
    $("board").hidden = false;
  }
}

function copyShare() {
  const ta = $("share-text");
  ta.select();
  try {
    navigator.clipboard?.writeText(ta.value);
  } catch {
    document.execCommand("copy");
  }
  $("btn-copy").textContent = "Copied!";
  setTimeout(() => { $("btn-copy").textContent = "Copy Result"; }, 1500);
}

// ---- shots (?shot=start|play|end&seed=1) for screenshots ----

function applyShot() {
  const q = new URLSearchParams(location.search);
  const mode = q.get("mode");
  if (mode === "daily" || mode === "free") startMode(mode);
  const shot = q.get("shot");
  if (!shot) return;
  if (shot === "play") {
    // Round 4 (PAINTERS) with a complete valid split staged, ready to check.
    startMode("starter");
    state.round = 3;
    loadRound();
    state.selected = new Set([0, 2, 5, 6]); // P I E R -> PIER + ANTS
    state.feedback = "Both words look valid — press Check Split to confirm.";
    state.feedbackKind = "info";
  } else if (shot === "end") {
    startMode("starter");
    state.stars = 9;
    state.solvedCount = 5;
    state.noHintCount = 4;
    state.encoresFound = 2;
    state.encoresTotal = 3;
    state.sessionDone = true;
  }
  // shot=start is the default: Starter round 1, P and I pre-selected.
  render();
}

// ---- boot ----

function boot() {
  document.querySelectorAll(".mode-tab").forEach((b) => {
    b.addEventListener("click", () => startMode(b.dataset.mode));
  });
  $("btn-check").addEventListener("click", checkSplit);
  $("btn-undo").addEventListener("click", undo);
  $("btn-hint").addEventListener("click", useHint);
  $("btn-reset").addEventListener("click", resetRound);
  $("btn-next").addEventListener("click", nextRound);
  $("btn-copy").addEventListener("click", copyShare);
  $("btn-again").addEventListener("click", playAgain);
  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT")) return;
    if (e.key >= "1" && e.key <= "8") {
      const i = Number(e.key) - 1;
      if (i < currentPuzzle().source.length) toggleLetter(i);
    } else if (e.key === "Enter") {
      if (!$("btn-check").disabled) checkSplit();
    } else if (e.key === "u" || e.key === "U") undo();
    else if (e.key === "h" || e.key === "H") useHint();
    else if (e.key === "r" || e.key === "R") resetRound();
  });
  startMode("starter");
  applyShot();
}

boot();
