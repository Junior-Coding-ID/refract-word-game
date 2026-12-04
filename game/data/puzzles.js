// REFRACT: AFTERLIGHT — puzzle dataset (fresh, curated in-session).
// Every puzzle: one source word, a cyan target length and an amber target length.
// A split is valid when both lanes are words in the game dictionary and match the
// targets. Every puzzle below was brute-force verified in-session (tools/verify.mjs):
// each has >= 1 valid split; Encore puzzles have >= 2 distinct valid splits.
//
// STARTER SPECTRUM — the fixed onboarding run, round 1 first screen:
//   R1 PIRATE (P,I pre-selected): PIE + RAT, Encore PAT + IRE
//   R2 CARTON: CAR + TON, Encore ART + CON
//   R3 PAINTER: ANT + PIER
//   R4 PAINTERS: PIER + ANTS
//   R5 SNOWBALL (mandatory Encore): SNOW + BALL, Encore SNOB + WALL
export const STARTER = [
  { source: "PIRATE", cyan: 3, amber: 3, preselect: [0, 1], encore: true,
    hint: "P and I are selected for you. Tap one more letter to make two 3-letter words." },
  { source: "CARTON", cyan: 3, amber: 3, encore: true },
  { source: "PAINTER", cyan: 3, amber: 4, encore: false },
  { source: "PAINTERS", cyan: 4, amber: 4, encore: false },
  { source: "SNOWBALL", cyan: 4, amber: 4, encore: true, encoreRequired: true },
];

// DAILY / FREE-PLAY POOL — 25 puzzles. Daily Spectrum picks 5 deterministically
// from the date; Free Play shuffles the pool. All familiar words, 1-3 valid splits.
export const POOL = [
  // 6 letters, 3 + 3
  { source: "SUNDAY", cyan: 3, amber: 3 },
  { source: "SATURN", cyan: 3, amber: 3 },
  { source: "CAMERA", cyan: 3, amber: 3 },
  { source: "HIDDEN", cyan: 3, amber: 3 },
  { source: "LEGEND", cyan: 3, amber: 3 },
  { source: "POTION", cyan: 3, amber: 3 },
  { source: "COPPER", cyan: 3, amber: 3 },
  { source: "PEANUT", cyan: 3, amber: 3 },
  { source: "TEAPOT", cyan: 3, amber: 3 },
  { source: "SUPPER", cyan: 3, amber: 3 },
  { source: "WONTON", cyan: 3, amber: 3 },
  { source: "DONKEY", cyan: 3, amber: 3 },
  // 7 letters, 3 + 4
  { source: "DUNGEON", cyan: 3, amber: 4 },
  { source: "VAMPIRE", cyan: 3, amber: 4 },
  { source: "SEASIDE", cyan: 3, amber: 4 },
  { source: "RAINBOW", cyan: 3, amber: 4 },
  { source: "FIREFLY", cyan: 3, amber: 4 },
  { source: "LADYBUG", cyan: 3, amber: 4 },
  { source: "BEEHIVE", cyan: 3, amber: 4 },
  { source: "PANCAKE", cyan: 3, amber: 4 },
  { source: "POPCORN", cyan: 3, amber: 4 },
  { source: "EGGROLL", cyan: 3, amber: 4 },
  { source: "CATFISH", cyan: 3, amber: 4 },
  { source: "COCONUT", cyan: 3, amber: 4 },
  { source: "DESKTOP", cyan: 3, amber: 4 },
  { source: "OVERLAP", cyan: 3, amber: 4 },
  { source: "SCARLET", cyan: 3, amber: 4 },
  { source: "BLANKET", cyan: 3, amber: 4 },
  // 8 letters, 4 + 4
  { source: "NOTEBOOK", cyan: 4, amber: 4 },
  { source: "DUMPLING", cyan: 4, amber: 4 },
  { source: "FIREWORK", cyan: 4, amber: 4 },
  { source: "BOOKCASE", cyan: 4, amber: 4 },
  { source: "RAINCOAT", cyan: 4, amber: 4 },
  { source: "PAINTING", cyan: 4, amber: 4 },
  { source: "BACKFIRE", cyan: 4, amber: 4 },
  { source: "STARFISH", cyan: 4, amber: 4 },
];
