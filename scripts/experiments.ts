// Prints every number used in the write-up. Run: node scripts/experiments.ts
import { agentsNeeded, queueStats } from '../src/erlang.ts';
import { simulate } from '../src/simulate.ts';

const AHT = 180, RATE = 100 / 1800, T = 20;

console.log('A. Exactly enough agents: 10 erlangs, starting from an empty queue at 09:00');
console.log('   mean wait of calls arriving in each hour, 2,000 simulated days');
for (const agents of [10, 11, 12, 14]) {
  const sum = new Array<number>(8).fill(0), n = new Array<number>(8).fill(0);
  for (let day = 1; day <= 2000; day++) {
    const s = simulate({ calls: 2200, arrivalRate: RATE, ahtSec: AHT, agents, thresholdSec: T, seed: day });
    for (const w of s.waits) { const h = Math.floor(w.at / 3600); if (h < 8) { sum[h]! += w.wait; n[h]!++; } }
  }
  console.log(`   ${agents} agents: ` + sum.map((x, h) => `h${h + 1} ${(x / n[h]!).toFixed(0)}s`).join('  '));
}

console.log('\nB. Splitting one queue in two (10 erlangs each, or 20 shared), target 80/20');
const one = agentsNeeded(10, AHT, 0.8, T), pool = agentsNeeded(20, AHT, 0.8, T);
for (const [name, load, agents] of [['each split queue', 10, one], ['pooled', 20, pool], ['pooled, keeping all agents', 20, 2 * one]] as const) {
  const s = queueStats(load, agents, AHT, T);
  console.log(`   ${name}: ${agents} agents, busy ${(s.occupancy * 100).toFixed(1)}%, ASA ${s.asaSec.toFixed(1)}s, SL ${(s.serviceLevel * 100).toFixed(1)}%`);
}

console.log('\nC. Handle time creeps from 180s to 200s, team unchanged');
for (const agents of [12, 13, 14]) {
  const a = queueStats(10, agents, 180, T), b = queueStats((100 * 200) / 1800, agents, 200, T);
  console.log(`   ${agents} agents: ASA ${a.asaSec.toFixed(1)}s -> ${b.asaSec.toFixed(1)}s, SL ${(a.serviceLevel * 100).toFixed(1)}% -> ${(b.serviceLevel * 100).toFixed(1)}%`);
}

console.log('\nD. Formula vs simulation (1,000,000 calls, nobody hangs up)');
for (const agents of [11, 12, 13, 14]) {
  const e = queueStats(10, agents, AHT, T);
  const s = simulate({ calls: 1_000_000, warmupCalls: 20_000, arrivalRate: RATE, ahtSec: AHT, agents, thresholdSec: T, seed: 11 });
  console.log(`   ${agents} agents: ASA ${e.asaSec.toFixed(1)}s vs ${s.asaSec.toFixed(1)}s, SL ${(e.serviceLevel * 100).toFixed(1)}% vs ${(s.serviceLevel * 100).toFixed(1)}%`);
}
