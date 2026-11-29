// TUMBLEYARD — entry point. Wires the world, the renderer, input and sound
// together, runs the fixed-step loop, and stages screenshot scenes when the
// page is opened with ?shot=start|play|end|chaos&seed=N.
import { FIELD, STEP } from './config.js';
import { makeRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 1) || 1;
const random = shotName ? makeRandom(seed) : makeRandom((Date.now() ^ 0x9e3779b9) >>> 0);

const world = createWorld(random);
const renderer = createRenderer(canvas);
const sound = createSound();
let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number(localStorage.getItem('tumbleyard.best') ?? 0) || 0;
} catch { best = 0; }
world.state.best = best;

const input = createInput(canvas, world, {
  unlockSound() { sound.unlock(); },
  click() { sound.click(); },
  thunk() { sound.thunk(); },
  togglePlay() {
    world.state.running = !world.state.running;
    if (screen === SCREEN_TITLE) screen = SCREEN_PLAY;
  },
  spawnCart() {
    world.spawnCart();
    if (screen === SCREEN_TITLE) screen = SCREEN_PLAY;
  },
  quake() { world.quake(); sound.thunk(); },
  clear() {
    world.reset();
    screen = SCREEN_PLAY;
  },
  toTitle() { screen = SCREEN_TITLE; },
});

// The first click on the title card starts the game instead of building.
window.addEventListener('pointerdown', (event) => {
  if (screen !== SCREEN_TITLE) return;
  if (event.target !== canvas) return;
  screen = SCREEN_PLAY;
  sound.unlock();
  event.stopPropagation();
}, true);

function onEvents(events) {
  if (events & 1) sound.crack();
  if (events & 4) sound.boom();
  if (events & 2) sound.chime();
  if (world.state.result) screen = SCREEN_RESULT;
  if (world.state.score > best) {
    best = world.state.score;
    try { localStorage.setItem('tumbleyard.best', String(best)); } catch { /* private mode */ }
  }
}

function render(elapsed) {
  renderer.draw(world, input, screen, elapsed);
  status.textContent = `Score ${world.state.score}. Bridge ${world.state.goals.bridge ? 'done' : 'open'}, tower ${world.state.goals.tower ? 'done' : 'open'}, crates ${world.state.cratesDown} down.`;
}

if (shotName) {
  // Screenshot mode: stage the scene, paint twice, then tell the shooter.
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  renderer.resize();
  render(shotName === 'start' ? 5 : 2.7);
  requestAnimationFrame(() => {
    render(shotName === 'start' ? 5.05 : 2.75);
    window.__shotReady = true;
  });
} else {
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const events = world.step(STEP);
      onEvents(events);
    }
    render(world.state.elapsed);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
