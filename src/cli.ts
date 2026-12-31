#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { agentsNeeded, offeredLoad, queueStats } from './erlang.ts';
import { simulate } from './simulate.ts';

const USAGE = `usage: queue-staffing-lab --calls <n> --aht <seconds> [options]

  --calls <n>        calls offered in the interval
  --aht <s>          average handle time in seconds, including wrap-up
  --interval <min>   interval length in minutes (default 30)
  --target <p/s>     service level target, percent/seconds (default 80/20)
  --patience <s>     mean caller patience; adds simulated abandonment columns
  --json             machine-readable output

exit codes: 0 = ok, 64 = usage error`;

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(64);
}

function options() {
  try {
    return parseArgs({
      options: {
        calls: { type: 'string' }, aht: { type: 'string' }, interval: { type: 'string', default: '30' },
        target: { type: 'string', default: '80/20' }, patience: { type: 'string' },
        json: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h', default: false },
      },
    }).values;
  } catch (e) {
    return fail((e as Error).message);
  }
}

function positive(name: string, raw: string | undefined): number {
  const n = Number(raw);
  if (raw === undefined || !Number.isFinite(n) || n <= 0) fail(`--${name} must be a positive number`);
  return n;
}

const v = options();
if (v.help) { console.log(USAGE); process.exit(0); }
const calls = positive('calls', v.calls);
const aht = positive('aht', v.aht);
const interval = positive('interval', v.interval) * 60;
if (!Number.isFinite(interval)) fail('--interval is too large');
const patience = v.patience === undefined ? undefined : positive('patience', v.patience);
const m = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(v.target);
if (!m || !(Number(m[1]) > 0 && Number(m[1]) < 100)) fail('--target looks like 80/20');
const target = Number(m[1]) / 100;
const threshold = Number(m[2]);
if (!(target > 0 && target < 1) || !Number.isFinite(threshold)) fail('--target looks like 80/20');

const load = offeredLoad(calls, interval, aht);
// Each row scans every agent, and --patience does that scan for every simulated call.
const maxLoad = patience === undefined ? 1_000_000 : 1_000;
if (!Number.isFinite(load) || load > maxLoad) {
  fail(`offered load must be at most ${maxLoad} erlangs${patience === undefined ? '' : ' with --patience'}; check --calls, --aht and --interval`);
}
if (patience !== undefined && !Number.isFinite(calls / interval)) fail('arrival rate is too large to simulate');
const needed = agentsNeeded(load, aht, target, threshold);
const from = Math.max(1, Math.floor(load));
const rows = [];
for (let n = from; n <= needed + 1; n++) {
  const sim = patience === undefined ? undefined : simulate({
    calls: 200_000, warmupCalls: 5_000, arrivalRate: calls / interval, ahtSec: aht, agents: n,
    thresholdSec: threshold, patienceSec: patience, seed: 7,
  });
  rows.push({
    ...queueStats(load, n, aht, threshold),
    ...(sim && { withPatience: { asaSec: sim.asaSec, abandonRate: sim.abandonRate, serviceLevel: sim.serviceLevel } }),
  });
}

if (v.json) {
  console.log(JSON.stringify({ load, needed, target, thresholdSec: threshold, rows }, (_k, x) => (x === Infinity ? null : x), 2));
} else {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const sec = (x: number) => (x === Infinity ? 'grows' : `${x.toFixed(1)}s`);
  console.log(`${calls} calls / ${interval / 60} min, AHT ${aht}s -> ${load.toFixed(2)} erlangs of work\n`);
  const head = ['agents', 'busy', 'must wait', 'avg wait', `in ${threshold}s`];
  if (patience !== undefined) head.push('| sim: hang up', 'avg wait', `in ${threshold}s`);
  const w = head.map((h) => Math.max(h.length, 8));
  const line = (c: string[]) => console.log(c.map((x, i) => x.padStart(w[i]!)).join('  '));
  line(head);
  for (const r of rows) {
    const c = [String(r.agents), pct(r.occupancy), pct(r.pWait), sec(r.asaSec), pct(r.serviceLevel)];
    if (r.withPatience) c.push(pct(r.withPatience.abandonRate), sec(r.withPatience.asaSec), pct(r.withPatience.serviceLevel));
    if (r.agents === needed) c.push(` <- meets ${v.target}`);
    line(c);
  }
}
