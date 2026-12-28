// LUCK LAB statistics engine (phase 3).
// Pure functions: same input -> same output, no IO, no randomness.
// Every metric carries its sample size and theoretical expectation so the UI
// can show "history vs theory" instead of implying predictive power.
// Iron rule: historical frequency / omission / structure is NOT a future
// probability advantage under a fair independent draw.

import type { Draw, LotteryRule } from "./types.ts";

export const WINDOWS = [10, 30, 50, 100, 300] as const;

type Zone = "main" | "special";

function pool(rule: LotteryRule, zone: Zone): { count: number; max: number } {
  return zone === "main"
    ? { count: rule.mainCount, max: rule.mainMax }
    : { count: rule.specialCount, max: rule.specialMax };
}

function numbersOf(draw: Draw, zone: Zone): number[] {
  return zone === "main" ? draw.main : draw.special;
}

// ---------- frequency / cold-hot ----------

export interface NumberFrequency {
  number: number;
  total: number;                 // all-history appearances
  rate: number;                  // total / draws
  expectedTotal: number;         // draws * count / max
  windows: Record<string, number>; // "10" | "30" | ... | "300" -> count
}

export function frequencies(draws: Draw[], rule: LotteryRule, zone: Zone): NumberFrequency[] {
  const { count, max } = pool(rule, zone);
  const total = new Array(max + 1).fill(0);
  const winCounts = new Map<number, number[]>();
  for (const w of WINDOWS) winCounts.set(w, new Array(max + 1).fill(0));
  draws.forEach((d, i) => {
    const age = draws.length - i; // 1 = most recent
    for (const n of numbersOf(d, zone)) {
      total[n]++;
      for (const w of WINDOWS) if (age <= w) winCounts.get(w)![n]++;
    }
  });
  const expected = (draws.length * count) / max;
  return Array.from({ length: max }, (_, i) => i + 1).map((n) => ({
    number: n,
    total: total[n],
    rate: draws.length ? total[n] / draws.length : 0,
    expectedTotal: expected,
    windows: Object.fromEntries(WINDOWS.map((w) => [String(w), winCounts.get(w)![n]])),
  }));
}

export interface ColdHot {
  hot: NumberFrequency[];  // top k by chosen window (or total)
  cold: NumberFrequency[];
  window: number | "all";
}

export function coldHot(
  draws: Draw[], rule: LotteryRule, zone: Zone,
  window: number | "all" = 100, k = 5,
): ColdHot {
  const freq = frequencies(draws, rule, zone);
  const key = (f: NumberFrequency) => (window === "all" ? f.total : f.windows[String(window)]);
  const sorted = [...freq].sort((a, b) => key(b) - key(a) || a.number - b.number);
  return { hot: sorted.slice(0, k), cold: sorted.slice(-k).reverse(), window };
}

// ---------- omission (gap) statistics ----------

export interface Omission {
  number: number;
  current: number;       // draws since last appearance (0 = in latest draw)
  average: number;       // mean gap between appearances (in draws)
  max: number;           // largest historical gap
  min: number;           // smallest historical gap
  appearances: number;
  lastIssue: string | null;
  gapDistribution: Record<string, number>; // gap length -> times
}

export function omissions(draws: Draw[], rule: LotteryRule, zone: Zone): Omission[] {
  const { max } = pool(rule, zone);
  const positions = new Map<number, number[]>();
  for (let n = 1; n <= max; n++) positions.set(n, []);
  draws.forEach((d, i) => {
    for (const n of numbersOf(d, zone)) positions.get(n)!.push(i);
  });
  return Array.from({ length: max }, (_, i) => i + 1).map((n) => {
    const pos = positions.get(n)!;
    const gaps: number[] = [];
    for (let i = 1; i < pos.length; i++) gaps.push(pos[i] - pos[i - 1] - 1);
    const dist: Record<string, number> = {};
    for (const g of gaps) dist[String(g)] = (dist[String(g)] ?? 0) + 1;
    return {
      number: n,
      current: pos.length ? draws.length - 1 - pos[pos.length - 1] : draws.length,
      average: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0,
      max: gaps.length ? Math.max(...gaps) : 0,
      min: gaps.length ? Math.min(...gaps) : 0,
      appearances: pos.length,
      lastIssue: pos.length ? draws[pos[pos.length - 1]].issue : null,
      gapDistribution: dist,
    };
  });
}

// ---------- combination structure ----------

export interface Structure {
  odd: number; even: number;
  big: number; small: number;
  sum: number;
  max: number; min: number; span: number;
  consecutivePairs: number; // adjacent pairs differing by 1
  sameTailPairs: number;    // pairs sharing the units digit
  zoneCounts: number[];
  repeatFromPrev: number;   // main numbers also in previous draw (-1 if none)
  neighborFromPrev: number; // main numbers adjacent (+-1) to a previous main number
}

export function structureOf(draw: Draw, rule: LotteryRule, prev?: Draw): Structure {
  const m = draw.main;
  let consecutivePairs = 0, sameTailPairs = 0;
  for (let i = 0; i < m.length; i++) {
    for (let j = i + 1; j < m.length; j++) {
      if (m[j] - m[i] === 1) consecutivePairs++;
      if (m[j] % 10 === m[i] % 10) sameTailPairs++;
    }
  }
  const zoneCounts = rule.zones.map(([lo, hi]) => m.filter((n) => n >= lo && n <= hi).length);
  let repeatFromPrev = -1, neighborFromPrev = -1;
  if (prev) {
    const prevSet = new Set(prev.main);
    repeatFromPrev = m.filter((n) => prevSet.has(n)).length;
    neighborFromPrev = m.filter((n) => prevSet.has(n - 1) || prevSet.has(n + 1)).length;
  }
  return {
    odd: m.filter((n) => n % 2 === 1).length,
    even: m.filter((n) => n % 2 === 0).length,
    big: m.filter((n) => n >= rule.bigThreshold).length,
    small: m.filter((n) => n < rule.bigThreshold).length,
    sum: m.reduce((a, b) => a + b, 0),
    max: Math.max(...m), min: Math.min(...m), span: Math.max(...m) - Math.min(...m),
    consecutivePairs, sameTailPairs, zoneCounts, repeatFromPrev, neighborFromPrev,
  };
}

export interface StructureSummary {
  draws: number;
  oddEven: Record<string, number>;   // "3:3" -> draws
  bigSmall: Record<string, number>;
  sumMean: number; sumMin: number; sumMax: number;
  sumHistogram: Record<string, number>; // bucket of 10 -> draws
  spanMean: number;
  withConsecutive: number;           // draws containing >=1 consecutive pair
  withRepeat: number;                // draws repeating >=1 main number from prev
  repeatMean: number;
  zoneTotals: number[];              // total main numbers per zone
  theoreticalSumMean: number;
}

export function structureSummary(draws: Draw[], rule: LotteryRule): StructureSummary {
  const oddEven: Record<string, number> = {};
  const bigSmall: Record<string, number> = {};
  const sumHistogram: Record<string, number> = {};
  const zoneTotals = rule.zones.map(() => 0);
  let sumTotal = 0, spanTotal = 0, withConsecutive = 0, withRepeat = 0, repeatTotal = 0;
  let sumMin = Infinity, sumMax = -Infinity;
  draws.forEach((d, i) => {
    const s = structureOf(d, rule, i > 0 ? draws[i - 1] : undefined);
    oddEven[`${s.odd}:${s.even}`] = (oddEven[`${s.odd}:${s.even}`] ?? 0) + 1;
    bigSmall[`${s.big}:${s.small}`] = (bigSmall[`${s.big}:${s.small}`] ?? 0) + 1;
    const bucket = String(Math.floor(s.sum / 10) * 10);
    sumHistogram[bucket] = (sumHistogram[bucket] ?? 0) + 1;
    s.zoneCounts.forEach((c, z) => (zoneTotals[z] += c));
    sumTotal += s.sum; spanTotal += s.span;
    sumMin = Math.min(sumMin, s.sum); sumMax = Math.max(sumMax, s.sum);
    if (s.consecutivePairs > 0) withConsecutive++;
    if (s.repeatFromPrev > 0) withRepeat++;
    if (s.repeatFromPrev >= 0) repeatTotal += s.repeatFromPrev;
  });
  const n = draws.length;
  return {
    draws: n, oddEven, bigSmall,
    sumMean: n ? sumTotal / n : 0, sumMin: n ? sumMin : 0, sumMax: n ? sumMax : 0,
    sumHistogram, spanMean: n ? spanTotal / n : 0,
    withConsecutive, withRepeat,
    repeatMean: n > 1 ? repeatTotal / (n - 1) : 0,
    zoneTotals,
    theoreticalSumMean: (rule.mainCount * (rule.mainMax + 1)) / 2,
  };
}

// ---------- co-occurrence ----------

export interface CoOccurrence {
  numbers: number[];      // pair or triple
  count: number;
  expected: number;       // theoretical expected co-occurrences
  reliable: boolean;      // expected >= MIN_EXPECTED
}

export const MIN_EXPECTED = 10;

function combinations(sorted: number[], k: number): number[][] {
  const out: number[][] = [];
  const walk = (start: number, acc: number[]) => {
    if (acc.length === k) return out.push([...acc]);
    for (let i = start; i < sorted.length; i++) {
      acc.push(sorted[i]); walk(i + 1, acc); acc.pop();
    }
  };
  walk(0, []);
  return out;
}

function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

export function coOccurrence(
  draws: Draw[], rule: LotteryRule, zone: Zone, k: 2 | 3, topN = 20,
): CoOccurrence[] {
  const { count, max } = pool(rule, zone);
  if (count < k) return [];
  const counts = new Map<string, number>();
  for (const d of draws) {
    for (const combo of combinations(numbersOf(d, zone), k)) {
      const key = combo.join("-");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  // P(all k specific numbers in one draw) = C(max-k, count-k) / C(max, count)
  const expected = draws.length * (choose(max - k, count - k) / choose(max, count));
  return [...counts.entries()]
    .map(([key, c]) => ({
      numbers: key.split("-").map(Number),
      count: c, expected, reliable: expected >= MIN_EXPECTED,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, topN);
}

// ---------- uniformity test (chi-square) ----------

export interface UniformityTest {
  chiSquare: number;
  degreesOfFreedom: number;
  pValue: number; // probability of deviation >= observed under uniform draws
  draws: number;
}

// Regularized upper incomplete gamma Q(a, x), Numerical Recipes series /
// continued fraction. Accurate enough for reporting p to 3 decimals.
function gammaincc(a: number, x: number): number {
  if (x < 0 || a <= 0) return NaN;
  if (x === 0) return 1;
  const gln = lgamma(a);
  if (x < a + 1) {
    let ap = a, sum = 1 / a, del = sum;
    for (let i = 0; i < 200; i++) {
      ap++; del *= x / ap; sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 200; i++) {
    const an = -i * (i - a);
    b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
}

function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const ci of c) ser += ci / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

export function uniformityTest(draws: Draw[], rule: LotteryRule, zone: Zone): UniformityTest {
  const freq = frequencies(draws, rule, zone);
  const expected = freq[0]?.expectedTotal ?? 0;
  const chiSquare = expected > 0
    ? freq.reduce((acc, f) => acc + ((f.total - expected) ** 2) / expected, 0)
    : 0;
  const df = freq.length - 1;
  return {
    chiSquare, degreesOfFreedom: df,
    pValue: gammaincc(df / 2, chiSquare / 2),
    draws: draws.length,
  };
}

// V3 Phase 1: plain-language verdict from pre-defined rules only.
// Input: excess over random baseline with CI and multiplicity-adjusted p.
export type VerdictLabel =
  | "与随机基准基本一致" | "当前样本不足以判断"
  | "当前测试表现低于随机基准" | "观察到差异，但尚未证明稳定优势";

export function verdictLabel(
  excess: number, ciLow: number, ciHigh: number, holmP: number,
  minEffect = 0.005,
): VerdictLabel {
  if (![excess, ciLow, ciHigh, holmP].every(Number.isFinite))
    return "当前样本不足以判断";
  if (ciHigh < 0) return "当前测试表现低于随机基准";
  if (ciLow > 0 && holmP < 0.05 && excess >= minEffect)
    return "观察到差异，但尚未证明稳定优势";
  if (ciHigh - ciLow > 0.1) return "当前样本不足以判断";
  return "与随机基准基本一致";
}
