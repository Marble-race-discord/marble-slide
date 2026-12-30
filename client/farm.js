// Shared by the game and the server, so leaderboard numbers are worked out server-side
export const UPGRADES = [
  ['marbles', 'More marbles', '+1 marble earning', 25, 1.17, 200],
  ['polish', 'Polish', 'All marbles worth 25% more', 100, 1.45, 100],
  ['speed', 'Slick track', '+15% income, faster marbles', 250, 1.6, 30],
  ['golden', 'Golden marbles', 'More gold marbles, bigger bonus', 750, 1.75, 25],
  ['offline', 'Night shift', '+2 hours of earning while away', 2000, 3, 11]];
export const fresh = now => ({ coins: 0, total: 0, run: 0, stars: 0, at: now, lv: Object.fromEntries(UPGRADES.map(u => [u[0], 0])) });
export const rate = s => (1 + s.lv.marbles) * 1.25 ** s.lv.polish * (1 + .15 * s.lv.speed) * (1 + .1 * s.lv.golden) * (1 + .5 * s.stars);
export const cost = (s, u) => Math.ceil(u[3] * u[4] ** s.lv[u[0]]);
export const starsReady = s => Math.floor(Math.sqrt(s.run / 1e6));
export function act(s, action, now) {
  const earned = rate(s) * Math.max(0, Math.min((now - s.at) / 1000, (2 + 2 * s.lv.offline) * 3600));
  s.coins += earned; s.total += earned; s.run += earned; s.at = now;
  const u = UPGRADES.find(u => u[0] === action);
  if (u && s.lv[u[0]] < u[5] && s.coins >= cost(s, u)) { s.coins -= cost(s, u); s.lv[u[0]]++; }
  if (action === 'prestige' && starsReady(s)) { s.stars += starsReady(s); s.coins = s.run = 0; s.lv = fresh(now).lv; }
  return s;
}
