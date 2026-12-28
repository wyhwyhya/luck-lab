// M01-TOP Top-Ranked Intelligence (research model, Phase A).
//
// Scheme B score:
//   S(combo) = sum_i a_i + sum_{i<j} b_ij + g(main combo)
// where a_i combines standardized frequency, time-decayed frequency and
// capped omission ratio; b_ij is a shrunken co-occurrence score; and g is a
// negative quadratic structure penalty (sum / odd-even / zone deviation).
//
// The score is an internal ranking quantity only. It is NOT a probability
// and does not imply any predictive advantage. M11 remains the sole
// official engine. Exact search enumerates every main-zone and special-zone
// combination separately; because the score decomposes as main + special,
// merging the exact zone rankings yields the exact global Top-K.

import type { Draw, LotteryRule } from "./types.ts";

export const M01_TOP_MODEL = {
  code: "M01-TOP",
  name: "最高评分优选模型",
  version: "1.0.0",
  status: "research",
  evidenceStatus: "研究模型：未证明具有预测优势",
} as const;

export interface M01TopParams {
  alpha: number;           // frequency weight, 0..1
  beta: number;            // decayed-frequency weight, 0..1
  gamma: number;           // omission weight, 0..1
  halfLife: number;        // decay half-life in draws, 20..500
  lambda: number;          // co-occurrence weight, 0..0.5
  structureWeight: number; // structure penalty coefficient, 0..1
}

export const M01_TOP_DEFAULT_PARAMS: M01TopParams = {
  alpha: 0.3,
  beta: 0.3,
  gamma: 0.2,
  halfLife: 100,
  lambda: 0.1,
  structureWeight: 0.2,
};

export type SearchCoverage = "GLOBAL_OPTIMUM" | "SEARCH_BEST" | "APPROXIMATE";

export interface M01TopScoreDetail {
  mainSingle: number;
  mainPair: number;
  structure: number;
  specialSingle: number;
  specialPair: number;
}

export interface M01TopRecord {
  rank: number;
  main: number[];
  special: number[];
  score: number;
  scoreDetail: M01TopScoreDetail;
}

export interface M01TopResult {
  modelId: string;
  modelVersion: string;
  status: "research";
  evidenceStatus: string;
  lottery: string;
  params: M01TopParams;
  paramsHash: string;
  dataCutoffIssue: string | null;
  snapshotHash: string;
  snapshotDraws: number;
  coverage: SearchCoverage;
  search: {
    method: "exact-separable-enumeration";
    mainCombinationsEnumerated: number;
    specialCombinationsEnumerated: number;
    totalLegalCombinations: number;
  };
  generatedAt: string | null;
  experimentId: string | null;
  records: M01TopRecord[];
}

interface ZoneScorer {
  single: number[];
  pair: number[][]; // pair[i][j], i<j used
}

function validateParams(p: M01TopParams): void {
  const ranges: [keyof M01TopParams, number, number][] = [
    ["alpha", 0, 1], ["beta", 0, 1], ["gamma", 0, 1],
    ["halfLife", 20, 500], ["lambda", 0, 0.5], ["structureWeight", 0, 1],
  ];
  for (const [key, lo, hi] of ranges) {
    if (!Number.isFinite(p[key]) || p[key] < lo || p[key] > hi)
      throw new Error(`M01-TOP param ${key} must be within [${lo}, ${hi}]`);
  }
}

function validateCombo(combo: number[], max: number, count: number, label: string): void {
  if (combo.length !== count)
    throw new Error(`${label} must contain ${count} numbers`);
  for (let i = 0; i < combo.length; i++) {
    if (!Number.isInteger(combo[i]) || combo[i] < 1 || combo[i] > max)
      throw new Error(`${label} number out of range: ${combo[i]}`);
    if (i > 0 && combo[i] <= combo[i - 1])
      throw new Error(`${label} must be strictly ascending without duplicates`);
  }
}

function validateDraws(draws: Draw[], rule: LotteryRule): void {
  for (const d of draws) {
    validateCombo(d.main, rule.mainMax, rule.mainCount, "draw main");
    validateCombo(d.special, rule.specialMax, rule.specialCount, "draw special");
  }
}

// Deterministic 64-bit FNV-1a hash (hex). Pure and identical in Node/browser.
export function m01TopHash(text: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = (1n << 64n) - 1n;
  for (let i = 0; i < text.length; i++) {
    h ^= BigInt(text.charCodeAt(i) & 0xff);
    h = (h * prime) & mask;
    h ^= BigInt((text.charCodeAt(i) >> 8) & 0xff);
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, "0");
}

export function m01TopParamsHash(params: M01TopParams): string {
  const canonical = (Object.keys(M01_TOP_DEFAULT_PARAMS) as (keyof M01TopParams)[])
    .sort().map((k) => `${k}=${params[k]}`).join(";");
  return m01TopHash(`M01-TOP@${M01_TOP_MODEL.version};${canonical}`);
}

export function m01TopSnapshotHash(draws: Draw[], rule: LotteryRule): string {
  const body = draws.map((d) =>
    `${d.issue}|${d.date}|${d.main.join(",")}|${d.special.join(",")}`).join("\n");
  return m01TopHash(`${rule.code}\n${body}`);
}

function buildZoneScorer(
  draws: Draw[], max: number, count: number,
  zone: "main" | "special", params: M01TopParams,
): ZoneScorer {
  const t = draws.length;
  const counts = new Array(max).fill(0);
  const decayed = new Array(max).fill(0);
  const lastSeen = new Array(max).fill(-1);
  const co = Array.from({ length: max }, () => new Array(max).fill(0));
  let weightSum = 0;
  let weightSqSum = 0;

  draws.forEach((d, idx) => {
    const nums = zone === "main" ? d.main : d.special;
    const age = t - 1 - idx;
    const w = Math.pow(0.5, age / params.halfLife);
    weightSum += w;
    weightSqSum += w * w;
    for (const n of nums) {
      counts[n - 1]++;
      decayed[n - 1] += w;
      lastSeen[n - 1] = idx;
    }
    for (let i = 0; i < nums.length; i++)
      for (let j = i + 1; j < nums.length; j++)
        co[nums[i] - 1][nums[j] - 1]++;
  });

  const p = count / max;
  const freqMean = t * p;
  const freqSd = Math.sqrt(Math.max(1e-12, t * p * (1 - p)));
  const decayMean = weightSum * p;
  const decaySd = Math.sqrt(Math.max(1e-12, weightSqSum * p * (1 - p)));
  const expectedOmission = max / count;

  const single = counts.map((c, i) => {
    const zFreq = t === 0 ? 0 : (c - freqMean) / freqSd;
    const zDecay = t === 0 ? 0 : (decayed[i] - decayMean) / decaySd;
    const omission = lastSeen[i] < 0 ? t : t - 1 - lastSeen[i];
    const omissionRatio = Math.min(3, omission / expectedOmission);
    return params.alpha * zFreq + params.beta * zDecay
      + params.gamma * omissionRatio;
  });

  // Expected co-occurrences under uniform sampling without replacement.
  const expectedPair = count < 2 || max < 2
    ? 0
    : t * count * (count - 1) / (max * (max - 1));
  const pair = Array.from({ length: max }, () => new Array(max).fill(0));
  if (expectedPair >= 10) {
    for (let i = 0; i < max; i++)
      for (let j = i + 1; j < max; j++)
        pair[i][j] = params.lambda
          * (co[i][j] - expectedPair) / Math.sqrt(expectedPair);
  }
  // expectedPair < 10: shrink pair scores fully to 0 (insufficient sample).
  return { single, pair };
}

function structurePenaltyFromStats(
  sum: number, odd: number, zoneCounts: number[],
  rule: LotteryRule, weight: number,
): number {
  const k = rule.mainCount;
  const n = rule.mainMax;
  const sumMean = k * (n + 1) / 2;
  const sumVar = k * (n * n - 1) / 12 * (n - k) / Math.max(1, n - 1);
  const sumZ2 = (sum - sumMean) ** 2 / Math.max(1e-12, sumVar);

  const oddPool = Math.ceil(n / 2);
  const oddMean = k * oddPool / n;
  const oddVar = k * (oddPool / n) * (1 - oddPool / n)
    * (n - k) / Math.max(1, n - 1);
  const oddZ2 = (odd - oddMean) ** 2 / Math.max(1e-12, oddVar);

  let zoneChi2 = 0;
  rule.zones.forEach(([lo, hi], i) => {
    const expected = k * (hi - lo + 1) / n;
    zoneChi2 += (zoneCounts[i] - expected) ** 2 / Math.max(1e-12, expected);
  });
  zoneChi2 /= rule.zones.length;

  return -weight * (sumZ2 + oddZ2 + zoneChi2) / 3;
}

function structurePenalty(main: number[], rule: LotteryRule, weight: number): number {
  const zoneCounts = rule.zones.map(([lo, hi]) =>
    main.filter((x) => x >= lo && x <= hi).length);
  return structurePenaltyFromStats(
    main.reduce((a, b) => a + b, 0),
    main.filter((x) => x % 2 === 1).length,
    zoneCounts, rule, weight);
}

interface ScoredCombo {
  combo: number[];
  score: number;
  single: number;
  pair: number;
  structure: number;
}

function scoreZoneCombo(
  combo: number[], scorer: ZoneScorer,
  rule: LotteryRule | null, params: M01TopParams,
): ScoredCombo {
  let single = 0;
  let pair = 0;
  for (const n of combo) single += scorer.single[n - 1];
  for (let i = 0; i < combo.length; i++)
    for (let j = i + 1; j < combo.length; j++)
      pair += scorer.pair[combo[i] - 1][combo[j] - 1];
  const structure = rule ? structurePenalty(combo, rule, params.structureWeight) : 0;
  return { combo: [...combo], score: single + pair + structure, single, pair, structure };
}

function compareScored(a: ScoredCombo, b: ScoredCombo): number {
  if (a.score !== b.score) return b.score - a.score;
  for (let i = 0; i < Math.min(a.combo.length, b.combo.length); i++)
    if (a.combo[i] !== b.combo[i]) return a.combo[i] - b.combo[i];
  return a.combo.length - b.combo.length;
}

// Enumerate every legal combination in one zone and return the exact Top-K.
// Scores are accumulated incrementally during lexicographic enumeration and
// only the bounded Top-K list is retained; every combination is still scored,
// so the result remains a proven global optimum, not a sample.
function enumerateZoneTopK(
  max: number, count: number, k: number,
  scorer: ZoneScorer, rule: LotteryRule | null, params: M01TopParams,
): { top: ScoredCombo[]; enumerated: number } {
  const top: ScoredCombo[] = [];
  const combo: number[] = [];
  const zoneOf = new Array(max + 1).fill(-1);
  if (rule) rule.zones.forEach(([lo, hi], zi) => {
    for (let n = lo; n <= hi; n++) zoneOf[n] = zi;
  });
  const zoneCounts = rule ? new Array(rule.zones.length).fill(0) : [];
  let enumerated = 0;

  const consider = (single: number, pair: number, sum: number, odd: number): void => {
    enumerated++;
    const structure = rule
      ? structurePenaltyFromStats(sum, odd, zoneCounts, rule, params.structureWeight)
      : 0;
    const score = single + pair + structure;
    // Enumeration is lexicographic, so an equal-score later combination can
    // never displace an earlier one under the tie-breaking rule.
    if (top.length === k && score <= top[top.length - 1].score) return;
    const entry: ScoredCombo = {
      combo: [...combo], score, single, pair, structure,
    };
    let pos = top.length;
    while (pos > 0 && compareScored(entry, top[pos - 1]) < 0) pos--;
    top.splice(pos, 0, entry);
    if (top.length > k) top.pop();
  };

  const visit = (
    start: number, single: number, pair: number, sum: number, odd: number,
  ): void => {
    if (combo.length === count) {
      consider(single, pair, sum, odd);
      return;
    }
    const remaining = count - combo.length;
    for (let n = start; n <= max - remaining + 1; n++) {
      let addedPair = 0;
      for (const prev of combo) addedPair += scorer.pair[prev - 1][n - 1];
      combo.push(n);
      if (rule && zoneOf[n] >= 0) zoneCounts[zoneOf[n]]++;
      visit(n + 1, single + scorer.single[n - 1], pair + addedPair,
        sum + n, odd + (n % 2));
      if (rule && zoneOf[n] >= 0) zoneCounts[zoneOf[n]]--;
      combo.pop();
    }
  };
  visit(1, 0, 0, 0, 0);
  return { top, enumerated };
}

export interface M01TopComboScore {
  score: number;
  scoreDetail: M01TopScoreDetail;
}

export function scoreM01TopCombo(
  draws: Draw[], rule: LotteryRule, main: number[], special: number[],
  params: M01TopParams = M01_TOP_DEFAULT_PARAMS,
): M01TopComboScore {
  validateParams(params);
  validateDraws(draws, rule);
  validateCombo(main, rule.mainMax, rule.mainCount, "main");
  validateCombo(special, rule.specialMax, rule.specialCount, "special");
  const mainScorer = buildZoneScorer(draws, rule.mainMax, rule.mainCount, "main", params);
  const specialScorer = buildZoneScorer(
    draws, rule.specialMax, rule.specialCount, "special", params);
  const m = scoreZoneCombo(main, mainScorer, rule, params);
  const s = scoreZoneCombo(special, specialScorer, null, params);
  return {
    score: m.score + s.score,
    scoreDetail: {
      mainSingle: m.single, mainPair: m.pair, structure: m.structure,
      specialSingle: s.single, specialPair: s.pair,
    },
  };
}

export function generateM01Top(
  draws: Draw[], rule: LotteryRule, topK = 5,
  params: M01TopParams = M01_TOP_DEFAULT_PARAMS,
  options: { generatedAt?: string; experimentId?: string } = {},
): M01TopResult {
  validateParams(params);
  validateDraws(draws, rule);
  if (!Number.isInteger(topK) || topK < 1 || topK > 50)
    throw new Error("M01-TOP topK must be an integer within [1, 50]");

  const mainScorer = buildZoneScorer(draws, rule.mainMax, rule.mainCount, "main", params);
  const specialScorer = buildZoneScorer(
    draws, rule.specialMax, rule.specialCount, "special", params);

  // Exactness: score = mainScore + specialScore. Any full combination whose
  // main part ranks below Top-K is beaten by K combinations sharing its
  // special part, so it cannot enter the global Top-K (same for special).
  // Enumerating all zone combinations and merging Top-K x Top-K is exact.
  const mainSearch = enumerateZoneTopK(
    rule.mainMax, rule.mainCount, topK, mainScorer, rule, params);
  const specialSearch = enumerateZoneTopK(
    rule.specialMax, rule.specialCount, topK, specialScorer, null, params);

  const merged: (M01TopRecord & { sortKey: string })[] = [];
  for (const m of mainSearch.top) {
    for (const s of specialSearch.top) {
      merged.push({
        rank: 0,
        main: m.combo,
        special: s.combo,
        score: m.score + s.score,
        scoreDetail: {
          mainSingle: m.single, mainPair: m.pair, structure: m.structure,
          specialSingle: s.single, specialPair: s.pair,
        },
        sortKey: `${m.combo.join(",")}|${s.combo.join(",")}`,
      });
    }
  }
  merged.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const len = Math.min(a.main.length, b.main.length);
    for (let i = 0; i < len; i++)
      if (a.main[i] !== b.main[i]) return a.main[i] - b.main[i];
    for (let i = 0; i < Math.min(a.special.length, b.special.length); i++)
      if (a.special[i] !== b.special[i]) return a.special[i] - b.special[i];
    return 0;
  });

  const records = merged.slice(0, topK).map((r, i) => ({
    rank: i + 1, main: r.main, special: r.special,
    score: r.score, scoreDetail: r.scoreDetail,
  }));

  return {
    modelId: M01_TOP_MODEL.code,
    modelVersion: M01_TOP_MODEL.version,
    status: "research",
    evidenceStatus: M01_TOP_MODEL.evidenceStatus,
    lottery: rule.code,
    params: { ...params },
    paramsHash: m01TopParamsHash(params),
    dataCutoffIssue: draws.length ? draws[draws.length - 1].issue : null,
    snapshotHash: m01TopSnapshotHash(draws, rule),
    snapshotDraws: draws.length,
    coverage: "GLOBAL_OPTIMUM",
    search: {
      method: "exact-separable-enumeration",
      mainCombinationsEnumerated: mainSearch.enumerated,
      specialCombinationsEnumerated: specialSearch.enumerated,
      totalLegalCombinations:
        mainSearch.enumerated * specialSearch.enumerated,
    },
    generatedAt: options.generatedAt ?? null,
    experimentId: options.experimentId ?? null,
    records,
  };
}
