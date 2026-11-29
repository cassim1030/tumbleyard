// The game's rules and state, with no drawing and no browser in it: the yard, the
// parts the player builds with, the three goals (bridge the gap, reach the star,
// knock the crates down), the test cart, the quake and the bombs. step() advances
// one fixed step and returns what happened as events, so the caller can react
// (sounds, particles) without the world knowing about screens or sound.
import { BUDGET, CART, COST, CRATE_YARD, FIELD, GAP, MAX_BEAM, MIN_BEAM, SCORE, SNAP, STAR, STEP } from './config.js';
import { createPhysics } from './physics.js';

export const EVENT_BREAK = 1;
export const EVENT_GOAL = 2;
export const EVENT_BLAST = 4;
export const EVENT_CROSS = 8;

export const TOOLS = ['grab', 'wood', 'steel', 'rope', 'ball', 'crate', 'wheel', 'boulder', 'bomb', 'erase'];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const physics = createPhysics();
  const state = {
    score: 0, spent: 0, elapsed: 0, running: true,
    tool: 'wood', goals: { bridge: false, tower: false, smash: false },
    cratesDown: 0, cart: null, cartCrossed: false, towerHeld: 0,
    message: '', messageAt: 0, shake: 0, quakeAt: -10,
    particles: [], bombs: [], result: null, best: 0,
  };
  // Fixed anchor bolts the player can build from: cliff edges and the pit walls.
  const anchors = [
    { x: 470, y: 300 }, { x: 500, y: 460 }, { x: 505, y: 620 },
    { x: 810, y: 300 }, { x: 780, y: 460 }, { x: 775, y: 620 },
    { x: 180, y: 620 }, { x: 1120, y: 620 },
  ];
  // Bodies the renderer draws as shapes, not loose points: each lists its points.
  const bodies = [];
  let crateStarts = [];

  function budgetLeft() {
    return BUDGET - state.spent;
  }

  function spend(cost) {
    if (state.spent + cost > BUDGET) return false;
    state.spent += cost;
    return true;
  }

  function nearestPoint(x, y, maxD) {
    let best = null;
    let bestD = maxD;
    for (const p of physics.points) {
      if (p.pinned) continue;
      const d = dist(x, y, p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function nearestAnchor(x, y, maxD) {
    let best = null;
    let bestD = maxD;
    for (const a of anchors) {
      const d = dist(x, y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  function pointAt(x, y) {
    const anchor = nearestAnchor(x, y, SNAP);
    if (anchor) {
      const pinned = physics.addPoint(anchor.x, anchor.y, 6, 0);
      pinned.anchor = true;
      return pinned;
    }
    const near = nearestPoint(x, y, SNAP);
    if (near) return near;
    return physics.addPoint(x, y, 5, 1);
  }

  /** Drag a beam from (x0,y0) to (x1,y1). Returns true when a beam was placed. */
  function placeBeam(x0, y0, x1, y1, material) {
    const len = dist(x0, y0, x1, y1);
    if (len < MIN_BEAM) return false;
    if (len > MAX_BEAM) {
      const k = MAX_BEAM / len;
      x1 = x0 + (x1 - x0) * k;
      y1 = y0 + (y1 - y0) * k;
    }
    if (!spend(COST[material])) return false;
    const a = pointAt(x0, y0);
    const b = pointAt(x1, y1);
    if (a === b) { state.spent -= COST[material]; return false; }
    physics.addStick(a, b, material);
    return true;
  }

  function addBall(x, y, radius, heavy) {
    if (!spend(COST.ball)) return null;
    const p = physics.addPoint(x, y, radius, heavy ? 0.18 : 1);
    p.kind = 'ball';
    p.heavy = heavy;
    bodies.push({ kind: heavy ? 'boulder' : 'ball', points: [p] });
    return p;
  }

  function addCrate(x, y, size, free) {
    if (!free && !spend(COST.crate)) return null;
    const h = size / 2;
    const corners = [
      physics.addPoint(x - h, y - h, 4, 1),
      physics.addPoint(x + h, y - h, 4, 1),
      physics.addPoint(x + h, y + h, 4, 1),
      physics.addPoint(x - h, y + h, 4, 1),
    ];
    for (const p of corners) p.kind = 'crate';
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    // Wood, not steel: a crate must be able to shatter when a boulder or a
    // bomb hits it, not just slide away in one piece.
    for (const [i, j] of edges) physics.addStick(corners[i], corners[j], 'wood');
    bodies.push({ kind: 'crate', points: corners, cx: x, cy: y, free: !!free });
    return corners;
  }

  function addWheel(x, y) {
    if (!spend(COST.wheel)) return null;
    const p = physics.addPoint(x, y, CART.wheelR, 0.7);
    p.kind = 'wheel';
    p.spin = 0;
    bodies.push({ kind: 'wheel', points: [p] });
    return p;
  }

  function addBomb(x, y) {
    if (!spend(COST.bomb)) return null;
    // Planted, not dropped: the bomb stays where the player put it until the
    // fuse runs out, so it cannot be shoved out of the structure it is meant
    // to break.
    const p = physics.addPoint(x, y, 12, 0);
    p.kind = 'bomb';
    state.bombs.push({ point: p, fuse: 1.4 });
    bodies.push({ kind: 'bomb', points: [p] });
    return p;
  }

  function spawnCart() {
    if (state.cart) return state.cart;
    const y = FIELD.groundY - CART.wheelR;
    const w1 = physics.addPoint(300, y, CART.wheelR, 0.7);
    const w2 = physics.addPoint(300 + CART.chassisW, y, CART.wheelR, 0.7);
    const c1 = physics.addPoint(300 + 8, y - 26, 5, 0.9);
    const c2 = physics.addPoint(300 + CART.chassisW - 8, y - 26, 5, 0.9);
    for (const p of [w1, w2, c1, c2]) p.kind = 'cart';
    physics.addStick(w1, w2, 'steel');
    physics.addStick(c1, c2, 'steel');
    physics.addStick(w1, c1, 'steel');
    physics.addStick(w2, c2, 'steel');
    physics.addStick(w1, c2, 'steel');
    physics.addStick(w2, c1, 'steel');
    state.cart = { wheels: [w1, w2], chassis: [c1, c2], driving: true };
    return state.cart;
  }

  function eraseAt(x, y) {
    const p = nearestPoint(x, y, 30);
    if (!p || p.kind === 'cart') return false;
    physics.removePoint(p);
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      const b = bodies[i];
      b.points = b.points.filter((q) => q !== p);
      if (b.points.length === 0) bodies.splice(i, 1);
    }
    state.bombs = state.bombs.filter((b) => b.point !== p);
    return true;
  }

  function burst(x, y, count, colour, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = (0.3 + random() * 0.7) * speed;
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0.5 + random() * 0.5, max: 1, colour, size: 2 + random() * 3 });
    }
  }

  function quake() {
    state.quakeAt = state.elapsed;
    state.shake = 14;
    for (const p of physics.points) {
      if (p.pinned) continue;
      p.px -= (random() - 0.5) * 26;
    }
  }

  function buildCrateTower() {
    crateStarts = [];
    // Stacked pyramid-style: each upper crate nests between the two below
    // it, so the tower settles in place instead of sliding apart on its own
    // (corner-on-corner stacks walk sideways as they settle).
    const rows = [
      [980, 1032, 1084],
      [1006, 1058],
      [1032],
    ];
    rows.forEach((xs, row) => {
      for (const x of xs) {
        const y = FIELD.groundY - 20 - row * 52;
        const before = physics.points.length;
        addCrate(x, y, 40, true);
        if (physics.points.length > before) crateStarts.push({ x, y });
      }
    });
  }

  function buildDemoBridge(weak, legs = true) {
    // A flat deck across the gap on two legs planted on the pit floor, with
    // braces below the deck: nothing crosses the roadway, so the cart can
    // drive straight over it. The deck sits 5px below the cliff tops, so its
    // top is exactly flush with the ground — a wheel rolls on without
    // catching on a bump at the entrance. Weak wood sags and snaps under the cart.
    const mat = weak ? 'wood' : 'steel';
    const deckY = FIELD.groundY + 5;
    const deck = [];
    for (let x = 500; x <= 780; x += 40) {
      const p = physics.addPoint(x, deckY, 5, 1);
      p.kind = 'joint';
      deck.push(p);
    }
    for (let i = 0; i < deck.length - 1; i += 1) physics.addStick(deck[i], deck[i + 1], mat);
    // No pinned anchors at the deck ends: the deck rests on the cliff tops
    // and is held by the legs pinned to the pit floor. A pinned point at the
    // exact spot the wheel rolls over never yields, and the cart wedges on
    // the slope of it instead of rolling across.
    for (const lx of [620, 700]) {
      if (!legs) break;
      const foot = physics.addPoint(lx, FIELD.pitFloorY - 4, 6, 0);
      foot.anchor = true;
      const top = deck.find((p) => p.x === lx);
      physics.addStick(top, foot, mat);
      physics.addStick(deck[deck.indexOf(top) - 1], foot, mat);
      physics.addStick(deck[deck.indexOf(top) + 1], foot, mat);
    }
  }

  function buildDemoTower() {
    // A wooden tower climbing toward the star on the left mesa, clear of the
    // cart's driveway (the cart spawns at x=300 and drives right).
    let prev = [];
    for (let level = 0; level < 6; level += 1) {
      const y = FIELD.groundY - 20 - level * 46;
      const row = [];
      for (const x of [140, 216]) {
        const p = physics.addPoint(x, y, 5, 1);
        p.kind = 'joint';
        row.push(p);
      }
      physics.addStick(row[0], row[1], 'wood');
      if (prev.length) {
        physics.addStick(prev[0], row[0], 'wood');
        physics.addStick(prev[1], row[1], 'wood');
        physics.addStick(prev[0], row[1], 'wood');
        physics.addStick(prev[1], row[0], 'wood');
      } else {
        const g0 = physics.addPoint(140, FIELD.groundY, 6, 0);
        const g1 = physics.addPoint(216, FIELD.groundY, 6, 0);
        g0.anchor = true; g1.anchor = true;
        physics.addStick(g0, row[0], 'wood');
        physics.addStick(g1, row[1], 'wood');
      }
      prev = row;
    }
  }

  function reset() {
    physics.clear();
    bodies.length = 0;
    state.score = 0;
    state.spent = 0;
    state.elapsed = 0;
    state.goals = { bridge: false, tower: false, smash: false };
    state.cratesDown = 0;
    state.cart = null;
    state.cartCrossed = false;
    state.towerHeld = 0;
    state.message = '';
    state.messageAt = 0;
    state.shake = 0;
    state.quakeAt = -10;
    state.particles.length = 0;
    state.bombs.length = 0;
    state.result = null;
    buildCrateTower();
  }

  function award(text, points) {
    state.score += points;
    state.message = points > 0 ? `${text}  +${points}` : text;
    state.messageAt = state.elapsed;
    burst(640, 200, 40, '#ffd23f', 320);
  }

  function checkGoals(events) {
    // Bridge: the cart reached the right cliff.
    if (state.cart && !state.goals.bridge) {
      const cx = (state.cart.wheels[0].x + state.cart.wheels[1].x) / 2;
      const cy = (state.cart.wheels[0].y + state.cart.wheels[1].y) / 2;
      if (cx > GAP.x1 + 60 && cy < FIELD.groundY + 40) {
        state.goals.bridge = true;
        state.cartCrossed = true;
        award('BRIDGE CROSSED!', SCORE.bridge);
        events |= EVENT_GOAL | EVENT_CROSS;
      }
    }
    // Tower: any built (non-cart, non-crate) point held above the star's height.
    if (!state.goals.tower) {
      let high = false;
      for (const p of physics.points) {
        if (p.pinned || p.kind === 'cart' || p.kind === 'crate') continue;
        if (p.y < STAR.y + 30 && p.x > 80 && p.x < 280) { high = true; break; }
      }
      state.towerHeld = high ? state.towerHeld + STEP : 0;
      if (state.towerHeld > 1) {
        state.goals.tower = true;
        award('TOWER REACHED THE STAR!', SCORE.tower);
        events |= EVENT_GOAL;
      }
    }
    // Smash: crates shoved far from where they started, or shattered — a
    // crate whose frame has lost a stick is broken even if it did not slide.
    if (!state.goals.smash) {
      let down = 0;
      for (const b of bodies) {
        if (b.kind !== 'crate' || !b.free) continue;
        const cx = b.points.reduce((s, p) => s + p.x, 0) / b.points.length;
        const cy = b.points.reduce((s, p) => s + p.y, 0) / b.points.length;
        const start = crateStarts.find((s) => dist(s.x, s.y, b.cx, b.cy) < 30);
        const intact = physics.sticks.filter((s) => b.points.includes(s.a) && b.points.includes(s.b)).length;
        if (start && (Math.abs(cx - start.x) > 50 || cy > FIELD.groundY - 8 || intact < 6)) down += 1;
      }
      if (down > state.cratesDown) {
        state.score += SCORE.crate * (down - state.cratesDown);
        state.cratesDown = down;
        state.message = `CRATE DOWN!  +${SCORE.crate * (down - state.cratesDown)}`;
        state.messageAt = state.elapsed;
      }
      if (down >= 4) {
        state.goals.smash = true;
        award('CRATE TOWER SMASHED!', 0);
        events |= EVENT_GOAL;
      }
    }
    if (state.goals.bridge && state.goals.tower && state.goals.smash && !state.result) {
      state.result = { text: 'YARD MASTER!', sub: 'Bridge crossed, star reached, crates smashed.' };
    }
    return events;
  }

  function step(dt) {
    let events = 0;
    state.elapsed += dt;
    if (state.running) {
      const physEvents = [];
      physics.step(dt, physEvents);
      for (const e of physEvents) {
        if (e.type === 'break') {
          events |= EVENT_BREAK;
          burst(e.x, e.y, 8, e.material === 'wood' ? '#b07a3e' : '#7f8ea3', 160);
        }
        if (e.type === 'blast') {
          events |= EVENT_BLAST;
          state.shake = 16;
          burst(e.x, e.y, 36, '#ff9d2e', 420);
          burst(e.x, e.y, 20, '#5a5a5a', 260);
        }
      }
      // The cart's motor: hold each wheel's forward speed at the target, so
      // ground friction cannot stall it but it still falls, bounces and tips.
      if (state.cart && state.cart.driving) {
        const target = CART.speed * dt;
        for (const w of state.cart.wheels) {
          w.px = w.x - target;
          w.spin = (w.spin ?? 0) + target / CART.wheelR;
        }
      }
      // Bomb fuses tick down, then blow.
      for (let i = state.bombs.length - 1; i >= 0; i -= 1) {
        const bomb = state.bombs[i];
        bomb.fuse -= dt;
        if (bomb.fuse <= 0) {
          state.bombs.splice(i, 1);
          physics.explode(bomb.point.x, bomb.point.y, 230, 14000, physEvents);
          physics.removePoint(bomb.point);
          for (let j = bodies.length - 1; j >= 0; j -= 1) {
            if (bodies[j].points.includes(bomb.point)) bodies.splice(j, 1);
          }
          for (const e of physEvents) {
            if (e.type === 'blast') { events |= EVENT_BLAST; state.shake = 16; }
            if (e.type === 'break') events |= EVENT_BREAK;
          }
        }
      }
      // Quake rumble keeps shaking for a short while.
      if (state.elapsed - state.quakeAt < 0.6) {
        for (const p of physics.points) {
          if (!p.pinned) p.px -= (random() - 0.5) * 4;
        }
      }
      // A boulder that hits a crate hard shatters it: the solver spreads an
      // impact over ten iterations, so strain alone never spikes on a hit.
      // A fast boulder touching a crate corner snaps that crate's two nearest
      // frame sticks and shoves its corners apart. One smash per boulder per
      // half second, so one hit breaks one crate instead of the whole tower.
      for (const b of bodies) {
        if (b.kind !== 'boulder') continue;
        const bp = b.points[0];
        const speed = Math.hypot(bp.x - bp.px, bp.y - bp.py);
        if (speed < 5 || state.elapsed - (b.lastSmash ?? -10) < 0.5) continue;
        for (const cb of bodies) {
          if (cb.kind !== 'crate' || !cb.free) continue;
          const hit = cb.points.find((cp) => Math.hypot(bp.x - cp.x, bp.y - cp.y) < bp.r + 10);
          if (!hit) continue;
          const frame = physics.sticks
            .filter((s) => cb.points.includes(s.a) && cb.points.includes(s.b))
            .sort((s1, s2) => {
              const d1 = Math.hypot((s1.a.x + s1.b.x) / 2 - bp.x, (s1.a.y + s1.b.y) / 2 - bp.y);
              const d2 = Math.hypot((s2.a.x + s2.b.x) / 2 - bp.x, (s2.a.y + s2.b.y) / 2 - bp.y);
              return d1 - d2;
            });
          for (const s of frame.slice(0, 2)) {
            physics.removeStick(s);
            events |= EVENT_BREAK;
            burst((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2, 6, '#c98f4a', 180);
          }
          for (const cp of cb.points) {
            const dx = cp.x - bp.x;
            const dy = cp.y - bp.y;
            const d = Math.hypot(dx, dy) || 1;
            cp.px -= (dx / d) * 6;
            cp.py -= (dy / d) * 4;
          }
          b.lastSmash = state.elapsed;
          break;
        }
      }
      events = checkGoals(events);
    }
    // Particles always age, even when paused.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 500 * dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 30 * dt);
    return events;
  }

  reset();
  return {
    state, physics, bodies, anchors, reset,
    budgetLeft, placeBeam, addBall, addCrate, addWheel, addBomb,
    spawnCart, eraseAt, quake, buildDemoBridge, buildDemoTower, step, burst,
  };
}
