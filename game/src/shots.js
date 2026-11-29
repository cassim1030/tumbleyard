// The screenshot scenes behind ?shot=start|play|end|chaos. Each one builds a real
// yard from the same tools the player uses, then plays the real physics forward
// for a fixed number of steps, so the frame is what the game really looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './render.js';

function stepFor(world, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) world.step(STEP);
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: a strong bridge, a tower and the cart ready on the title screen.
 * play: a weak wooden bridge sagging under the cart, a boulder dropping on the
 *   crates — the collapse, mid-flight.
 * end: the cart has just crossed the bridge, banner still up, tower standing.
 * chaos: a bomb going off under the tower, beams snapping, dust everywhere.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // A wood deck with no legs: it sags under the cart and snaps mid-crossing.
    world.buildDemoBridge(true, false);
    world.buildDemoTower();
    const cart = world.spawnCart();
    stepFor(world, 1.1);
    world.addBall(1033, 300, 26, true);
    stepFor(world, 1.6);
    world.state.shake = 0;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    world.buildDemoBridge(false);
    world.buildDemoTower();
    world.spawnCart();
    for (let i = 0; i < 14 / STEP; i += 1) {
      world.step(STEP);
      if (world.state.goals.bridge) break;
    }
    stepFor(world, 0.4);
    world.state.shake = 0;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'chaos') {
    world.buildDemoBridge(true);
    world.buildDemoTower();
    world.addBomb(178, 480);
    stepFor(world, 1.5);
    stepFor(world, 0.25);
    world.state.shake = 0;
    return { screen: SCREEN_PLAY };
  }
  // start (and anything else): the yard at its best, behind the title card.
  world.buildDemoBridge(false);
  world.buildDemoTower();
  const cart = world.spawnCart();
  cart.driving = false;
  stepFor(world, 5);
  world.state.shake = 0;
  return { screen: SCREEN_TITLE };
}
