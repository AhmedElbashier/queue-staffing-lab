/** Offered load in erlangs: average number of calls in progress if nobody ever waited. */
export function offeredLoad(calls: number, intervalSec: number, ahtSec: number): number {
  return (calls * ahtSec) / intervalSec;
}

/** Erlang B by recursion. No factorials, so it does not overflow with hundreds of agents. */
export function erlangB(load: number, agents: number): number {
  let b = 1;
  for (let n = 1; n <= agents; n++) b = (load * b) / (n + load * b);
  return b;
}

/** Erlang C: probability that a caller has to wait at all. 1 when the queue is unstable. */
export function erlangC(load: number, agents: number): number {
  if (agents <= load) return 1;
  const b = erlangB(load, agents);
  return b / (1 - (load / agents) * (1 - b));
}

export interface QueueStats {
  agents: number;
  load: number;
  occupancy: number;
  pWait: number;
  /** Average speed of answer over all calls, seconds. Infinity when unstable. */
  asaSec: number;
  /** Share of calls answered within thresholdSec. */
  serviceLevel: number;
}

export function queueStats(load: number, agents: number, ahtSec: number, thresholdSec: number): QueueStats {
  const stable = agents > load;
  const pWait = erlangC(load, agents);
  return {
    agents,
    load,
    occupancy: Math.min(1, load / agents),
    pWait,
    asaSec: stable ? (pWait * ahtSec) / (agents - load) : Infinity,
    serviceLevel: stable ? 1 - pWait * Math.exp((-(agents - load) * thresholdSec) / ahtSec) : 0,
  };
}

/** Smallest number of agents that reaches the target, e.g. 0.8 of calls in 20 seconds. */
export function agentsNeeded(load: number, ahtSec: number, target: number, thresholdSec: number): number {
  if (!(target > 0 && target < 1)) throw new RangeError('target must be between 0 and 1');
  if (!Number.isFinite(load) || load < 0) throw new RangeError('load must be a finite, non-negative number');
  let n = Math.floor(load) + 1;
  while (queueStats(load, n, ahtSec, thresholdSec).serviceLevel < target) n++;
  return n;
}
