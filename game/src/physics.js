// The physics: a Verlet point-mass engine. Everything the player builds is points
// joined by constraints (sticks); balls, crates and wheels are points with a
// collision radius, and a crate is four points held square by six sticks. Verlet
// integration makes stacks, bridges and towers stable without a solver library,
// and a stick snaps when its strain passes its material's break limit — that is
// what makes structures really collapse instead of stretching forever.
import { BREAK, DAMPING, FIELD, GAP, GRAVITY, ITERATIONS } from './config.js';

export function createPhysics() {
  const points = [];
  const sticks = [];
  let nextId = 1;

  function addPoint(x, y, radius, invMass) {
    const p = { id: nextId++, x, y, px: x, py: y, r: radius, inv: invMass, pinned: invMass === 0 };
    points.push(p);
    return p;
  }

  function addStick(a, b, type) {
    const rest = Math.hypot(a.x - b.x, a.y - b.y);
    const s = { a, b, rest, type, strain: 0, broken: false };
    sticks.push(s);
    return s;
  }

  function removeStick(s) {
    const at = sticks.indexOf(s);
    if (at >= 0) sticks.splice(at, 1);
  }

  function removePoint(p) {
    for (let i = sticks.length - 1; i >= 0; i -= 1) {
      if (sticks[i].a === p || sticks[i].b === p) sticks.splice(i, 1);
    }
    const at = points.indexOf(p);
    if (at >= 0) points.splice(at, 1);
  }

  function clear() {
    points.length = 0;
    sticks.length = 0;
    nextId = 1;
  }

  function groundAt(x) {
    // The yard floor, with a pit between the two cliffs.
    if (x >= GAP.x0 && x <= GAP.x1) return FIELD.pitFloorY;
    return FIELD.groundY;
  }

  function collideWalls(p) {
    // The pit walls are two vertical segments, cliff top to pit floor. A
    // point collides with them as a circle against a segment: pushed out
    // along the normal from the closest point on the segment, with the
    // velocity into the wall removed. The old version only pushed points
    // that approached from outside the pit, so a cart that fell in could
    // drive straight through the far wall and pop up on the other cliff.
    for (const wx of [GAP.x0, GAP.x1]) {
      const cy = Math.max(FIELD.groundY, Math.min(FIELD.pitFloorY, p.y));
      const dx = p.x - wx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= p.r * p.r || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      p.x += nx * (p.r - d);
      p.y += ny * (p.r - d);
      const vn = (p.x - p.px) * nx + (p.y - p.py) * ny;
      if (vn < 0) {
        p.px += vn * nx;
        p.py += vn * ny;
      }
    }
  }

  function collidePoint(p) {
    // A pinned point is part of the scenery: the ground must never drag it.
    // (Before this guard the ground clamp lifted the bridge's end anchors
    // 5px up into the cart's path and wedged the wheels against them.)
    if (p.pinned) return;
    collideWalls(p);
    const floor = groundAt(p.x);
    if (p.y + p.r > floor) {
      // Resting contact: swallow the downward speed (a small bounce when the
      // impact was hard), and take one bite of sideways friction.
      const vy = p.y - p.py;
      p.y = floor - p.r;
      p.py = Math.abs(vy) < 1 ? p.y : p.y + vy * 0.25;
      const vx = (p.x - p.px) * 0.9;
      p.px = p.x - vx;
    }
    if (p.y - p.r < 72) {
      p.y = 72 + p.r;
      p.py = p.y;
    }
    if (p.x - p.r < 4) { p.x = 4 + p.r; p.px = p.x; }
    if (p.x + p.r > FIELD.width - 4) { p.x = FIELD.width - 4 - p.r; p.px = p.x; }
  }

  function collidePairs() {
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      if (a.pinned) continue;
      for (let j = i + 1; j < points.length; j += 1) {
        const b = points[j];
        if (b.pinned && a.pinned) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const w = a.inv + b.inv;
        if (w === 0) continue;
        const ax = dx * push * (a.inv / w);
        const ay = dy * push * (a.inv / w);
        const bx = dx * push * (b.inv / w);
        const by = dy * push * (b.inv / w);
        a.x -= ax; a.y -= ay;
        b.x += bx; b.y += by;
      }
    }
  }

  function collideSegments() {
    // A stick is solid along its whole length (a capsule), not just at its
    // ends: a wheel must be able to roll along a beam instead of falling
    // between its joints. Ropes are not solid.
    for (const s of sticks) {
      if (s.broken || s.type === 'rope') continue;
      const ax = s.a.x;
      const ay = s.a.y;
      const bx = s.b.x;
      const by = s.b.y;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const rad = s.type === 'steel' ? 4 : 5;
      for (const p of points) {
        if (p === s.a || p === s.b || p.pinned) continue;
        // Crate corners and beam joints settle by point contact alone: letting
        // them ride stick capsules turns tiny overlaps into a sideways ratchet
        // that walks a stacked tower apart. Balls, wheels and the cart keep
        // the capsule so they can roll along a beam.
        if (p.kind === 'crate' || p.kind === 'joint') continue;
        let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        const ox = p.x - cx;
        const oy = p.y - cy;
        const min = p.r + rad;
        const d2 = ox * ox + oy * oy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        // Two-sided: the point is pushed out of the capsule, and the stick's
        // ends are pushed back by their share of the same shove, split by
        // inverse mass. One-sided (the old code) made anything built from
        // sticks — a crate tower — an immovable wall to a wheel or a ball.
        const wsum = p.inv + s.a.inv + s.b.inv;
        if (wsum === 0) continue;
        p.x += (ox / d) * (min - d) * (p.inv / wsum);
        p.y += (oy / d) * (min - d) * (p.inv / wsum);
        const share = (min - d) / wsum / 2;
        s.a.x -= (ox / d) * share * s.a.inv;
        s.a.y -= (oy / d) * share * s.a.inv;
        s.b.x -= (ox / d) * share * s.b.inv;
        s.b.y -= (oy / d) * share * s.b.inv;
      }
    }
  }

  /** One fixed step. Returns the sticks that snapped this step. */
  function step(dt, events) {
    const dt2 = dt * dt;
    for (const p of points) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * DAMPING;
      const vy = (p.y - p.py) * DAMPING;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * dt2;
    }
    // The solver loop settles the sticks and the point contacts only. The
    // ground is applied once per step, after it: clamping the ground inside
    // the loop fights the stick solver, and the fight turns vertical
    // compression into horizontal speed until stacks walk apart and launch.
    for (let iter = 0; iter < ITERATIONS; iter += 1) {
      for (const s of sticks) {
        if (s.broken) continue;
        const dx = s.b.x - s.a.x;
        const dy = s.b.y - s.a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const strain = (d - s.rest) / s.rest;
        s.strain = strain;
        // A rope only pulls, never pushes.
        if (s.type === 'rope' && strain <= 0) continue;
        const diff = (d - s.rest) / d;
        const w = s.a.inv + s.b.inv;
        if (w === 0) continue;
        const fa = s.a.inv / w;
        const fb = s.b.inv / w;
        s.a.x += dx * diff * fa;
        s.a.y += dy * diff * fa;
        s.b.x -= dx * diff * fb;
        s.b.y -= dy * diff * fb;
      }
      collidePairs();
      collideSegments();
    }
    for (const p of points) collidePoint(p);
    // Break check, once per step, after the solver has settled.
    for (let i = sticks.length - 1; i >= 0; i -= 1) {
      const s = sticks[i];
      if (s.broken) continue;
      const limit = BREAK[s.type] ?? 0.1;
      if (Math.abs(s.strain) > limit) {
        s.broken = true;
        sticks.splice(i, 1);
        if (events) events.push({ type: 'break', x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2, material: s.type });
      }
    }
    return events;
  }

  /** A radial blast: shove points away and snap sticks near the centre. */
  function explode(x, y, radius, power, events) {
    for (const p of points) {
      if (p.pinned || p.inv === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const kick = (power * fall) / d;
      p.px -= dx * kick * 0.012;
      p.py -= dy * kick * 0.012;
    }
    for (let i = sticks.length - 1; i >= 0; i -= 1) {
      const s = sticks[i];
      const mx = (s.a.x + s.b.x) / 2;
      const my = (s.a.y + s.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.55) {
        sticks.splice(i, 1);
        if (events) events.push({ type: 'break', x: mx, y: my, material: s.type });
      }
    }
    if (events) events.push({ type: 'blast', x, y, radius });
  }

  return { points, sticks, addPoint, addStick, removeStick, removePoint, clear, groundAt, step, explode };
}
