import assert from 'node:assert';
import { fresh, act, rate } from '../client/farm.js';
const s = fresh(0);
act(s, null, 60000); assert.equal(s.coins, 60);
act(s, 'marbles', 60000); assert.equal(s.coins, 35); assert.equal(rate(s), 2);
act(s, null, 60000 + 864e5); assert.equal(s.coins, 35 + 2 * 7200);
console.log('farm ok');
