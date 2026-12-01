// Tidewick — every tuning number and colour in one place. The world is a fixed
// 2400x1600 island; the renderer shows a 1280x720 window that follows the player,
// so no rule below depends on the screen size.

export const WORLD = { width: 2400, height: 1600 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: dawn, day, dusk, then night. Survive until the dawn of day 4. */
export const DAY_SECONDS = 80;
export const DAY_PHASES = { dawnEnd: 10, dayEnd: 50, duskEnd: 62, nightEnd: 80 };
export const WIN_DAY = 4;

export const PLAYER = {
  radius: 20,
  speed: 265,
  gatherRange: 96,
  gatherSeconds: 0.8,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  hungerDrainPerSecond: 0.62,
  starveDamagePerSecond: 2.5,
  berryHunger: 30,
  berryHealth: 5,
  fireHealPerSecond: 1.6,
  shelterHealPerSecond: 3,
};

export const COST = {
  campfire: { wood: 5, stone: 3 },
  shelter: { wood: 8, stone: 4 },
};

export const BUILD = {
  fireRadius: 170,
  fireLightRadius: 260,
  shelterRadius: 120,
};

export const WOLF = {
  radius: 22,
  speed: 205,
  biteDamage: 12,
  biteCooldown: 1.1,
  /** Wolves keep this far from a lit campfire; they circle its edge instead. */
  fireKeepOut: 185,
  /** Wolves will not step inside a shelter's radius while the player hides there. */
  shelterKeepOut: 125,
};

export const NODE = {
  tree: { yieldWood: 3, hits: 3, respawnSeconds: 70 },
  rock: { yieldStone: 2, hits: 3, respawnSeconds: 80 },
  bush: { yieldBerry: 2, hits: 2, respawnSeconds: 55 },
  driftwood: { yieldWood: 2, hits: 1, respawnSeconds: 90 },
};

export const COUNTS = { trees: 14, rocks: 9, bushes: 7, driftwood: 6 };

export const PALETTE = {
  backdrop: '#0b1526',
  waterDeep: '#123a5c',
  waterShallow: '#1d6a8a',
  sand: '#d9c08a',
  sandWet: '#c2a86e',
  grass: '#5d8a46',
  grassDark: '#4c7539',
  grassLight: '#6f9c52',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f6b2f',
  treeLeafLight: '#3f8a3f',
  rock: '#8d9299',
  rockDark: '#6e737a',
  berry: '#c0392b',
  bushLeaf: '#2e7d32',
  driftwood: '#8a6d4b',
  playerSkin: '#e8b98a',
  playerShirt: '#c65f3d',
  playerHat: '#e3c878',
  wolf: '#3a3f4a',
  wolfDark: '#23262e',
  wolfEye: '#ffcf4d',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireOuter: '#e5532e',
  shelterCloth: '#b98a4e',
  shelterPole: '#7a5a34',
  panel: 'rgba(16, 24, 38, 0.88)',
  panelEdge: '#3d5a73',
  text: '#f2ede0',
  muted: '#b9c4c9',
  health: '#e5534b',
  healthBack: '#3a2020',
  hunger: '#f2a93b',
  hungerBack: '#3a2c18',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tidewick.best';
