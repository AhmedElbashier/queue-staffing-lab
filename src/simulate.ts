/** Small seeded PRNG (mulberry32), so every run of the lab is reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimOptions {
  calls: number;
  /** Mean arrivals per second. */
  arrivalRate: number;
  ahtSec: number;
  agents: number;
  thresholdSec: number;
  /** Mean patience in seconds. Omit for callers who never hang up. */
  patienceSec?: number;
  /** Calls ignored at the start while the empty queue fills. */
  warmupCalls?: number;
  seed?: number;
}

export interface SimResult {
  answered: number;
  abandoned: number;
  abandonRate: number;
  /** Average wait of answered calls, seconds. */
  asaSec: number;
  /** Answered within the threshold, over all offered calls. */
  serviceLevel: number;
  /** Wait of each answered call, with its arrival time. */
  waits: { at: number; wait: number }[];
}

/** First-come first-served queue. Random arrivals, exponential handle time and patience. */
export function simulate(o: SimOptions): SimResult {
  const rand = rng(o.seed ?? 1);
  const exp = (mean: number) => -Math.log(1 - rand()) * mean;
  const freeAt = new Array<number>(o.agents).fill(0);
  const warmup = o.warmupCalls ?? 0;
  const waits: { at: number; wait: number }[] = [];
  let now = 0;
  let abandoned = 0;
  let inTime = 0;
  let total = 0;

  for (let i = 0; i < o.calls + warmup; i++) {
    now += exp(1 / o.arrivalRate);
    const handle = exp(o.ahtSec);
    // Use !== undefined so patienceSec: 0 (hang up if wait > 0) is not treated as "no patience".
    const patience = o.patienceSec !== undefined ? exp(o.patienceSec) : Infinity;

    // First come, first served: this call gets whichever agent is free first.
    let next = 0;
    for (let k = 1; k < freeAt.length; k++) if (freeAt[k]! < freeAt[next]!) next = k;
    const wait = Math.max(0, freeAt[next]! - now);
    const counted = i >= warmup;
    if (counted) total++;

    if (wait > patience) {
      if (counted) abandoned++;
      continue; // hung up in the queue, so no agent time is used
    }
    freeAt[next] = now + wait + handle;
    if (counted) {
      waits.push({ at: now, wait });
      if (wait <= o.thresholdSec) inTime++;
    }
  }
  const sum = waits.reduce((s, w) => s + w.wait, 0);
  return {
    answered: waits.length,
    abandoned,
    abandonRate: abandoned / total,
    asaSec: waits.length ? sum / waits.length : 0,
    serviceLevel: inTime / total,
    waits,
  };
}
