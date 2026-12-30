export const W = 800, TAU = Math.PI * 2;
const mulberry = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const KINDS = ['ramp','loop','funnel','pegs','spin','bumpers','boost','pads','split','mill'];

export function makeWorld(seed, length = 14, kinds = KINDS) {
  const R = mulberry(seed), w = { segs: [], pegs: [], spins: [], loops: [], walls: [], balls: [], done: [], t: 0, gate: false, start: 0, seed };
  let y = 240, dir = 1, last = '', bag = [];
  const add = (a, b, c, d, type = 0) => w.segs.push([a, b, c, d, type]);
  for (let i = 0; i < length; i++) {
    if (!bag.length) bag = [...kinds].sort(() => R() - .5);
    let k = bag.pop(); if (k === last) k = 'ramp'; last = k;
    if (k === 'ramp' || k === 'loop' || k === 'boost') {
      if (k === 'loop') y += 130;
      const h = k === 'loop' ? 130 : 180, x0 = dir > 0 ? 0 : W, x1 = dir > 0 ? W - 140 : 140;
      add(x0, y, x1, y + h, k === 'boost' ? 1 : 0);
      if (k === 'loop') { const len = Math.hypot(x1 - x0, h);
        w.loops.push({ x: x0 + (x1 - x0) * .55, y: y + h * .55, ux: (x1 - x0) / len, uy: h / len, dir, R: 62 }); }
      y += h + 110; dir = -dir;
    } else if (k === 'funnel') {
      add(0, y, 340, y + 170); add(W, y, 460, y + 170); add(340, y + 170, 340, y + 240); add(460, y + 170, 460, y + 240); y += 330;
    } else if (k === 'pegs' || k === 'bumpers') {
      const big = k === 'bumpers';
      for (let r = 0; r < (big ? 3 : 5); r++) for (let c = 0; c < (big ? 5 : 9); c++)
        w.pegs.push({ x: (big ? 70 : 50) + c * (big ? 150 : 88) + (r % 2) * (big ? 60 : 44), y: y + r * (big ? 130 : 75), r: big ? 28 : 9, kick: big ? 320 : 0 });
      y += 450;
    } else if (k === 'spin' || k === 'mill') {
      const n = k === 'mill' ? 1 : 3;
      for (let j = 0; j < n; j++) w.spins.push({ x: n === 1 ? 400 : 150 + j * 250, y: y + 130, l: n === 1 ? 180 : 85,
        w: (R() < .5 ? -1 : 1) * (1.2 + R()), arms: n === 1 ? 2 : 1 });
      y += 390;
    } else if (k === 'pads') {
      add(30, y, 250, y + 50, 2); add(W - 30, y + 140, W - 250, y + 190, 2); add(30, y + 280, 250, y + 330, 2); y += 440;
    } else { // split: two routes around a peak
      add(400, y, 130, y + 150); add(400, y, 670, y + 150); add(0, y + 250, 260, y + 370); add(W, y + 250, 540, y + 370); y += 470;
    }
  }
  add(0, y, 340, y + 110); add(W, y, 460, y + 110);
  w.endY = y + 200;
  add(0, w.endY + 80, W, w.endY + 220);
  add(0, -2000, 0, w.endY + 320); add(W, -2000, W, w.endY + 320);
  return w;
}

export function addBall(w, id, x, y, r, extra = {}) {
  const b = { id, x, y, r, vx: (Math.random() - .5) * 60, vy: 0, a: 0, rail: null, cool: 0, best: y, stuck: 0, ...extra };
  w.balls.push(b); return b;
}

function hit(b, cx, cy, rad, sx, sy, p, kick = 0) {
  let dx = b.x - cx, dy = b.y - cy; const d = Math.hypot(dx, dy), m = b.r + rad;
  if (d >= m || !d) return false;
  dx /= d; dy /= d; b.x = cx + dx * m; b.y = cy + dy * m;
  const vn = (b.vx - sx) * dx + (b.vy - sy) * dy;
  if (vn < 0) { const k = vn < -60 ? 1 + p.bounce : 1; b.vx -= k * vn * dx; b.vy -= k * vn * dy; }
  if (kick) { b.vx += dx * kick; b.vy += dy * kick; }
  return true;
}
function seg(b, a, c, d, e, type, p, spin) {
  const vx = d - a, vy = e - c, u = Math.max(0, Math.min(1, ((b.x - a) * vx + (b.y - c) * vy) / (vx * vx + vy * vy || 1)));
  const px = a + vx * u, py = c + vy * u;
  const touched = hit(b, px, py, 4, spin ? -(py - spin.y) * spin.w : 0, spin ? (px - spin.x) * spin.w : 0, p, type === 2 ? 260 : 0);
  if (touched && type === 1) { const l = Math.hypot(vx, vy); b.vx += vx / l * 9; b.vy += vy / l * 9; }
}
export const spinArms = (w, s) => Array.from({ length: s.arms }, (_, i) => {
  const th = w.t * s.w + i * Math.PI / s.arms, c = Math.cos(th) * s.l, n = Math.sin(th) * s.l;
  return [s.x - c, s.y - n, s.x + c, s.y + n];
});

export function step(w, dt, p) {
  w.t += dt;
  for (const b of w.balls) {
    if (b.rail) {
      const q = b.rail, L = q.l; q.th += q.v / L.R * dt;
      const ox = L.x + L.uy * L.dir * L.R, oy = L.y - L.ux * L.dir * L.R;
      const an = Math.atan2(L.y - oy, L.x - ox) - L.dir * q.th;
      b.x = ox + Math.cos(an) * (L.R - b.r); b.y = oy + Math.sin(an) * (L.R - b.r); b.a += q.v * dt / b.r * L.dir;
      if (q.th >= TAU) { b.rail = null; b.x = L.x + L.uy * L.dir * (b.r + 5); b.y = L.y - L.ux * L.dir * (b.r + 5); b.vx = L.ux * q.v; b.vy = L.uy * q.v; b.cool = 1; }
      continue;
    }
    b.vy += p.g * dt;
    const damp = 1 - p.drag * dt; b.vx *= damp; b.vy *= damp;
    const s = Math.hypot(b.vx, b.vy); if (s > 1100) { b.vx *= 1100 / s; b.vy *= 1100 / s; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.vx * dt / b.r; b.cool -= dt;
    for (const q of w.segs) seg(b, ...q, p);
    for (const q of w.walls) seg(b, ...q, 0, p);
    if (w.gate) seg(b, 0, 160, W, 160, 0, p);
    for (const g of w.pegs) if (Math.abs(g.y - b.y) < 80) hit(b, g.x, g.y, g.r, 0, 0, p, g.kick);
    for (const sp of w.spins) if (Math.abs(sp.y - b.y) < sp.l + 50) for (const arm of spinArms(w, sp)) seg(b, ...arm, 0, p, sp);
    for (const L of w.loops) { const v = b.vx * L.ux + b.vy * L.uy;
      if (b.cool < 0 && v > 220 && b.r < 26 && Math.abs(b.x - L.x) < 18 && Math.abs(b.y - L.y) < b.r + 30) b.rail = { l: L, th: 0, v: Math.max(v, 420) }; }
    if (b.y > b.best + 30) { b.best = b.y; b.stuck = 0; }
    else if (!w.gate && b.y < w.endY) { b.stuck += dt; if (b.stuck > 3) { b.vx += (Math.random() - .5) * 600; b.vy -= 250; b.stuck = 0; } }
    if (!w.gate && b.y > w.endY && !w.done.some(d => d.id === b.id)) w.done.push({ id: b.id, time: w.t - w.start });
  }
  const B = w.balls;
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r;
    if (a.rail || b.rail || Math.abs(dy) >= m || Math.abs(dx) >= m) continue;
    const d = Math.hypot(dx, dy); if (d >= m || !d) continue;
    const nx = dx / d, ny = dy / d, ma = a.r * a.r, mb = b.r * b.r, fa = mb / (ma + mb), fb = 1 - fa;
    a.x -= nx * (m - d) * fa; a.y -= ny * (m - d) * fa; b.x += nx * (m - d) * fb; b.y += ny * (m - d) * fb;
    const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (v < 0) { const k = v * (1 + p.bounce); a.vx += k * fa * nx; a.vy += k * fa * ny; b.vx -= k * fb * nx; b.vy -= k * fb * ny; }
  }
}
