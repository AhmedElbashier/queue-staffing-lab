import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { agentsNeeded, erlangB, erlangC, offeredLoad, queueStats } from '../src/erlang.ts';
import { rng, simulate } from '../src/simulate.ts';

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('offered load is calls times handle time over the interval', () => {
  assert.equal(offeredLoad(100, 1800, 180), 10);
});

test('Erlang B matches the closed form for small systems', () => {
  // (A^2/2) / (1 + A + A^2/2) with A = 2
  near(erlangB(2, 2), 2 / 5, 1e-12);
  assert.equal(erlangB(3, 0), 1);
});

test('one agent: Erlang C equals utilisation (M/M/1)', () => {
  near(erlangC(0.7, 1), 0.7, 1e-12);
});

test('recursion agrees with the factorial formula', () => {
  const A = 10, N = 14;
  let term = 1, sum = 0;
  for (let k = 0; k < N; k++) { sum += term; term *= A / (k + 1); }
  const top = term * (N / (N - A));
  near(erlangC(A, N), top / (sum + top), 1e-12);
});

test('does not overflow with a large team', () => {
  const p = erlangC(900, 930);
  assert.ok(p > 0 && p < 1);
});

test('agents equal to load is unstable', () => {
  const s = queueStats(10, 10, 180, 20);
  assert.equal(s.asaSec, Infinity);
  assert.equal(s.serviceLevel, 0);
  assert.equal(s.pWait, 1);
});

test('agentsNeeded returns the smallest team that meets the target', () => {
  const n = agentsNeeded(10, 180, 0.8, 20);
  assert.ok(queueStats(10, n, 180, 20).serviceLevel >= 0.8);
  assert.ok(queueStats(10, n - 1, 180, 20).serviceLevel < 0.8);
  assert.throws(() => agentsNeeded(10, 180, 1, 20), RangeError);
});

test('pooling two equal queues needs fewer agents', () => {
  assert.ok(agentsNeeded(20, 180, 0.8, 20) < 2 * agentsNeeded(10, 180, 0.8, 20));
});

test('same seed gives the same numbers', () => {
  const a = rng(42), b = rng(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

for (const agents of [12, 13, 14]) {
  test(`simulation agrees with Erlang C at ${agents} agents`, () => {
    const s = simulate({ calls: 400_000, warmupCalls: 10_000, arrivalRate: 100 / 1800, ahtSec: 180, agents, thresholdSec: 20, seed: 3 });
    const e = queueStats(10, agents, 180, 20);
    near(s.serviceLevel, e.serviceLevel, 0.015);
    near(s.asaSec / e.asaSec, 1, 0.08);
  });
}

test('with patience, an understaffed queue sheds callers instead of growing forever', () => {
  const s = simulate({ calls: 100_000, warmupCalls: 5_000, arrivalRate: 100 / 1800, ahtSec: 180, agents: 9, thresholdSec: 20, patienceSec: 120, seed: 5 });
  assert.ok(s.abandonRate > 0.1); // 10 erlangs into 9 agents: at least 10% cannot be served
  assert.ok(s.asaSec < 180);
});

test('patienceSec of 0 abandons every call that must wait', () => {
  // Zero mean patience is a valid (degenerate) distribution: hang up if wait > 0.
  // Must not be treated as "omit patience" via a truthy check on 0.
  const s = simulate({
    calls: 50_000,
    warmupCalls: 2_000,
    arrivalRate: 100 / 1800,
    ahtSec: 180,
    agents: 9,
    thresholdSec: 20,
    patienceSec: 0,
    seed: 5,
  });
  assert.ok(s.abandonRate > 0.05, `expected abandonments with zero patience, got ${s.abandonRate}`);
  assert.ok(s.waits.every((w) => w.wait === 0), 'answered calls must have had zero wait');
});

const cli = (...args: string[]) => spawnSync(process.execPath, ['dist/cli.js', ...args], { encoding: 'utf8' });

test('cli prints JSON', () => {
  const r = cli('--calls', '100', '--aht', '180', '--json');
  assert.equal(r.status, 0);
  const j = JSON.parse(r.stdout);
  assert.equal(j.load, 10);
  assert.equal(j.rows[0].asaSec, null);
});

test('cli rejects bad input with exit code 64', () => {
  for (const a of [[], ['--calls', '0', '--aht', '180'], ['--calls', '10', '--aht', '180', '--target', '100/20'], ['--nope']]) {
    assert.equal(cli(...a).status, 64, a.join(' '));
  }
});

test('agentsNeeded rejects non-finite or negative loads', () => {
  for (const load of [Infinity, -Infinity, NaN, -1]) {
    assert.throws(() => agentsNeeded(load, 180, 0.8, 20), RangeError);
  }
  assert.equal(agentsNeeded(0, 180, 0.8, 20), 1);
});

test('cli rejects values that overflow or take too long to calculate', () => {
  const cases: [string[], RegExp][] = [
    [['--calls', '1e308', '--aht', '1e308'], /offered load must be at most/],
    [['--calls', '100', '--aht', '180', '--interval', '1e308'], /--interval is too large/],
    [['--calls', '100', '--aht', '180', '--interval', '1e-323'], /offered load must be at most/],
    [['--calls', '2000000', '--aht', '1800'], /offered load must be at most/],
    [['--calls', '1001', '--aht', '1800', '--patience', '120'], /offered load must be at most 1000 erlangs with --patience/],
    [['--calls', '1e308', '--aht', '1e-308', '--interval', '0.001', '--patience', '120'], /arrival rate is too large/],
    [['--calls', '10', '--aht', '180', '--target', '80/' + '9'.repeat(310)], /--target/],
    [['--calls', '10', '--aht', '180', '--target', '0.0' + '0'.repeat(324) + '1/20'], /--target/],
  ];
  for (const [args, message] of cases) {
    const r = spawnSync(process.execPath, ['dist/cli.js', ...args], { encoding: 'utf8', timeout: 3000 });
    assert.equal(r.status, 64, args.join(' '));
    assert.equal(r.stdout, '');
    assert.match(r.stderr, message, args.join(' '));
  }
});

test('cli still accepts fractional values and large queues below the limit', () => {
  for (const args of [
    ['--calls', '0.5', '--aht', '180.5', '--target', '80/0'],
    ['--calls', '1e2', '--aht', '180'],
    ['--calls', '900', '--aht', '1800'],
  ]) {
    const r = cli(...args, '--json');
    assert.equal(r.status, 0, args.join(' '));
  }
});
