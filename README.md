# REFRACT — Split one word through glass into two interwoven words

[![make.fun](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Junior-Coding-ID/refract-word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Junior-Coding-ID/refract-word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

A word game for the make.fun bounty
[Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

**The twist:** one word passes through a glass prism and splits into two beams of
light — Sinar Sian (cyan, above) and Sinar Amber (amber, below). Send every letter
of the source word to one of the two beams **without changing the letter order**.
Both beams must be valid English words (at least 3 letters each, no letter left
over). The tighter the weave, the bigger the score: a lazy single cut earns 1.0x,
a 2–3 crossing weave earns 2.0x, a 4+ crossing weave earns 3.0x.

Example: `PAINTERS` → `PIER` + `ANTS` — 5 crossings, 3.0x FULL SPECTRUM, +2.750.

## How to play
- **Click a letter** (or press `1`–`8`) to send it to the other beam. `↑`/`↓` also move
  the focused letter between beams.
- **REFRACT** (`Enter`) when both beams read as real words. **Hint** (`H`, −5s, max 2
  per prism) reveals one letter's beam. **Skip** (`S`, −10s) abandons the prism.
- 6 prisms per run (6, 6, 7, 7, 8, 8 letters — the 8-letter prisms have 1 Crystal
  Lock, a letter pinned to its beam). Timer starts at 60s (max 75s), +8s per solve.
- Score per solve: `100 × length × multiplier + 150` (equal-length beams) `+ 50 ×
  (streak − 1)`; at the end of the run, `+ 10 × seconds left`. Rank **S** at 10.500+
  with 6/6 solved and 0 skips, **A** at 7.500–10.499, **B** below.
- All 90 puzzle words are brute-force verified (2^n splits each): every one has at
  least one valid split and **no** single-cut lazy solution. Dictionary: 11.728
  English words, 3–7 letters. See `curation.md` in the build notes.

## Run it
No install, no network. Serve `game/` with any static server and open
`game/index.html` in desktop Chrome:

```sh
node serve.ts   # http://localhost:8080
```

Keyboard and mouse. Sound is synthesized in the browser (WebAudio, no audio files).

## Layout
- `game/index.html` — page shell, HUD, prism stage, SVG light beams
- `game/styles.css` — all visuals (dark glass, cyan/amber light)
- `game/data/puzzles.js` — 90 verified puzzle words (30/30/30)
- `game/data/dictionary.js` — 11.728-word dictionary (packed string)
- `game/js/engine.js` — split validation, crossings, multiplier, scoring
- `game/js/state.js` — state machine + run state + timer
- `game/js/renderer.js` — DOM + SVG rendering
- `game/js/audio.js` — procedural WebAudio sounds
- `game/js/shots.js` — deterministic screenshot scenes (`?shot=`)
- `game/js/main.js` — bootstrap + input
- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output`, writes
  `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game (the first is the cover)

## License
MIT — see `LICENSE`.
