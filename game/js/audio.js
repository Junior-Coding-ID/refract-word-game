// REFRACT audio — procedural WebAudio sounds (no audio files, no network).
// Everything is a short oscillator blip with an exponential gain envelope.
// The context is created lazily on the first user gesture (browsers block audio
// before that); every function is a no-op when audio is unavailable or muted.

let ctx = null;
let muted = false;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

/** Call from any user gesture so later sounds are allowed to play. */
export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(m) {
  muted = m;
}

function blip(freq, dur, type = 'sine', vol = 0.12, when = 0) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  try {
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // Audio is decoration; never break the game for it.
  }
}

export function clickSound() {
  blip(660, 0.06, 'sine', 0.06);
}

export function assignUpSound() {
  blip(520, 0.09, 'sine', 0.1);
  blip(780, 0.09, 'sine', 0.08, 0.04);
}

export function assignDownSound() {
  blip(392, 0.09, 'sine', 0.1);
  blip(262, 0.09, 'sine', 0.08, 0.04);
}

export function errorSound() {
  blip(160, 0.18, 'sawtooth', 0.07);
}

export function hintSound() {
  blip(880, 0.1, 'triangle', 0.09);
}

export function solveSound(multiplier) {
  // A rising arpeggio; higher multipliers get a longer, brighter tail.
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const count = multiplier >= 3.0 ? 4 : multiplier >= 2.0 ? 3 : 2;
  for (let i = 0; i < count; i++) blip(notes[i], 0.16, 'triangle', 0.11, i * 0.07);
  if (multiplier >= 3.0) blip(1318.5, 0.3, 'sine', 0.1, 0.28);
}

export function winSound() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, i) => blip(f, 0.25, 'triangle', 0.11, i * 0.09));
}

export function loseSound() {
  blip(392, 0.3, 'sine', 0.09);
  blip(311, 0.4, 'sine', 0.09, 0.2);
}
