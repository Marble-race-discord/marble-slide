import { W, TAU, spinArms } from './sim.js';
export const CAMS = ['Leader','My marble','Pack','Last place','Director','Chase','Marble spin','Split 4','Whole track','Free'];
const THEMES = { Sky: ['#8fd3f4','#f2542d','#1d2a5c'], Night: ['#14142b','#00e0ff','#ffffff'], Candy: ['#ffd6e8','#7b2cbf','#3a0751'], Lava: ['#2b0f0a','#ff9f1c','#ffe8c2'] };
export const themeNames = Object.keys(THEMES);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = {};

export const ranking = w => [...w.balls].sort((a, b) => {
  const i = w.done.findIndex(d => d.id === a.id), j = w.done.findIndex(d => d.id === b.id);
  return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j) || b.y - a.y;
});

function target(w, mode, vw, vh, ui) {
  const fit = Math.min(vw / W, 1.4), rank = ranking(w);
  const racing = rank.filter(b => b.y < w.endY), lead = racing[0] || rank[0];
  const at = (b, z = fit, rot = 0) => b ? { x: z > fit ? b.x : 400, y: b.y, z, rot } : { x: 400, y: ui.free.y, z: fit, rot: 0 };
  if (mode === 'Whole track') { const z = Math.min(vh / (w.endY + 250), vw / W); return { x: 400, y: (w.endY + 150) / 2, z, rot: 0 }; }
  if (mode === 'Free') return { x: ui.free.x, y: ui.free.y, z: fit * ui.free.zoom, rot: 0 };
  if (mode === 'My marble') return at(w.balls.find(b => b.id === ui.follow) || lead, fit * 1.7);
  if (mode === 'Last place') return at(racing.at(-1) || lead, fit * 1.4);
  if (mode === 'Pack') { const g = racing.length ? racing : rank; if (!g.length) return at();
    const ys = g.map(b => b.y), a = Math.min(...ys), z = Math.max(...ys);
    return { x: 400, y: (a + z) / 2, z: Math.min(fit, vh / (z - a + 300)), rot: 0 }; }
  if (mode === 'Chase' && lead) return at(lead, fit * 2.2, clamp(-lead.vx / 2500, -.3, .3));
  if (mode === 'Marble spin' && lead) return at(lead, fit * 2.4, -lead.a);
  if (mode === 'Director') { const shot = Math.floor(w.t / 4) % 4;
    if (lead && lead.y > w.endY - 500) return at(lead, fit * 1.8);
    return target(w, ['Leader','Chase','Pack','Last place'][shot], vw, vh, ui); }
  return at(lead);
}

function scene(w, ctx, vp, cam, theme, info) {
  const [bg, track, ink] = THEMES[theme];
  ctx.save(); ctx.beginPath(); ctx.rect(vp.x, vp.y, vp.w, vp.h); ctx.clip();
  ctx.fillStyle = bg; ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
  ctx.translate(vp.x + vp.w / 2, vp.y + vp.h / 2); ctx.rotate(cam.rot); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  ctx.lineCap = 'round';
  const line = ([a, b, c, d], col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
  const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); };
  for (const s of w.segs) line(s, s[4] === 1 ? '#ffd23f' : s[4] === 2 ? '#ff4fa3' : track, 10);
  for (const s of w.walls) line(s, ink, 8);
  if (w.gate) line([0, 160, W, 160], ink, 8);
  for (const p of w.pegs) { circle(p.x, p.y, p.r); ctx.fillStyle = p.kick ? '#ff4fa3' : ink; ctx.fill(); }
  for (const s of w.spins) for (const a of spinArms(w, s)) line(a, '#7b2cbf', 10);
  for (const L of w.loops) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 8; circle(L.x + L.uy * L.dir * L.R, L.y - L.ux * L.dir * L.R, L.R + 4); ctx.stroke(); }
  line([0, w.endY, W, w.endY], ink, 4);
  for (const b of w.balls) {
    const who = info(b);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); circle(0, 0, b.r); ctx.fillStyle = who.color; ctx.fill();
    if (who.img) { ctx.clip(); ctx.drawImage(who.img, -b.r, -b.r, b.r * 2, b.r * 2); }
    else { circle(-b.r * .3, -b.r * .3, b.r * .3); ctx.fillStyle = '#fff8'; ctx.fill(); }
    ctx.restore();
    if (who.name) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(-cam.rot); ctx.font = '700 15px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = ink; ctx.fillText(who.name, 0, -b.r - 6); ctx.restore(); }
  }
  ctx.restore();
}

export function render(w, canvas, ui, info) {
  const vw = canvas.clientWidth, vh = canvas.clientHeight;
  if (canvas.width !== vw || canvas.height !== vh) { canvas.width = vw; canvas.height = vh; }
  const ctx = canvas.getContext('2d');
  const view = (key, vp, mode, follow) => {
    const t = target(w, mode, vp.w, vp.h, follow ? { ...ui, follow } : ui);
    const c = smooth[key] ||= { ...t }, k = mode === 'Free' || mode === 'Marble spin' ? 1 : .12;
    for (const p of ['x','y','z','rot']) c[p] += (t[p] - c[p]) * k;
    scene(w, ctx, vp, c, ui.theme, info);
  };
  if (ui.cam === 'Split 4') {
    const top = ranking(w);
    for (let i = 0; i < 4; i++) view('s' + i, { x: (i % 2) * vw / 2, y: (i >> 1) * vh / 2, w: vw / 2 - 2, h: vh / 2 - 2 }, top[i] ? 'My marble' : 'Leader', top[i]?.id);
  } else view('main', { x: 0, y: 0, w: vw, h: vh }, ui.cam);
  if (ui.minimap && ui.cam !== 'Whole track') {
    const h = vh * .5, k = h / (w.endY + 250);
    ctx.fillStyle = '#0007'; ctx.fillRect(vw - 26, 8, 18, h);
    for (const b of w.balls) { ctx.fillStyle = info(b).color; ctx.beginPath(); ctx.arc(vw - 17, 8 + clamp(b.y * k, 0, h), 4, 0, TAU); ctx.fill(); }
  }
}
