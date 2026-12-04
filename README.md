# REFRACT: AFTERLIGHT — One word. Two hidden words.

[![make.fun](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Junior-Coding-ID/refract-word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Junior-Coding-ID/refract-word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

A word game for the make.fun bounty
[Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

**The twist:** pick letters for one word and the letters you leave behind
automatically form a second word. One word passes through the prism and splits
into two beams — cyan and amber. Tap a letter to move it to cyan; everything
else stays amber. Keep the original letter order. Both beams must be real
English words of the target length — and some words hide a second, different
split. Find it for an **Encore**.

Example: `PIRATE` → `PIE` + `RAT` — and also `PAT` + `IRE`. Two ways to split
one word.

## How to play
- **Tap a letter** (or press `1`–`8`) to move it between cyan and amber.
- **Check Split** (`Enter`) when both lanes match their target lengths.
  The game tells you right away: `✓ Valid word`, `Not in word list`,
  `One word found. Fix the other.`, or — only when it is really true —
  `One swap away`.
- **Hint** (`H`) suggests one move toward a valid split. It never plays for you.
- **Undo** (`U`) / **Reset** (`R`) cost nothing. No timer, no penalty for
  experimenting.
- 5 prisms per session (6, 6, 7, 8, 8 letters). The last prism is a mandatory
  Encore: two different splits or the run is not complete.
- Score: 1 star per solved prism + 1 star per prism solved without a hint
  (max 10). Ranks: 5–6 First Light, 7–8 Clear Spectrum, 9 Brilliant Spectrum,
  10 Perfect Spectrum.
- **Starter Spectrum** (onboarding, opens straight on the PIRATE puzzle),
  **Daily Spectrum** (5 puzzles picked deterministically from the date),
  **Free Play** (shuffled sessions). Results share as plain text, no answers,
  no spoilers. Fully offline, no account.

## Curation
41 puzzles, every one brute-force verified in-session (all 2^n assignments):
each has at least one valid split; Encore puzzles have at least two different
valid splits. Dictionary: ~3,000 familiar English words, 3–8 letters — no
obscure Scrabble-only words, no proper names. Run the checks yourself:

```sh
node tools/verify.mjs        # puzzle verification (41/41 pass)
node tests/test-engine.mjs   # engine tests (78 checks)
```

## Run it
No install, no network. Serve `game/` with any static server and open
`game/index.html`:

```sh
node serve.ts   # http://localhost:8080
```

Mouse, touch, and keyboard. `?shot=start|play|end&seed=1` stages the three
screenshot scenes; `?mode=daily` opens the Daily Spectrum.

## Layout
- `game/index.html` — page shell, prism stage, lanes, controls, results
- `game/styles.css` — all visuals (dark spectrum, cyan/amber light)
- `game/data/words.js` — game dictionary (~3,000 familiar words)
- `game/data/puzzles.js` — 41 verified puzzles (5 Starter + 36 pool)
- `game/src/engine.js` — pure logic: splits, validation, one-swap, hints, daily
- `game/src/ui.js` — DOM rendering, input, modes, Encore flow, share
- `game/src/main.js` — bootstrap
- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output`,
  writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the running game (the first is the cover)

## License
MIT — see `LICENSE`.
