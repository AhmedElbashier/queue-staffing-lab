# queue-staffing-lab

Ten agents and ten agents' worth of calls: the hours balance, and the queue grows all day. This zero-dependency TypeScript CLI shows how many agents a call queue needs, and a small simulator checks the formula.

![Simulated average wait by hour for 10, 11, 12 and 14 agents](docs/wait-by-hour.png)

## Quick start

Requires Node.js 22.18+.

```bash
npm ci
npm run build
node dist/cli.js --calls 100 --aht 180
node dist/cli.js --calls 100 --aht 180 --patience 120
node dist/cli.js --calls 240 --aht 210 --interval 60 --target 90/10 --json
```

```
100 calls / 30 min, AHT 180s -> 10.00 erlangs of work

  agents      busy  must wait  avg wait    in 20s
      10    100.0%     100.0%     grows      0.0%
      11     90.9%      68.2%    122.8s     39.0%
      12     83.3%      44.9%     40.4s     64.0%
      13     76.9%      28.5%     17.1s     79.6%
      14     71.4%      17.4%      7.8s     88.8%   <- meets 80/20
      15     66.7%      10.2%      3.7s     94.1%
```

| Option | Meaning |
|---|---|
| `--calls` | calls offered in the interval |
| `--aht` | average handle time in seconds, including wrap-up |
| `--interval` | interval length in minutes, default 30 |
| `--target` | percent/seconds, default `80/20` |
| `--patience` | mean caller patience in seconds; adds simulated hang-ups |
| `--json` | machine-readable output. An unstable queue has `asaSec: null` |

The CLI supports an offered load of up to 1,000,000 erlangs, or 1,000 erlangs with `--patience`.

Exit codes: `0` ok, `64` usage error.

## What's inside

- `src/erlang.ts`: Erlang B by recursion, Erlang C, average wait, service level, agents needed
- `src/simulate.ts`: seeded first-come, first-served queue with optional caller patience
- `scripts/experiments.ts`: prints the numbers used in the article (`npm run experiments`, saved in `docs/experiments.txt`)
- `test/`: closed-form checks, formula against simulation, CLI behaviour

## Limits

Erlang C assumes random (Poisson) arrivals at a steady rate, exponential handle times, interchangeable agents and callers who never hang up. The `--patience` columns relax only the last one. The result is agents ready to take calls, so add breaks and absence on top.

All numbers are model output, not measurements from a real contact center.

## License

MIT
