// M01-TOP Phase B walk-forward backtest runner.
// Protocol: docs/M01-TOP-PHASE-B-PROTOCOL.md (frozen before the run).
// Modes:
//   chunk <ssq|dlt> <fromIdx> <toIdx> <out.json>
//   sensitivity <variant> <out.json>   (pre-locked sample, every 5th period)
//   analyze <chunkDir> <out.json>
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import {
  RULES, generateM01Top, evaluate, makeRng,
  M01_TOP_DEFAULT_PARAMS, type Draw, type LotteryCode, type M01TopParams,
} from "../packages/core/src/index.ts";

const root = new URL("../", import.meta.url).pathname;
const TRAIN_START = 500;
const LOCKED_START: Record<LotteryCode, number> = { ssq: 2800, dlt: 2300 }; // 0-based target index

function loadDraws(code: LotteryCode): Draw[] {
  const lines = readFileSync(root + `data/exports/${code}_draws.csv`, "utf-8")
    .trim().split("\n").slice(1);
  return lines.map((l) => {
    const [issue, date, main, special] = l.split(",");
    return {
      issue, date,
      main: main.split(" ").map(Number),
      special: special.split(" ").map(Number),
    };
  });
}

interface PeriodRecord {
  idx: number;
  issue: string;
  date: string;
  actualMain: number[];
  actualSpecial: number[];
  top: { main: number[]; special: number[]; score: number }[];
}

function runRange(
  code: LotteryCode, from: number, to: number,
  params: M01TopParams, step = 1,
): PeriodRecord[] {
  const draws = loadDraws(code);
  const rule = RULES[code];
  const out: PeriodRecord[] = [];
  for (let t = from; t < to; t += step) {
    const result = generateM01Top(draws.slice(0, t), rule, 50, params);
    out.push({
      idx: t, issue: draws[t].issue, date: draws[t].date,
      actualMain: draws[t].main, actualSpecial: draws[t].special,
      top: result.records.map((r) => ({
        main: r.main, special: r.special, score: r.score,
      })),
    });
  }
  return out;
}

// ---------- statistics ----------
function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937
    + t * (-1.821255978 + t * 1.330274429))));
  const upper = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * poly;
  return x >= 0 ? 1 - upper : upper;
}

// Exact null variance of one period's mean hits per ticket when the actual
// draw is uniform and independent of the K tickets (overlap accounted for).
function nullPeriodVariance(
  tickets: number[][], pool: number, drawCount: number,
): number {
  const k = tickets.length;
  const counts = new Array(pool + 1).fill(0);
  for (const ticket of tickets) for (const n of ticket) counts[n]++;
  const sumC = k * drawCount;
  const sumC2 = counts.reduce((a, c) => a + c * c, 0);
  const p = drawCount / pool;
  const varTotal = p * (1 - p) / (pool - 1) * (pool * sumC2 - sumC * sumC);
  return varTotal / (k * k);
}

function bootstrapCi(values: number[], seed: number): [number, number] {
  const rng = makeRng(seed);
  const means: number[] = [];
  const reps = 2000;
  for (let r = 0; r < reps; r++) {
    let sum = 0;
    for (let i = 0; i < values.length; i++)
      sum += values[Math.floor(rng() * values.length)];
    means.push(sum / values.length);
  }
  means.sort((a, b) => a - b);
  return [means[Math.floor(0.025 * reps)], means[Math.floor(0.975 * reps)]];
}

function holm(pValues: number[]): number[] {
  const order = pValues.map((p, i) => [p, i] as const)
    .sort((a, b) => a[0] - b[0]);
  const out = new Array(pValues.length).fill(1);
  let running = 0;
  order.forEach(([p, i], rank) => {
    running = Math.max(running, Math.min(1, (pValues.length - rank) * p));
    out[i] = running;
  });
  return out;
}

function summarize(code: LotteryCode, periods: PeriodRecord[], label: string) {
  const rule = RULES[code];
  const theoryMain = rule.mainCount * rule.mainCount / rule.mainMax;
  const theorySpecial = rule.specialCount * rule.specialCount / rule.specialMax;
  const byK: Record<string, any> = {};
  for (const k of [1, 5, 10, 50]) {
    let mainSum = 0, specialSum = 0, tickets = 0;
    let nullVarSum = 0, nullVarSpecialSum = 0;
    const periodExcess: number[] = [];
    const mainDist = new Array(rule.mainCount + 1).fill(0);
    const prizeCounts: Record<string, number> = {};
    let coverageSum = 0, overlapSum = 0;
    for (const period of periods) {
      const top = period.top.slice(0, k);
      let periodMain = 0;
      const unique = new Set<number>();
      for (const cand of top) {
        const ev = evaluate(cand as any,
          { issue: period.issue, date: period.date,
            main: period.actualMain, special: period.actualSpecial }, rule);
        mainSum += ev.mainHits; specialSum += ev.specialHits; tickets++;
        periodMain += ev.mainHits;
        mainDist[ev.mainHits]++;
        if (ev.prizeTier)
          prizeCounts[ev.prizeTier] = (prizeCounts[ev.prizeTier] ?? 0) + 1;
        cand.main.forEach((n) => unique.add(n));
      }
      periodExcess.push(periodMain / k - theoryMain);
      nullVarSum += nullPeriodVariance(top.map((c) => c.main),
        rule.mainMax, rule.mainCount);
      nullVarSpecialSum += nullPeriodVariance(top.map((c) => c.special),
        rule.specialMax, rule.specialCount);
      coverageSum += unique.size;
      if (k > 1) {
        let pairs = 0, overlap = 0;
        for (let i = 0; i < k; i++)
          for (let j = i + 1; j < k; j++) {
            pairs++;
            overlap += top[i].main.filter((n) => top[j].main.includes(n)).length;
          }
        overlapSum += overlap / pairs;
      }
    }
    const t = periods.length;
    const avgMain = mainSum / tickets;
    const excess = avgMain - theoryMain;
    const nullSe = Math.sqrt(nullVarSum) / t;
    const z = nullSe > 0 ? excess / nullSe : 0;
    const avgSpecial = specialSum / tickets;
    const specialExcess = avgSpecial - theorySpecial;
    const specialSe = Math.sqrt(nullVarSpecialSum) / t;
    byK[String(k)] = {
      periods: t, tickets,
      avgMainHits: avgMain, theoryMain, excessMain: excess,
      nullSe, z, pTwoSided: 2 * (1 - normalCdf(Math.abs(z))),
      bootstrapCi95: bootstrapCi(periodExcess, 20261228 + k),
      avgSpecialHits: avgSpecial, theorySpecial, excessSpecial: specialExcess,
      specialZ: specialSe > 0 ? specialExcess / specialSe : 0,
      mainHitsDist: mainDist, prizeCounts,
      avgUniqueMainNumbers: coverageSum / t,
      avgPairwiseMainOverlap: k > 1 ? overlapSum / t : null,
    };
  }
  // Rank-band mean main hits (does higher score rank hit more?)
  const bands: [string, number, number][] = [
    ["rank1", 0, 1], ["rank2-5", 1, 5], ["rank6-10", 5, 10], ["rank11-50", 10, 50],
  ];
  const rankBands: Record<string, number> = {};
  for (const [name, lo, hi] of bands) {
    let sum = 0, count = 0;
    for (const period of periods)
      for (const cand of period.top.slice(lo, hi)) {
        sum += cand.main.filter((n) => period.actualMain.includes(n)).length;
        count++;
      }
    rankBands[name] = sum / count;
  }
  return { label, periods: periods.length, byK, rankBands };
}

const mode = process.argv[2];
if (mode === "chunk") {
  const [, , , code, from, to, out] = process.argv;
  const records = runRange(code as LotteryCode, Number(from), Number(to),
    M01_TOP_DEFAULT_PARAMS);
  writeFileSync(out, JSON.stringify(records));
  console.log(code, from, to, records.length);
} else if (mode === "sensitivity") {
  const variant = process.argv[3];
  const out = process.argv[4];
  const variants: Record<string, Partial<M01TopParams>> = {
    lambda0: { lambda: 0 }, lambda02: { lambda: 0.2 },
    structure0: { structureWeight: 0 }, structure04: { structureWeight: 0.4 },
    halfLife50: { halfLife: 50 }, halfLife200: { halfLife: 200 },
    alpha0: { alpha: 0 }, gamma0: { gamma: 0 },
  };
  const params = { ...M01_TOP_DEFAULT_PARAMS, ...variants[variant] };
  const result: Record<string, any> = { variant, params };
  for (const code of ["ssq", "dlt"] as LotteryCode[]) {
    const periods = runRange(code, TRAIN_START, LOCKED_START[code], params, 5);
    result[code] = summarize(code, periods, "pre-locked every-5th");
  }
  writeFileSync(out, JSON.stringify(result, null, 2));
  console.log("sensitivity", variant, "done");
} else if (mode === "analyze") {
  const dir = process.argv[3];
  const out = process.argv[4];
  const all: Record<LotteryCode, PeriodRecord[]> = { ssq: [], dlt: [] };
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const records = JSON.parse(readFileSync(dir + "/" + f, "utf-8")) as PeriodRecord[];
    const code = f.startsWith("ssq") ? "ssq" : "dlt";
    all[code].push(...records);
  }
  const report: Record<string, any> = {
    model: "M01-TOP", version: "1.0.0", params: M01_TOP_DEFAULT_PARAMS,
    protocol: "docs/M01-TOP-PHASE-B-PROTOCOL.md",
    generatedAt: new Date().toISOString(), lotteries: {},
  };
  const primaryP: number[] = [];
  const primaryKeys: string[] = [];
  for (const code of ["ssq", "dlt"] as LotteryCode[]) {
    const periods = all[code].sort((a, b) => a.idx - b.idx);
    const locked = periods.filter((p) => p.idx >= LOCKED_START[code]);
    const pre2014 = periods.filter((p) => Number(p.date.slice(0, 4)) < 2014);
    const post2014 = periods.filter((p) => Number(p.date.slice(0, 4)) >= 2014);
    report.lotteries[code] = {
      full: summarize(code, periods, "full walk-forward"),
      locked: summarize(code, locked, "historical locked set"),
      pre2014: summarize(code, pre2014, "target year < 2014"),
      post2014: summarize(code, post2014, "target year >= 2014"),
    };
    for (const k of [1, 5, 10, 50]) {
      primaryP.push(report.lotteries[code].locked.byK[String(k)].pTwoSided);
      primaryKeys.push(`${code} Top-${k}`);
    }
  }
  const adjusted = holm(primaryP);
  report.primaryFamilyHolm = primaryKeys.map((key, i) => ({
    comparison: key, pTwoSided: primaryP[i], holmP: adjusted[i],
  }));
  writeFileSync(out, JSON.stringify(report, null, 2));
  console.log("analysis written", out);
} else {
  throw new Error(`unknown mode: ${mode}`);
}
