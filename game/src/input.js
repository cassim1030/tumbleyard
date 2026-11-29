// Mouse, touch and keyboard input. The toolbar lives in the top bar and the
// action buttons in a strip on the right edge; everything else is the yard.
// Pointer positions are converted from the page into the 1280x720 logical
// field, so the game plays the same at any window size.
import { FIELD } from './config.js';
import { TOOLS as WORLD_TOOLS } from './world.js';

export const TOOL_LABELS = {
  grab: 'Grab', wood: 'Wood $2', steel: 'Steel $5', rope: 'Rope $1',
  ball: 'Ball $3', crate: 'Crate $4', wheel: 'Wheel $6', boulder: 'Rock $5',
  bomb: 'Bomb $8', erase: 'Erase',
};

/** The toolbar buttons, in logical coordinates. render.js draws these. */
export function toolbarButtons() {
  const buttons = [];
  let x = 168;
  for (const tool of WORLD_TOOLS) {
    buttons.push({ tool, x, y: 10, w: 88, h: 44 });
    x += 92;
  }
  return buttons;
}

/** The action buttons down the right edge of the yard. */
export function actionButtons() {
  const defs = [
    { id: 'play', label: 'II' },
    { id: 'cart', label: 'CART' },
    { id: 'quake', label: 'QUAKE' },
    { id: 'clear', label: 'CLEAR' },
  ];
  return defs.map((d, i) => ({ ...d, x: FIELD.width - 60, y: 84 + i * 62, w: 52, h: 52 }));
}

function inside(b, x, y) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

export function createInput(canvas, world, actions) {
  const state = { tool: 'wood', drag: null, grabbed: null, hover: null, mouse: { x: 0, y: 0, down: false } };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function onDown(event) {
    const p = toLogical(event);
    state.mouse = { x: p.x, y: p.y, down: true };
    actions.unlockSound();
    for (const b of toolbarButtons()) {
      if (inside(b, p.x, p.y)) {
        state.tool = b.tool;
        world.state.tool = b.tool;
        actions.click();
        return;
      }
    }
    for (const b of actionButtons()) {
      if (inside(b, p.x, p.y)) {
        if (b.id === 'play') actions.togglePlay();
        if (b.id === 'cart') actions.spawnCart();
        if (b.id === 'quake') actions.quake();
        if (b.id === 'clear') actions.clear();
        actions.click();
        return;
      }
    }
    if (p.y < 72) return;
    const tool = state.tool;
    if (tool === 'wood' || tool === 'steel' || tool === 'rope') {
      state.drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, material: tool };
    } else if (tool === 'ball') {
      world.addBall(p.x, p.y, 14, false);
      actions.click();
    } else if (tool === 'boulder') {
      world.addBall(p.x, p.y, 26, true);
      actions.thunk();
    } else if (tool === 'crate') {
      world.addCrate(p.x, p.y, 40, false);
      actions.click();
    } else if (tool === 'wheel') {
      world.addWheel(p.x, p.y);
      actions.click();
    } else if (tool === 'bomb') {
      world.addBomb(p.x, p.y);
      actions.click();
    } else if (tool === 'erase') {
      world.eraseAt(p.x, p.y);
      actions.click();
    } else if (tool === 'grab') {
      const near = world.physics.points.find((q) => !q.pinned && Math.hypot(q.x - p.x, q.y - p.y) < 34);
      if (near) state.grabbed = near;
    }
  }

  function onMove(event) {
    const p = toLogical(event);
    state.mouse = { x: p.x, y: p.y, down: state.mouse.down };
    state.hover = p;
    if (state.drag) { state.drag.x1 = p.x; state.drag.y1 = p.y; }
    if (state.grabbed) {
      state.grabbed.x = p.x;
      state.grabbed.y = p.y;
      state.grabbed.px = p.x;
      state.grabbed.py = p.y;
    }
  }

  function onUp(event) {
    const p = toLogical(event);
    state.mouse.down = false;
    if (state.drag) {
      const d = state.drag;
      if (world.placeBeam(d.x0, d.y0, d.x1, d.y1, d.material)) actions.click();
      state.drag = null;
    }
    state.grabbed = null;
  }

  function onKey(event) {
    const k = event.key.toLowerCase();
    if (k === ' ') { actions.togglePlay(); event.preventDefault(); return; }
    if (k === 'c') { actions.spawnCart(); return; }
    if (k === 'q') { actions.quake(); return; }
    if (k === 'r') { actions.clear(); return; }
    if (k === 'escape') { actions.toTitle(); return; }
    const index = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].indexOf(k);
    if (index >= 0 && index < WORLD_TOOLS.length) {
      state.tool = WORLD_TOOLS[index];
      world.state.tool = WORLD_TOOLS[index];
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  return state;
}
