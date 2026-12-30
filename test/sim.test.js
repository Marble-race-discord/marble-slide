import { makeWorld, addBall, step } from '../client/sim.js';
let bad = 0;
for (let seed = 1; seed <= 12; seed++) {
  const w = makeWorld(seed, 14);
  for (let i = 0; i < 10; i++) addBall(w, i, 50 + i * 64, 100, 18);
  while (w.t < 150 && w.done.length < 10) step(w, 1 / 360, { g: 800, bounce: .4, drag: .05 });
  console.log(`seed ${seed}: ${w.done.length}/10 finished in ${w.t.toFixed(0)}s`);
  if (w.done.length < 10) bad++;
}
process.exit(bad ? 1 : 0);
