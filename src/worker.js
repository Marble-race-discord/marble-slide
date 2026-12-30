import { fresh, act, rate } from '../client/farm.js';
const API = 'https://discord.com/api';
const OWNER = 'buniluni.';
const isOwner = d => d.username.toLowerCase() === OWNER;
// Nobody else gets to put a crown in their own display name
const displayName = d => (d.global_name || d.username).replaceAll('👑', '').trim() || d.username;
export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname.replace(/^\/\.proxy/, '');
    if (path === '/api/config') return Response.json({ clientId: env.CLIENT_ID });
    if (path === '/api/token' && req.method === 'POST') {
      const { code } = await req.json();
      const r = await fetch(API + '/oauth2/token', { method: 'POST', body: new URLSearchParams({
        client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET, grant_type: 'authorization_code', code }) });
      const j = await r.json();
      return Response.json({ access_token: j.access_token }, { status: r.ok ? 200 : 401 });
    }
    if (path === '/api/farm' && req.method === 'POST') return env.FARM.get(env.FARM.idFromName('global')).fetch(req);
    if (path === '/api/room') {
      const i = url.searchParams.get('i');
      if (!i || req.headers.get('Upgrade') !== 'websocket') return new Response('bad request', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(i)).fetch(req);
    }
    return new Response('not found', { status: 404 });
  }
};
export class Room {
  constructor(state, env) { this.env = env; this.users = new Map(); this.race = null; }
  send(msg, except) { const s = JSON.stringify(msg); for (const ws of this.users.keys()) if (ws !== except) try { ws.send(s); } catch {} }
  roster() { this.send({ type: 'roster', users: [...this.users.values()] }); }
  async fetch() {
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    ws.addEventListener('message', async e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      const u = this.users.get(ws);
      if (m.type === 'hello' && !u) {
        // Identity comes from Discord itself, so nobody can fake being the host
        const r = await fetch(API + '/users/@me', { headers: { Authorization: 'Bearer ' + m.token } });
        if (!r.ok) return ws.close(4001, 'auth failed');
        const d = await r.json();
        const img = typeof m.img === 'string' && m.img.startsWith('data:image/') && m.img.length < 60000 ? m.img : null;
        const me = { id: d.id, name: displayName(d), owner: isOwner(d), img, host: d.id === this.env.HOST_ID };
        this.users.set(ws, me);
        ws.send(JSON.stringify({ type: 'welcome', me }));
        this.roster();
        if (this.race) ws.send(JSON.stringify(this.race));
      } else if (u?.host && (m.type === 'race' || m.type === 'state')) {
        if (m.type === 'race') this.race = m;
        this.send(m, ws);
      }
    });
    const bye = () => { if (this.users.delete(ws)) this.roster(); };
    ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
}
export class Farm {
  constructor(state) { this.store = state.storage; this.tokens = new Map(); }
  async fetch(req) {
    const { token, action } = await req.json();
    let user = this.tokens.get(token);
    if (!user) {
      const r = await fetch(API + '/users/@me', { headers: { Authorization: 'Bearer ' + token } });
      if (!r.ok) return new Response('auth failed', { status: 401 });
      const d = await r.json();
      this.tokens.set(token, user = { id: d.id, name: displayName(d), owner: isOwner(d) });
    }
    const key = 'u:' + user.id, now = Date.now();
    const s = act((await this.store.get(key))?.s || fresh(now), action, now);
    await this.store.put(key, { name: user.name, owner: user.owner, s });
    const all = [...(await this.store.list({ prefix: 'u:' })).values()];
    const top = score => all.map(p => ({ name: p.name, owner: p.owner, score: score(p.s) })).sort((a, b) => b.score - a.score).slice(0, 10);
    return Response.json({ s, board: { total: top(x => x.total), rate: top(rate) } });
  }
}
