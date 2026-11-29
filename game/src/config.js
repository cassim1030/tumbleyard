// TUMBLEYARD — a physics sandbox. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 664, pitFloorY: 700 };
export const GAP = { x0: 520, x1: 760 };
export const TOOLBAR_H = 64;
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const DAMPING = 0.999;
export const ITERATIONS = 10;

/** Parts budget for one build; clearing the yard refunds it in full. */
export const BUDGET = 120;

export const COST = {
  wood: 2, steel: 5, rope: 1, ball: 3, crate: 4, wheel: 6, boulder: 5, bomb: 8,
};

/** How far a beam end snaps to an existing joint or anchor, in pixels. */
export const SNAP = 26;
/** Longest single beam the player may drag out, in pixels. */
export const MAX_BEAM = 260;
/** Shortest beam worth keeping (shorter drags place nothing). */
export const MIN_BEAM = 24;

/** Break strain per material: (stretched length - rest) / rest at which it snaps. */
export const BREAK = { wood: 0.10, steel: 0.28, rope: 0.45 };

export const SCORE = { bridge: 500, tower: 400, crate: 100, cartRide: 25 };

/** The star the tower must reach: a built point held above this height wins. */
export const STAR = { x: 178, y: 400 };
/** The crate tower the player must knock down stands on the right cliff. */
export const CRATE_YARD = { x0: 960, x1: 1100 };

export const CART = { speed: 150, wheelR: 17, chassisW: 86, chassisH: 14 };

export const PALETTE = {
  skyTop: '#7ec8ee', skyMid: '#bfe6f7', skyLow: '#f7e8c8',
  hillFar: '#9db98a', hillNear: '#7da268',
  ground: '#8a6b48', groundTop: '#5d9b4a', pit: '#4a3826', cliff: '#6e5138',
  wood: '#b07a3e', woodDark: '#7d5527', steel: '#7f8ea3', steelDark: '#55627a',
  rope: '#d8c08a', ball: '#e5534b', crate: '#c98f4a', crateDark: '#9a6a2e',
  wheel: '#3a3f4a', boulder: '#8d8d94', bomb: '#22242c',
  panel: '#20242e', panelEdge: '#3a4152', text: '#f2f4f7', muted: '#aab2c0',
  accent: '#ffd23f', good: '#58d68d', bad: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'tumbleyard.best';
