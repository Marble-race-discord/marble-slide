import { DiscordSDK } from '@discord/embedded-app-sdk';
import { W, KINDS, makeWorld, addBall, step } from './sim.js';
import { UPGRADES, fresh, act, rate, cost, starsReady } from './farm.js';
import { CAMS, themeNames, ranking, render } from './render.js';

const $ = id => document.getElementById(id), canvas = $('c');
const inDiscord = new URLSearchParams(location.search).has('frame_id');
const seed = () => Math.random() * 1e9 | 0;
const ui = { cam: 'Whole track', theme: 'Night', minimap: true, follow: null, free: { x: 400, y: 300, zoom: 1 } };
let mode = 'sand', world = makeWorld(seed()), ws = null, me = { id: 'me', name: 'You', host: true, img: null };
let lastRace = null, users = [], racers = [], nextId = 0, goAt = 0, lastSend = 0, snap = null;
const images = new Map();
const image = src => { if (!src) return null; if (!images.has(src)) { const i = new Image(); i.src = src; images.set(src, i); } const i = images.get(src); return i.complete && i.naturalWidth ? i : null; };
let myImg = null; try { myImg = localStorage.getItem('marbleImg'); } catch {}

const params = () => ({ g: +$('grav').value, bounce: $('bounce').value / 100, drag: $('drag').value / 100 });
const info = b => {
  if (mode === 'farm') return { color: b.gold ? '#f0b232' : `hsl(${b.hue} 70% 60%)`, img: b.id === 0 ? image(myImg) : null };
  if (mode === 'sand') return { color: b.color, img: b.pic ? image(myImg) : null };
  const r = racers.find(r => r.id === b.id) || {};
  const img = r.id === me.id && !ws ? myImg : users.find(u => u.id === r.id)?.img;
  return { name: r.name && (r.owner ? '👑 ' : '') + r.name, owner: r.owner, label: r.name, color: `hsl(${b.hue} 80% 52%)`, img: image(img) };
};

function newTrack(s = seed()) { world = mode === 'farm' ? makeWorld(7, 4, ['pegs', 'spin', 'funnel', 'bumpers']) : makeWorld(s, +$('len').value); ui.free.y = 300; snap = null; }
function show(m) {
  mode = m;
  for (const [id, tab, name] of [['farm', 'fm', 'farm'], ['sand', 'sb', 'sand'], ['race', 'rc', 'race']]) { $(id).hidden = m !== name; $(tab).classList.toggle('on', m === name); }
  $('nt').hidden = m === 'farm' || (m === 'race' && !me.host); $('hud').hidden = m !== 'farm';
}
function setMode(m) {
  show(m); $('hostbox').hidden = !me.host; $('wait').hidden = me.host;
  ui.cam = $('cam').value = m === 'farm' ? 'Whole track' : 'Leader'; newTrack();
}
function loadRace(msg) {
  show('race'); ui.cam = $('cam').value = 'Leader';
  world = makeWorld(msg.seed, msg.len); racers = msg.racers; ui.theme = msg.theme; world.gate = true; snap = null;
  racers.forEach((r, i) => addBall(world, r.id, 50 + (i % 12) * 64, 120 - Math.floor(i / 12) * 42, 18, { hue: i * 67 % 360 }));
  ui.follow = racers.some(r => r.id === me.id) ? me.id : null;
  goAt = world.t + 3;
}
function startRace() {
  if (!me.host) return;
  const people = ws ? users.filter(u => $('hostplays').checked || u.id !== me.id).map(u => ({ id: u.id, name: u.name, owner: u.owner })) : [{ id: me.id, name: me.name }];
  for (let i = 0; i < +$('bots').value; i++) people.push({ id: 'bot' + i, name: 'Bot ' + (i + 1) });
  people.sort(() => Math.random() - .5);
  const msg = { type: 'race', seed: seed(), len: +$('len').value, theme: $('theme').value, racers: people };
  loadRace(msg); ws?.send(JSON.stringify(msg));
}
function drop(x, y) {
  if (world.balls.length >= 200) return;
  const vary = 1 + (Math.random() - .5) * $('vary').value / 100;
  addBall(world, ++nextId, x, y, $('size').value * vary, { color: `hsl(${Math.random() * 360} 80% 55%)`, hue: nextId * 67 % 360, pic: !!myImg && $('usepic').checked });
}

// Pointer: tap to drop or draw walls in sandbox, drag to pan, wheel to zoom
let drag = null;
const toWorld = e => { const r = canvas.getBoundingClientRect(), z = Math.min(r.width / W, 1.4) * ui.free.zoom;
  return [(e.clientX - r.left - r.width / 2) / z + ui.free.x, (e.clientY - r.top - r.height / 2) / z + ui.free.y, z]; };
function goFree() {
  if (ui.cam === 'Free') return;
  ui.free = { x: 400, y: ranking(world)[0]?.y ?? 300, zoom: 1 }; ui.cam = 'Free'; $('cam').value = 'Free';
}
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); drag = { cx: e.clientX, cy: e.clientY, moved: false, at: null }; if ($('draw').checked && mode === 'sand') { goFree(); drag.at = toWorld(e); } };
canvas.onpointermove = e => {
  if (!drag) return;
  if (drag.at) { const p = toWorld(e); if (Math.hypot(p[0] - drag.at[0], p[1] - drag.at[1]) > 25) { world.walls.push([drag.at[0], drag.at[1], p[0], p[1]]); drag.at = p; } return; }
  if (!drag.moved && Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 8) return;
  goFree(); drag.moved = true; const z = toWorld(e)[2];
  ui.free.x -= (e.clientX - drag.cx) / z; ui.free.y -= (e.clientY - drag.cy) / z; drag.cx = e.clientX; drag.cy = e.clientY;
};
canvas.onpointerup = e => {
  if (drag && !drag.moved && !drag.at && mode === 'sand') { goFree(); const [x, y] = toWorld(e); drop(x, y); }
  drag = null;
};
canvas.onwheel = e => { e.preventDefault(); goFree(); if (e.ctrlKey || e.shiftKey) ui.free.zoom = Math.max(.2, Math.min(4, ui.free.zoom * (e.deltaY > 0 ? .9 : 1.1))); else ui.free.y += e.deltaY; };

for (const c of CAMS) $('cam').add(new Option(c));
for (const t of themeNames) $('theme').add(new Option(t));
$('cam').onchange = () => { if ($('cam').value === 'Free') goFree(); else ui.cam = $('cam').value; };
onkeydown = e => { if (/INPUT|SELECT/.test(e.target.tagName)) return; const c = CAMS['1234567890'.indexOf(e.key)]; if (c) { $('cam').value = c; $('cam').onchange(); } };
$('theme').onchange = () => ui.theme = $('theme').value;
$('map').onchange = () => ui.minimap = $('map').checked;
$('sb').onclick = () => setMode('sand'); $('rc').onclick = () => { setMode('race'); if (!me.host && lastRace) loadRace(lastRace); };
$('nt').onclick = () => { if (mode === 'sand') newTrack(); else startRace(); };
$('many').onclick = () => { const y = ui.cam === 'Free' ? ui.free.y - 100 : 40; for (let i = 0; i < 25; i++) drop(40 + Math.random() * 720, y - Math.random() * 200); };
$('boom').onclick = () => world.balls.forEach(b => { b.vx += (Math.random() - .5) * 1500; b.vy -= Math.random() * 900; });
$('clr').onclick = () => world.balls = [];
$('unwall').onclick = () => world.walls = [];
$('go').onclick = startRace;
$('img').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const bmp = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(bmp.width, bmp.height);
  c.width = c.height = 96; c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 96, 96);
  myImg = c.toDataURL('image/jpeg', .8); try { localStorage.setItem('marbleImg', myImg); } catch {}
  $('note').textContent = ws ? 'Picture saved. Reopen the activity to show it to others.' : 'Picture saved.';
};

let prev = performance.now(), boardAt = 0;
function frame(now) {
  const dt = Math.min(.033, (now - prev) / 1000) * $('speed').value / (mode === 'sand' ? 100 : $('speed').value); prev = now;
  if (mode === 'race' && ws && !me.host) {
    if (snap) world.balls.forEach((b, i) => { const s = snap[i]; if (!s) return; b.x += (s[0] - b.x) * .35; b.y += (s[1] - b.y) * .35; b.a += (s[2] - b.a) * .35; });
    world.t += dt;
  } else {
    if (world.gate && world.t >= goAt) { world.gate = false; world.start = world.t; }
    const p = mode === 'farm' ? farmTick(now) : params(); for (let i = 0; i < 6; i++) step(world, dt / 6, p);
    if (mode === 'race' && ws && now - lastSend > 60) { lastSend = now;
      ws.send(JSON.stringify({ type: 'state', t: world.t, gate: world.gate, done: world.done, b: world.balls.map(b => [Math.round(b.x), Math.round(b.y), +b.a.toFixed(2)]) })); }
  }
  render(world, canvas, ui, info);
  if (now - boardAt > 300) { boardAt = now;
    $('count').textContent = mode === 'race' && world.gate ? 'Get ready…' : '';
    $('res').replaceChildren(...(mode === 'race' ? ranking(world) : []).map(b => {
      const li = document.createElement('li'), d = world.done.find(d => d.id === b.id);
      const who = info(b); li.textContent = who.label; if (who.owner) li.append(ownerTag()); if (d) li.append(` (${d.time.toFixed(1)}s)`);
      li.onclick = () => { ui.follow = b.id; ui.cam = $('cam').value = 'My marble'; };
      return li;
    }));
  }
  requestAnimationFrame(frame);
}

// AFK farm: the server owns the numbers in Discord, the browser keeps them when played solo
let token = null, farm = fresh(Date.now()), board = null, spawnAt = 0, queue = Promise.resolve();
function loadFarm() {
  if (inDiscord) return;
  try { farm = { ...farm, ...JSON.parse(localStorage.getItem('farm')) }; } catch {}
  farmSync();
}
function farmSync(action) {
  queue = queue.then(async () => {
    if (token) {
      const r = await fetch('/.proxy/api/farm', { method: 'POST', body: JSON.stringify({ token, action }) });
      if (!r.ok) throw new Error('farm ' + r.status);
      ({ s: farm, board } = await r.json());
      farm.at = Date.now();
    } else if (!inDiscord) {
      act(farm, action, Date.now());
      try { localStorage.setItem('farm', JSON.stringify(farm)); } catch {}
    }
    drawFarm();
  }).catch(() => $('note').textContent = 'Farm could not save. Trying again shortly.');
}
const short = n => Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.floor(n));
const coinsNow = () => farm.coins + rate(farm) * Math.max(0, Date.now() - farm.at) / 1000;
function farmTick(now) {
  const want = Math.min(1 + farm.lv.marbles, 45);
  if (world.balls.length < want && now > spawnAt) { spawnAt = now + 350;
    const id = world.balls.length; addBall(world, id, 100 + Math.random() * 600, 40, 16, { hue: id * 67 % 360, gold: id > 0 && Math.random() < farm.lv.golden * .02 }); }
  for (const b of world.balls) if (b.y > world.endY) Object.assign(b, { x: 100 + Math.random() * 600, y: 40, vx: 0, vy: 0, best: 40 });
  world.done = [];
  return { g: 800 * (1 + farm.lv.speed * .04), bounce: .4, drag: .05 };
}
const buttons = UPGRADES.map(u => { const b = document.createElement('button'); b.className = 'up'; b.onclick = () => farmSync(u[0]); $('upgrades').append(b); return b; });
let boardBy = 'total';
function drawFarm() {
  const have = coinsNow();
  $('coins').textContent = short(have); $('rate').textContent = `${short(rate(farm))} per second${farm.stars ? `, ${farm.stars} stars` : ''}`;
  UPGRADES.forEach((u, i) => { const max = farm.lv[u[0]] >= u[5];
    buttons[i].innerHTML = `<b>${u[1]} <small>Lv ${farm.lv[u[0]]}</small></b><span>${u[2]}</span><em>${max ? 'Max' : short(cost(farm, u))}</em>`;
    buttons[i].disabled = max || have < cost(farm, u); });
  $('prestige').disabled = !starsReady(farm);
  $('prestige').textContent = starsReady(farm) ? `Melt down for ${starsReady(farm)} stars` : 'Melt down (needs 1M earned)';
  const rows = board?.[boardBy] || [{ name: 'You', score: boardBy === 'total' ? farm.total : rate(farm) }];
  $('board').replaceChildren(...rows.map(r => { const li = document.createElement('li'), n = document.createElement('span'), v = document.createElement('b');
    n.textContent = r.name; if (r.owner) n.append(ownerTag()); v.textContent = short(r.score) + (boardBy === 'rate' ? '/s' : ''); li.append(n, v); return li; }));
}
for (const by of ['total', 'rate']) $('by-' + by).onclick = () => { boardBy = by; for (const o of ['total', 'rate']) $('by-' + o).classList.toggle('on', o === by); drawFarm(); };
let armed = 0;
$('prestige').onclick = () => { if (Date.now() - armed < 4000) farmSync('prestige'); else { armed = Date.now(); $('note').textContent = 'Melting down resets coins and upgrades for a permanent bonus. Press again to confirm.'; } };
setInterval(() => { $('coins').textContent = $('big').textContent = short(coinsNow()); }, 250);
setInterval(drawFarm, 1000);
setInterval(() => farmSync(), 10000);
document.addEventListener('visibilitychange', () => farmSync());
$('fm').onclick = () => setMode('farm');
$('hide').onclick = () => { const off = document.body.classList.toggle('focus'); $('hide').textContent = off ? 'Show menu' : 'Hide menu'; };

function ownerTag() { const t = document.createElement('span'); t.className = 'owner'; t.textContent = 'OWNER'; return t; }

async function connect() {
  const { clientId } = await (await fetch('/.proxy/api/config')).json();
  const sdk = new DiscordSDK(clientId); await sdk.ready();
  const { code } = await sdk.commands.authorize({ client_id: clientId, response_type: 'code', state: '', prompt: 'none', scope: ['identify'] });
  const { access_token } = await (await fetch('/.proxy/api/token', { method: 'POST', body: JSON.stringify({ code }) })).json();
  await sdk.commands.authenticate({ access_token });
  me = { ...me, host: false };
  token = access_token; farmSync();
  ws = new WebSocket(`wss://${location.host}/.proxy/api/room?i=${encodeURIComponent(sdk.instanceId)}`);
  ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', token: access_token, img: myImg }));
  ws.onclose = () => $('note').textContent = 'Disconnected. Close and reopen the activity.';
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'welcome') { me = m.me; setMode(mode); }
    if (m.type === 'roster') { users = m.users; $('who').replaceChildren('In the room: ', ...users.flatMap((u, i) => [(i ? ', ' : '') + u.name, ...(u.owner ? [ownerTag()] : [])])); }
    if (m.type === 'race') { lastRace = m; loadRace(m); }
    if (m.type === 'state' && mode === 'race') { snap = m.b; world.t = m.t; world.gate = m.gate; world.done = m.done; }
  };
}
setMode('farm'); loadFarm();
requestAnimationFrame(frame);
if (inDiscord) connect().catch(err => { $('note').textContent = 'Could not connect to Discord: ' + (err.message || err); });
