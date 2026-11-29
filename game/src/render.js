// All drawing: the yard, the materials, the toolbar, the HUD and the screens.
// Nothing here changes the simulation; it reads the world and paints it.
import { BREAK, CART, FIELD, GAP, PALETTE, STAR, TOOLBAR_H } from './config.js';
import { TOOL_LABELS, actionButtons, toolbarButtons } from './input.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_RESULT = 'result';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strainColour(strain, type) {
  const limit = BREAK[type] ?? 0.1;
  const t = Math.min(1, Math.abs(strain) / limit);
  if (t < 0.45) return null;
  const r = Math.round(88 + t * 167);
  const g = Math.round(214 - t * 160);
  return `rgb(${r},${g},60)`;
}

function drawStar(ctx, x, y, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawSky(elapsed) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(1120, 110, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + elapsed * 6) % 1400) - 60;
      const cy = 96 + i * 26;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy + 6, 36, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.quadraticCurveTo(320, 470, 640, 545);
    ctx.quadraticCurveTo(960, 610, 1280, 520);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround() {
    // Pit walls and floor.
    ctx.fillStyle = PALETTE.pit;
    ctx.fillRect(GAP.x0, FIELD.groundY, GAP.x1 - GAP.x0, FIELD.pitFloorY - FIELD.groundY + 20);
    ctx.fillStyle = PALETTE.cliff;
    ctx.fillRect(GAP.x0 - 8, FIELD.groundY, 8, 60);
    ctx.fillRect(GAP.x1, FIELD.groundY, 8, 60);
    // Ground slabs on both cliffs.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, GAP.x0, 56);
    ctx.fillRect(GAP.x1, FIELD.groundY, FIELD.width - GAP.x1, 56);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, GAP.x0, 10);
    ctx.fillRect(GAP.x1, FIELD.groundY, FIELD.width - GAP.x1, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = 24; x < GAP.x0; x += 64) ctx.fillRect(x, FIELD.groundY + 26, 30, 5);
    for (let x = GAP.x1 + 24; x < FIELD.width; x += 64) ctx.fillRect(x, FIELD.groundY + 26, 30, 5);
  }

  function drawStick(s) {
    const { a, b } = s;
    const hot = strainColour(s.strain, s.type);
    if (s.type === 'rope') {
      ctx.strokeStyle = hot ?? PALETTE.rope;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + 4;
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      return;
    }
    ctx.strokeStyle = hot ?? (s.type === 'steel' ? PALETTE.steel : PALETTE.wood);
    ctx.lineWidth = s.type === 'steel' ? 7 : 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = s.type === 'steel' ? PALETTE.steelDark : PALETTE.woodDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 3, 0, Math.PI * 2);
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBody(b, elapsed) {
    if (b.kind === 'ball' || b.kind === 'boulder') {
      const p = b.points[0];
      ctx.fillStyle = b.kind === 'boulder' ? PALETTE.boulder : PALETTE.ball;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      if (b.kind === 'boulder') {
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - 10, p.y - 6);
        ctx.lineTo(p.x + 2, p.y + 4);
        ctx.lineTo(p.x + 12, p.y - 2);
        ctx.stroke();
      }
      return;
    }
    if (b.kind === 'crate') {
      const pts = b.points;
      // A shattered crate is debris, not a quad: once its frame is broken
      // its corners fly apart, and drawing the polygon through them would
      // paint a giant slab across the screen. Draw the loose corners as
      // small blocks instead.
      const edges = [[0, 1], [1, 2], [2, 3], [3, 0]];
      let broken = false;
      for (const [i, j] of edges) {
        if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) > 70) broken = true;
      }
      if (broken) {
        ctx.fillStyle = PALETTE.crate;
        for (const p of pts) ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
        ctx.strokeStyle = PALETTE.crateDark;
        ctx.lineWidth = 2;
        for (const p of pts) ctx.strokeRect(p.x - 5, p.y - 5, 10, 10);
        return;
      }
      ctx.fillStyle = PALETTE.crate;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.crateDark;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.stroke();
      return;
    }
    if (b.kind === 'wheel') {
      const p = b.points[0];
      ctx.fillStyle = PALETTE.wheel;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8ccd4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r - 5, 0, Math.PI * 2);
      ctx.stroke();
      const a = p.spin ?? 0;
      ctx.strokeStyle = '#c8ccd4';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        const ang = a + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(ang) * (p.r - 4), p.y + Math.sin(ang) * (p.r - 4));
        ctx.stroke();
      }
      return;
    }
    if (b.kind === 'bomb') {
      const p = b.points[0];
      ctx.fillStyle = PALETTE.bomb;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.r);
      ctx.quadraticCurveTo(p.x + 6, p.y - p.r - 8, p.x + 10, p.y - p.r - 6);
      ctx.stroke();
      const flick = 3 + Math.sin(elapsed * 30) * 2;
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.arc(p.x + 10, p.y - p.r - 6, flick, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCart(cart) {
    if (!cart) return;
    const [w1, w2] = cart.wheels;
    const [c1, c2] = cart.chassis;
    // If the cart has been blasted apart, its four chassis corners no longer
    // form a body: drawing the polygon through them would paint a giant
    // slab. Draw the loose corners as debris instead (same rule as crates).
    const corners = [c1, c2, { x: w2.x, y: w2.y - 6 }, { x: w1.x, y: w1.y - 6 }];
    let broken = false;
    for (let i = 0; i < 4; i += 1) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 130) broken = true;
    }
    if (broken) {
      ctx.fillStyle = '#e5534b';
      for (const c of [c1, c2]) ctx.fillRect(c.x - 6, c.y - 6, 12, 12);
    } else {
      ctx.fillStyle = '#e5534b';
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(w2.x, w2.y - 6);
      ctx.lineTo(w1.x, w1.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8f2f2a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (const w of cart.wheels) {
      ctx.fillStyle = PALETTE.wheel;
      ctx.beginPath();
      ctx.arc(w.x, w.y, CART.wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8ccd4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, CART.wheelR - 5, 0, Math.PI * 2);
      ctx.stroke();
      const a = w.spin ?? 0;
      for (let i = 0; i < 3; i += 1) {
        const ang = a + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.x + Math.cos(ang) * (CART.wheelR - 4), w.y + Math.sin(ang) * (CART.wheelR - 4));
        ctx.stroke();
      }
    }
    // A little flag on the cart so the crossing reads at a glance.
    ctx.strokeStyle = '#22242c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c2.x, c2.y);
    ctx.lineTo(c2.x, c2.y - 26);
    ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.moveTo(c2.x, c2.y - 26);
    ctx.lineTo(c2.x + 20, c2.y - 20);
    ctx.lineTo(c2.x, c2.y - 14);
    ctx.closePath();
    ctx.fill();
  }

  function drawToolbar(world, input) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, TOOLBAR_H);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, TOOLBAR_H - 2, FIELD.width, 2);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TUMBLEYARD', 14, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('physics sandbox', 14, 48);
    for (const b of toolbarButtons()) {
      const selected = input.tool === b.tool;
      ctx.fillStyle = selected ? '#3d4a63' : '#2b313f';
      roundRect(ctx, b.x, b.y, b.w, b.h, 7);
      ctx.fill();
      ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();
      ctx.fillStyle = selected ? PALETTE.text : PALETTE.muted;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(TOOL_LABELS[b.tool], b.x + b.w / 2, b.y + b.h / 2);
    }
    const s = world.state;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`SCORE ${s.score}`, FIELD.width - 14, 22);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`PARTS ${s.spent}/120`, FIELD.width - 14, 44);
    ctx.textAlign = 'left';
  }

  function drawActions(world) {
    for (const b of actionButtons()) {
      ctx.fillStyle = 'rgba(32,36,46,0.92)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = b.id === 'play' ? (world.state.running ? '❚❚' : '▶') : b.label;
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2);
    }
    ctx.textAlign = 'left';
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(32,36,46,0.75)';
    ctx.fillRect(0, FIELD.height - 24, FIELD.width, 24);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Drag to build beams  •  Click to drop parts  •  SPACE pause  •  C test cart  •  Q quake  •  R clear yard', FIELD.width / 2, FIELD.height - 12);
    ctx.textAlign = 'left';
  }

  function draw(world, input, screen, elapsed) {
    ctx.save();
    if (world.state.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * world.state.shake, (Math.random() - 0.5) * world.state.shake);
    }
    drawSky(elapsed);
    drawGround();
    // The star the tower must reach, and the flag on the far cliff.
    const pulse = 1 + Math.sin(elapsed * 3) * 0.12;
    drawStar(ctx, STAR.x, STAR.y, 22 * pulse, world.state.goals.tower ? '#58d68d' : '#ffd23f');
    ctx.fillStyle = '#22242c';
    ctx.fillRect(1000, FIELD.groundY - 64, 4, 64);
    ctx.fillStyle = '#58d68d';
    ctx.beginPath();
    ctx.moveTo(1004, FIELD.groundY - 64);
    ctx.lineTo(1032, FIELD.groundY - 55);
    ctx.lineTo(1004, FIELD.groundY - 46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CROSS THE GAP →', 560, FIELD.groundY - 84);
    for (const a of world.anchors) {
      ctx.fillStyle = '#3a3f4a';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of world.physics.sticks) drawStick(s);
    for (const b of world.bodies) drawBody(b, elapsed);
    drawCart(world.state.cart);
    // Loose joint dots, so the player can see what a beam will snap to.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const p of world.physics.points) {
      if (p.kind === 'joint') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const pt of world.state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.colour;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Field labels, drawn after the bodies so a boulder or a beam never
    // covers them. The smash label sits above the crate tower, in clear sky.
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('REACH THE STAR', STAR.x - 62, STAR.y - 34);
    ctx.fillText('SMASH THE CRATES', 920, 500);
    // The beam the player is dragging right now.
    if (input.drag) {
      const d = input.drag;
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(d.x0, d.y0);
      ctx.lineTo(d.x1, d.y1);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawToolbar(world, input);
    drawActions(world);
    drawHints();
    const s = world.state;
    // Goal ticks, as a pill under the toolbar on the right, clear of the
    // action buttons: the toolbar itself is too crowded for them.
    ctx.fillStyle = 'rgba(32,36,46,0.85)';
    roundRect(ctx, 976, 76, 232, 28, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`BRIDGE ${s.goals.bridge ? '✓' : '○'}   TOWER ${s.goals.tower ? '✓' : '○'}   SMASH ${s.goals.smash ? '✓' : '○'}`, 1092, 90);
    ctx.textAlign = 'left';
    if (s.message && s.elapsed - s.messageAt < 2.5) {
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(32,36,46,0.9)';
      const w = ctx.measureText(s.message).width + 40;
      roundRect(ctx, (FIELD.width - w) / 2, 78, w, 40, 9);
      ctx.fill();
      ctx.fillStyle = PALETTE.accent;
      ctx.textAlign = 'center';
      ctx.fillText(s.message, FIELD.width / 2, 98);
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(16,20,28,0.55)';
      ctx.fillRect(0, TOOLBAR_H, FIELD.width, FIELD.height - TOOLBAR_H);
      ctx.fillStyle = 'rgba(32,36,46,0.96)';
      roundRect(ctx, 300, 190, 680, 300, 16);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 52px system-ui, sans-serif';
      ctx.fillText('TUMBLEYARD', 640, 258);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Build it. Break it. Roll across it.', 640, 300);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Bridge the gap, raise a tower to the star, smash the crate tower.', 640, 336);
      ctx.fillText('Wood bends, steel holds, ropes only pull — watch the beams glow red', 640, 362);
      ctx.fillText('before they snap. Bombs and quakes are allowed. Physics is not sorry.', 640, 388);
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Click anywhere to start building', 640, 448);
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_RESULT && s.result) {
      ctx.fillStyle = 'rgba(16,20,28,0.55)';
      ctx.fillRect(0, TOOLBAR_H, FIELD.width, FIELD.height - TOOLBAR_H);
      ctx.fillStyle = 'rgba(32,36,46,0.96)';
      roundRect(ctx, 340, 230, 600, 200, 16);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(s.result.text, 640, 300);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(s.result.sub, 640, 340);
      ctx.fillText(`Final score ${s.score}  •  Press R to build again`, 640, 378);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  return { resize, draw };
}
