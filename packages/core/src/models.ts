// LUCK LAB candidate generation models.
// M11 is the only official generation engine after the algorithm study:
// uniform over all legal combinations, with no score or structure filter.
// M1-M7 remain research models. Their scores are RELATIVE rankings for
// display only -- they are not probabilities and imply no advantage under a
// fair independent draw. Training data = whatever draw list the caller
// passes (phase-4 decision: full history; backtest phase reports segments).

import type { Draw, LotteryRule } from "./types.ts";
import { frequencies, omissions, structureOf, type Structure } from "./stats.ts";

// ---------- seeded RNG (mulberry32) ----------

export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Weighted sampling without replacement (Efraimidis-Spirakis).
export function weightedSample(
  rng: () => number, weights: number[], k: number,
): number[] {
  const keyed = weights.map((w, i) => ({
    n: i + 1,
    key: Math.pow(rng(), 1 / Math.max(w, 1e-9)),
  }));
  keyed.sort((a, b) => b.key - a.key);
  return keyed.slice(0, k).map((x) => x.n).sort((a, b) => a - b);
}

export function uniformSample(rng: () => number, max: number, k: number): number[] {
  return weightedSample(rng, new Array(max).fill(1), k);
}

// ---------- model registry ----------

export interface ModelDef {
  code: string;
  name: string;
  version: string;
  params: Record<string, number>;
  description: string;
}

export const OFFICIAL_MODEL: ModelDef = {
  code: "M11",
  name: "均匀随机正式引擎",
  version: "1.0.0",
  params: {},
  description: "全部合法组合等概率抽样；无评分、无结构筛选、无历史拟合",
};

export const MODELS: ModelDef[] = [
  { code: "M1", name: "历史频率模型", version: "1.0.0", params: {},
    description: "按全历史出现次数加权抽样" },
  { code: "M2", name: "近期频率加权模型", version: "1.0.0", params: { halfLife: 100 },
    description: "近期出现指数衰减加权，半衰期100期" },
  { code: "M3", name: "遗漏统计模型", version: "1.0.0", params: { cap: 3 },
    description: "按当前遗漏/平均遗漏比加权，上限3倍" },
  { code: "M4", name: "号码结构平衡模型", version: "1.0.0", params: {},
    description: "均匀抽样后保留结构落在历史高密度区间的组合" },
  { code: "M5", name: "历史组合共现模型", version: "1.0.0", params: {},
    description: "贪心序贯抽样，后续号码按与已选号码的共现次数加权" },
  { code: "M6", name: "蒙特卡洛随机模拟模型", version: "1.0.0", params: { simulations: 20000 },
    description: "两万组均匀模拟后按结构典型度筛选" },
  { code: "M7", name: "综合特征评分模型", version: "1.0.0",
    params: { wFreq: 0.3, wRecent: 0.3, wOmission: 0.2, wStructure: 0.2 },
    description: "频率/近期/遗漏/结构四特征归一化加权评分" },
];

export const RESEARCH_MODELS = MODELS;
export const MODEL_EVIDENCE_STATUS: Record<string, string> = {
  M11: "正式引擎：均匀随机",
  M0: "历史随机对照",
  M1: "研究模型：未证明具有预测优势",
  M2: "研究模型：未证明具有预测优势",
  M3: "研究模型：未证明具有预测优势",
  M4: "研究模型：未证明具有预测优势",
  M5: "研究模型：未证明具有预测优势",
  M6: "研究模型：未证明具有预测优势",
  M7: "研究模型：未证明具有预测优势",
};

export function logCombination(n: number, k: number): number {
  let out = 0;
  for (let i = 1; i <= k; i++) out += Math.log(n - k + i) - Math.log(i);
  return out;
}

export function uniformLogProbability(rule: LotteryRule): number {
  return -logCombination(rule.mainMax, rule.mainCount)
    - logCombination(rule.specialMax, rule.specialCount);
}

export function uniformCombinationCount(rule: LotteryRule): number {
  return Math.exp(-uniformLogProbability(rule));
}

// ---------- feature weights ----------

function freqWeights(draws: Draw[], rule: LotteryRule, zone: "main" | "special"): number[] {
  return frequencies(draws, rule, zone).map((f) => f.total + 1);
}

function recentWeights(
  draws: Draw[], rule: LotteryRule, zone: "main" | "special", halfLife: number,
): number[] {
  const max = zone === "main" ? rule.mainMax : rule.specialMax;
  const w = new Array(max).fill(1);
  draws.forEach((d, i) => {
    const age = draws.length - 1 - i;
    const decay = Math.pow(0.5, age / halfLife);
    for (const n of zone === "main" ? d.main : d.special) w[n - 1] += decay;
  });
  return w;
}

function omissionWeights(
  draws: Draw[], rule: LotteryRule, zone: "main" | "special", cap: number,
): number[] {
  return omissions(draws, rule, zone).map((o) =>
    Math.min(cap, (o.current + 1) / (o.average + 1)) + 0.1);
}

const normalizeCache = new WeakMap<number[], number[]>();
function normalize(w: number[]): number[] {
  const hit = normalizeCache.get(w);
  if (hit) return hit;
  const out = normalizeUncached(w);
  normalizeCache.set(w, out);
  return out;
}
function normalizeUncached(w: number[]): number[] {
  const min = Math.min(...w), max = Math.max(...w);
  return w.map((x) => (max > min ? (x - min) / (max - min) : 0.5));
}

// ---------- structure typicality (for M4 / M6 / M7) ----------

export interface StructureProfile {
  oddEvenFreq: Map<string, number>;
  zonePatternFreq: Map<string, number>;
  sumMean: number;
  sumSd: number;
}

export function structureProfile(draws: Draw[], rule: LotteryRule): StructureProfile {
  const oddEvenFreq = new Map<string, number>();
  const zonePatternFreq = new Map<string, number>();
  let sumTotal = 0, sumSq = 0;
  for (const d of draws) {
    let odd = 0, sum = 0;
    const zoneCounts = rule.zones.map(() => 0);
    for (const n of d.main) {
      if (n % 2) odd++;
      sum += n;
      for (let z = 0; z < rule.zones.length; z++) {
        if (n >= rule.zones[z][0] && n <= rule.zones[z][1]) { zoneCounts[z]++; break; }
      }
    }
    const oe = `${odd}:${rule.mainCount - odd}`;
    oddEvenFreq.set(oe, (oddEvenFreq.get(oe) ?? 0) + 1);
    const zp = zoneCounts.join("-");
    zonePatternFreq.set(zp, (zonePatternFreq.get(zp) ?? 0) + 1);
    sumTotal += sum; sumSq += sum * sum;
  }
  const sumMean = sumTotal / draws.length;
  const sumSd = Math.sqrt(Math.max(0, sumSq / draws.length - sumMean ** 2));
  return { oddEvenFreq, zonePatternFreq, sumMean, sumSd };
}

// 0..1 typicality: how common this structure shape is in history.
export function structureScore(
  main: number[], rule: LotteryRule, profile: StructureProfile, totalDraws: number,
): number {
  const s = structureOf({ issue: "", date: "", main, special: [] }, rule);
  const oe = (profile.oddEvenFreq.get(`${s.odd}:${s.even}`) ?? 0) / totalDraws;
  const zp = (profile.zonePatternFreq.get(s.zoneCounts.join("-")) ?? 0) / totalDraws;
  const z = (s.sum - profile.sumMean) / profile.sumSd;
  const sumPart = Math.exp(-0.5 * z * z);
  // scale frequency parts against their maxima roughly (0.35 / 0.30 typical)
  return Math.min(1, (Math.min(1, oe / 0.35) + Math.min(1, zp / 0.30) + sumPart) / 3);
}

function isBalanced(main: number[], rule: LotteryRule, profile: StructureProfile): boolean {
  const s = structureOf({ issue: "", date: "", main, special: [] }, rule);
  const oddOk = Math.abs(s.odd - s.even) <= 2;
  const zoneOk = s.zoneCounts.every((c) => c >= 1 && c <= Math.ceil(rule.mainCount / 2) + 1);
  const sumOk = Math.abs(s.sum - profile.sumMean) <= profile.sumSd;
  return oddOk && zoneOk && sumOk;
}

// ---------- candidate generation ----------

export interface Candidate {
  main: number[];
  special: number[];
  structure: Structure;
  score: number | null;             // research models: 0..100 relative score; M11: null
  scoreDetail: Record<string, number>;
  modelCode: string;
  modelVersion: string;
}

export interface GenContext {
  draws: Draw[];
  rule: LotteryRule;
  rng: () => number;
  profile: StructureProfile;
  cache: Map<string, number[]>;
  coMatrix: number[][] | null;
}

export function createGenContext(draws: Draw[], rule: LotteryRule, seed: number): GenContext {
  return {
    draws, rule, rng: makeRng(seed),
    profile: structureProfile(draws, rule),
    cache: new Map(), coMatrix: null,
  };
}

function cached(ctx: GenContext, key: string, make: () => number[]): number[] {
  if (!ctx.cache.has(key)) ctx.cache.set(key, make());
  return ctx.cache.get(key)!;
}

function comboScore(
  ctx: GenContext, main: number[], special: number[],
  mainWeights: number[], specialWeights: number[],
): { score: number; detail: Record<string, number> } {
  const mw = normalize(mainWeights), sw = normalize(specialWeights);
  const mainPart = main.reduce((a, n) => a + mw[n - 1], 0) / main.length;
  const specialPart = special.reduce((a, n) => a + sw[n - 1], 0) / special.length;
  const structPart = structureScore(main, ctx.rule, ctx.profile, ctx.draws.length);
  const detail = {
    mainWeight: round3(mainPart), specialWeight: round3(specialPart),
    structure: round3(structPart),
  };
  return { score: Math.round(1000 * (0.5 * mainPart + 0.2 * specialPart + 0.3 * structPart)) / 10, detail };
}

function round3(x: number): number { return Math.round(x * 1000) / 1000; }

function finish(
  ctx: GenContext, main: number[], special: number[],
  mainWeights: number[], specialWeights: number[], model: ModelDef,
): Candidate {
  const { score, detail } = comboScore(ctx, main, special, mainWeights, specialWeights);
  return {
    main, special,
    structure: structureOf({ issue: "", date: "", main, special }, ctx.rule),
    score, scoreDetail: detail,
    modelCode: model.code, modelVersion: model.version,
  };
}

function finishM11(rule: LotteryRule, main: number[], special: number[]): Candidate {
  return {
    main,
    special,
    structure: structureOf({ issue: "", date: "", main, special }, rule),
    score: null,
    scoreDetail: { uniformLogProbability: uniformLogProbability(rule) },
    modelCode: OFFICIAL_MODEL.code,
    modelVersion: OFFICIAL_MODEL.version,
  };
}

export function generateM11Candidates(
  rule: LotteryRule, count: number, seed: number,
): Candidate[] {
  if (!Number.isInteger(count) || count < 1) throw new Error("count must be a positive integer");
  const rng = makeRng(seed);
  const out: Candidate[] = [];
  const seen = new Set<string>();
  while (out.length < count) {
    const main = uniformSample(rng, rule.mainMax, rule.mainCount);
    const special = uniformSample(rng, rule.specialMax, rule.specialCount);
    const key = main.join("-") + "+" + special.join("-");
    if (seen.has(key)) continue; // exact-duplicate rejection only; no diversity filter
    seen.add(key);
    out.push(finishM11(rule, main, special));
  }
  return out;
}

function generateOne(ctx: GenContext, model: ModelDef): Candidate {
  const { draws, rule, rng, profile } = ctx;
  const p = model.params;
  switch (model.code) {
    case "M1": {
      const mw = cached(ctx,"freqMain",()=>freqWeights(draws, rule, "main")), sw = cached(ctx,"freqSpecial",()=>freqWeights(draws, rule, "special"));
      return finish(ctx, weightedSample(rng, mw, rule.mainCount),
        weightedSample(rng, sw, rule.specialCount), mw, sw, model);
    }
    case "M2": {
      const mw = cached(ctx,"recentMain",()=>recentWeights(draws, rule, "main", p.halfLife));
      const sw = cached(ctx,"recentSpecial",()=>recentWeights(draws, rule, "special", p.halfLife));
      return finish(ctx, weightedSample(rng, mw, rule.mainCount),
        weightedSample(rng, sw, rule.specialCount), mw, sw, model);
    }
    case "M3": {
      const mw = cached(ctx,"omMain",()=>omissionWeights(draws, rule, "main", p.cap));
      const sw = cached(ctx,"omSpecial",()=>omissionWeights(draws, rule, "special", p.cap));
      return finish(ctx, weightedSample(rng, mw, rule.mainCount),
        weightedSample(rng, sw, rule.specialCount), mw, sw, model);
    }
    case "M4": {
      let main = uniformSample(rng, rule.mainMax, rule.mainCount);
      for (let t = 0; t < 500 && !isBalanced(main, rule, profile); t++) {
        main = uniformSample(rng, rule.mainMax, rule.mainCount);
      }
      const mw = cached(ctx,"freqMain",()=>freqWeights(draws, rule, "main")), sw = cached(ctx,"freqSpecial",()=>freqWeights(draws, rule, "special"));
      return finish(ctx, main, uniformSample(rng, rule.specialMax, rule.specialCount), mw, sw, model);
    }
    case "M5": {
      // co-occurrence matrix (main zone), cached per context
      if (!ctx.coMatrix) {
        const co = Array.from({ length: rule.mainMax + 1 },
          () => new Array(rule.mainMax + 1).fill(0));
        for (const d of draws) {
          for (const a of d.main) for (const b of d.main) if (a !== b) co[a][b]++;
        }
        ctx.coMatrix = co;
      }
      const co = ctx.coMatrix;
      const mw = cached(ctx,"freqMain",()=>freqWeights(draws, rule, "main")), sw = cached(ctx,"freqSpecial",()=>freqWeights(draws, rule, "special"));
      const chosen: number[] = [weightedSample(rng, mw, 1)[0]];
      while (chosen.length < rule.mainCount) {
        const w = new Array(rule.mainMax).fill(0).map((_, i) => {
          const n = i + 1;
          if (chosen.includes(n)) return 0;
          return 1 + chosen.reduce((a, c) => a + co[c][n], 0) / draws.length;
        });
        chosen.push(weightedSample(rng, w, 1)[0]);
      }
      return finish(ctx, chosen.sort((a, b) => a - b),
        weightedSample(rng, sw, rule.specialCount), mw, sw, model);
    }
    case "M6": {
      const mw = cached(ctx,"freqMain",()=>freqWeights(draws, rule, "main")), sw = cached(ctx,"freqSpecial",()=>freqWeights(draws, rule, "special"));
      let best: number[] = [], bestScore = -1;
      for (let i = 0; i < p.simulations; i++) {
        const main = uniformSample(rng, rule.mainMax, rule.mainCount);
        const sc = structureScore(main, rule, profile, draws.length);
        if (sc > bestScore) { bestScore = sc; best = main; }
      }
      return finish(ctx, best, uniformSample(rng, rule.specialMax, rule.specialCount), mw, sw, model);
    }
    case "M7": {
      const combine = (zone: "main" | "special") => {
        const f = normalize(cached(ctx, "freq-" + zone, () => freqWeights(draws, rule, zone)));
        const r = normalize(cached(ctx, "recent-" + zone, () => recentWeights(draws, rule, zone, 100)));
        const o = normalize(cached(ctx, "om-" + zone, () => omissionWeights(draws, rule, zone, 3)));
        return f.map((_, i) => 0.1 + p.wFreq * f[i] + p.wRecent * r[i] + p.wOmission * o[i]);
      };
      const mw = combine("main"), sw = combine("special");
      // sample a pool, keep the best by composite score incl. structure
      let best: Candidate | null = null;
      for (let i = 0; i < 200; i++) {
        const cand = finish(ctx, weightedSample(rng, mw, rule.mainCount),
          weightedSample(rng, sw, rule.specialCount), mw, sw, model);
        if (!best || (cand.score ?? -1) > (best.score ?? -1)) best = cand;
      }
      return best!;
    }
    default:
      throw new Error(`unknown model ${model.code}`);
  }
}

export type Strategy = "M11" | "A" | "B" | "C" | "D";
export const STRATEGY_MODEL: Record<Strategy, string> = {
  M11: "M11", // 正式引擎：均匀随机
  A: "M7", // 研究：综合统计
  B: "M4", // 研究：均衡结构
  C: "M6", // 研究：随机模拟
  D: "M0", // 历史纯随机对照
};

export function generateWithContext(
  ctx: GenContext, modelCode: string, count: number,
  paramOverrides: Record<string, number> = {},
): Candidate[] {
  const { draws, rule, rng } = ctx;
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const accept = (cand: Candidate): boolean => {
    const key = cand.main.join("-") + "+" + cand.special.join("-");
    if (seen.has(key)) return false;
    const tooSimilar = out.some((c) =>
      c.main.filter((n) => cand.main.includes(n)).length > rule.mainCount - 3);
    if (tooSimilar) return false;
    seen.add(key); out.push(cand);
    return true;
  };

  if (modelCode === "M11") {
    while (out.length < count) {
      const cand = finishM11(
        rule,
        uniformSample(rng, rule.mainMax, rule.mainCount),
        uniformSample(rng, rule.specialMax, rule.specialCount),
      );
      const key = cand.main.join("-") + "+" + cand.special.join("-");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cand);
    }
    return out;
  }

  if (modelCode === "M6") {
    // One simulation pool for the whole set (v1.1.0), pick diverse top scorers.
    const model = { ...MODELS.find((m) => m.code === "M6")!, version: "1.1.0" };
    const sims = paramOverrides.simulations ?? model.params.simulations;
    const mw = cached(ctx, "freqMain", () => freqWeights(draws, rule, "main"));
    const sw = cached(ctx, "freqSpecial", () => freqWeights(draws, rule, "special"));
    const pool: { main: number[]; sc: number }[] = [];
    for (let i = 0; i < sims; i++) {
      const main = uniformSample(rng, rule.mainMax, rule.mainCount);
      pool.push({ main, sc: structureScore(main, rule, ctx.profile, draws.length) });
    }
    pool.sort((a, b) => b.sc - a.sc);
    for (const item of pool) {
      if (out.length >= count) break;
      accept(finish(ctx, item.main,
        uniformSample(rng, rule.specialMax, rule.specialCount), mw, sw, model));
    }
    return out;
  }

  let guard = 0;
  while (out.length < count && guard++ < count * 200) {
    let cand: Candidate;
    if (modelCode === "M0") {
      const mw = cached(ctx, "freqMain", () => freqWeights(draws, rule, "main"));
      const sw = cached(ctx, "freqSpecial", () => freqWeights(draws, rule, "special"));
      cand = finish(ctx, uniformSample(rng, rule.mainMax, rule.mainCount),
        uniformSample(rng, rule.specialMax, rule.specialCount), mw, sw,
        { code: "M0", name: "纯随机对照", version: "1.0.0", params: {}, description: "均匀随机" });
    } else {
      const base = MODELS.find((m) => m.code === modelCode);
      if (!base) throw new Error(`unknown model ${modelCode}`);
      const model = { ...base, params: { ...base.params, ...paramOverrides } };
      cand = generateOne(ctx, model);
    }
    if (!accept(cand) && guard > count * 100) {
      // relax diversity after many attempts to guarantee count
      const key = cand.main.join("-") + "+" + cand.special.join("-");
      if (!seen.has(key)) { seen.add(key); out.push(cand); }
    }
  }
  return out;
}

export function generateCandidates(
  draws: Draw[], rule: LotteryRule, modelCode: string, count: number, seed: number,
  paramOverrides: Record<string, number> = {},
): Candidate[] {
  if (modelCode === "M11") return generateM11Candidates(rule, count, seed);
  return generateWithContext(createGenContext(draws, rule, seed), modelCode, count, paramOverrides);
}

// ---------- evaluation against an actual draw ----------

export interface Evaluation {
  mainHits: number;
  specialHits: number;
  prizeTier: string | null; // current prize rules; null = no prize
}

export function evaluate(
  cand: { main: number[]; special: number[] }, draw: Draw, rule: LotteryRule,
): Evaluation {
  const mainHits = cand.main.filter((n) => draw.main.includes(n)).length;
  const specialHits = cand.special.filter((n) => draw.special.includes(n)).length;
  let prizeTier: string | null = null;
  if (rule.code === "ssq") {
    if (mainHits === 6 && specialHits === 1) prizeTier = "一等奖";
    else if (mainHits === 6) prizeTier = "二等奖";
    else if (mainHits === 5 && specialHits === 1) prizeTier = "三等奖";
    else if (mainHits === 5 || (mainHits === 4 && specialHits === 1)) prizeTier = "四等奖";
    else if (mainHits === 4 || (mainHits === 3 && specialHits === 1)) prizeTier = "五等奖";
    else if (specialHits === 1) prizeTier = "六等奖";
  } else {
    // DLT current (2026, 7 tiers) mapping by hit pattern
    const key = `${mainHits}+${specialHits}`;
    const tiers: Record<string, string> = {
      "5+2": "一等奖", "5+1": "二等奖", "5+0": "三等奖", "4+2": "三等奖",
      "4+1": "四等奖", "4+0": "五等奖", "3+2": "五等奖",
      "3+1": "六等奖", "2+2": "六等奖",
      "3+0": "七等奖", "2+1": "七等奖", "1+2": "七等奖", "0+2": "七等奖",
    };
    prizeTier = tiers[key] ?? null;
  }
  return { mainHits, specialHits, prizeTier };
}
