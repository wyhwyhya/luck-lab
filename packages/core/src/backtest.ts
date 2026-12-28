// LUCK LAB rolling backtest engine (phase 5).
// Time isolation is structural: for target index t the models only ever
// receive draws[0..t-1]. Results are reported against a multi-seed pure
// random baseline (M0) and the theoretical expectation. Conclusions are
// templated from the numbers; nothing here can be hand-edited into a win.

import type { Draw, LotteryRule } from "./types.ts";
import {
  createGenContext, generateWithContext, evaluate, makeRng, uniformSample,
} from "./models.ts";

export interface BacktestOptions {
  trainStart: number;          // first target index (train = draws[0..trainStart-1])
  candidatesPerPeriod: number;
  seedBase: number;
  modelCodes: string[];
  m6Simulations: number;
  segmentBoundaryYear: number; // segment split by target year (DLT: 2014)
}

export interface ModelAggregate {
  modelCode: string;
  periods: number;
  tickets: number;
  mainHitsDist: number[];      // index = main hits
  mainHitsSum: number;
  specialHitsSum: number;
  prizeCounts: Record<string, number>;
  periodAvgMainHits: number[]; // per-period mean main hits (for CI)
  segments: Record<string, { periods: number; tickets: number; mainHitsSum: number; specialHitsSum: number }>;
}

function emptyAggregate(modelCode: string, mainCount: number): ModelAggregate {
  return {
    modelCode, periods: 0, tickets: 0,
    mainHitsDist: new Array(mainCount + 1).fill(0),
    mainHitsSum: 0, specialHitsSum: 0, prizeCounts: {},
    periodAvgMainHits: [],
    segments: {
      pre: { periods: 0, tickets: 0, mainHitsSum: 0, specialHitsSum: 0 },
      post: { periods: 0, tickets: 0, mainHitsSum: 0, specialHitsSum: 0 },
    },
  };
}

export function runBacktestRange(
  draws: Draw[], rule: LotteryRule, fromIdx: number, toIdx: number,
  opts: BacktestOptions,
): ModelAggregate[] {
  const aggs = new Map(opts.modelCodes.map((c) => [c, emptyAggregate(c, rule.mainCount)]));
  for (let t = fromIdx; t < toIdx; t++) {
    const train = draws.slice(0, t);       // strictly past data only
    const target = draws[t];
    const ctx = createGenContext(train, rule, opts.seedBase + t);
    opts.modelCodes.forEach((code, mi) => {
      ctx.rng = makeRng(opts.seedBase + t * 100 + mi); // per-model stream
      const cands = generateWithContext(ctx, code, opts.candidatesPerPeriod,
        code === "M6" ? { simulations: opts.m6Simulations } : {});
      const agg = aggs.get(code)!;
      const seg = Number(target.issue.slice(0, 4)) < opts.segmentBoundaryYear
        ? agg.segments.pre : agg.segments.post;
      agg.periods++; seg.periods++;
      let periodHits = 0;
      for (const cand of cands) {
        const ev = evaluate(cand, target, rule);
        agg.tickets++; seg.tickets++;
        agg.mainHitsDist[ev.mainHits]++;
        agg.mainHitsSum += ev.mainHits; seg.mainHitsSum += ev.mainHits;
        agg.specialHitsSum += ev.specialHits; seg.specialHitsSum += ev.specialHits;
        periodHits += ev.mainHits;
        if (ev.prizeTier) agg.prizeCounts[ev.prizeTier] = (agg.prizeCounts[ev.prizeTier] ?? 0) + 1;
      }
      agg.periodAvgMainHits.push(periodHits / cands.length);
    });
  }
  return [...aggs.values()];
}

export function mergeAggregates(parts: ModelAggregate[][]): ModelAggregate[] {
  const byCode = new Map<string, ModelAggregate>();
  for (const part of parts) {
    for (const a of part) {
      if (!byCode.has(a.modelCode)) {
        byCode.set(a.modelCode, JSON.parse(JSON.stringify(a)));
        continue;
      }
      const m = byCode.get(a.modelCode)!;
      m.periods += a.periods; m.tickets += a.tickets;
      a.mainHitsDist.forEach((v, i) => (m.mainHitsDist[i] += v));
      m.mainHitsSum += a.mainHitsSum; m.specialHitsSum += a.specialHitsSum;
      for (const [k, v] of Object.entries(a.prizeCounts)) {
        m.prizeCounts[k] = (m.prizeCounts[k] ?? 0) + v;
      }
      m.periodAvgMainHits.push(...a.periodAvgMainHits);
      for (const seg of ["pre", "post"] as const) {
        m.segments[seg].periods += a.segments[seg].periods;
        m.segments[seg].tickets += a.segments[seg].tickets;
        m.segments[seg].mainHitsSum += a.segments[seg].mainHitsSum;
        m.segments[seg].specialHitsSum += a.segments[seg].specialHitsSum;
      }
    }
  }
  return [...byCode.values()];
}

// Pure-random baseline: same periods, same tickets per period, many seeds.
// Generation bypasses scoring (uniform only) so 20+ seeds are cheap.
export function randomBaseline(
  draws: Draw[], rule: LotteryRule, opts: BacktestOptions, seeds: number,
): { avgMainHitsPerSeed: number[]; avgSpecialHitsPerSeed: number[] } {
  const avgMain: number[] = [], avgSpecial: number[] = [];
  for (let s = 0; s < seeds; s++) {
    let mainSum = 0, specialSum = 0, tickets = 0;
    for (let t = opts.trainStart; t < draws.length; t++) {
      const rng = makeRng(opts.seedBase + 777000 + s * 100000 + t);
      for (let i = 0; i < opts.candidatesPerPeriod; i++) {
        const cand = {
          main: uniformSample(rng, rule.mainMax, rule.mainCount),
          special: uniformSample(rng, rule.specialMax, rule.specialCount),
        };
        const ev = evaluate(cand, draws[t], rule);
        mainSum += ev.mainHits; specialSum += ev.specialHits; tickets++;
      }
    }
    avgMain.push(mainSum / tickets);
    avgSpecial.push(specialSum / tickets);
  }
  return { avgMainHitsPerSeed: avgMain, avgSpecialHitsPerSeed: avgSpecial };
}

export interface ModelVerdict {
  modelCode: string;
  avgMainHits: number;
  theoreticalAvgMainHits: number;
  ci95: [number, number];
  baselinePercentile: number; // % of random seeds this model beats
  conclusion: string;
}

export function verdict(
  agg: ModelAggregate, rule: LotteryRule, baselineAvgMain: number[],
): ModelVerdict {
  const avg = agg.mainHitsSum / agg.tickets;
  const theory = (rule.mainCount * rule.mainCount) / rule.mainMax;
  const per = agg.periodAvgMainHits;
  const mean = per.reduce((a, b) => a + b, 0) / per.length;
  const sd = Math.sqrt(per.reduce((a, x) => a + (x - mean) ** 2, 0) / per.length);
  const half = 1.96 * sd / Math.sqrt(per.length);
  const percentile = baselineAvgMain.filter((b) => b < avg).length / baselineAvgMain.length;
  const conclusion = percentile >= 0.975
    ? "优于随机基准（需前瞻验证，谨防多重比较）"
    : percentile <= 0.025
      ? "差于随机基准"
      : "与随机基准无显著差异";
  return {
    modelCode: agg.modelCode, avgMainHits: avg, theoreticalAvgMainHits: theory,
    ci95: [mean - half, mean + half], baselinePercentile: percentile, conclusion,
  };
}
