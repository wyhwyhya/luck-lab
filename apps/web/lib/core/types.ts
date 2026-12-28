// LUCK LAB core types. Pure data, no IO anywhere in packages/core.

export type LotteryCode = "ssq" | "dlt";

export interface LotteryRule {
  code: LotteryCode;
  name: string;
  mainCount: number;    // numbers drawn from main pool
  mainMax: number;      // main pool is 1..mainMax
  specialCount: number;
  specialMax: number;
  bigThreshold: number; // main number >= threshold counts as "big"
  zones: [number, number][]; // inclusive main-pool zones
}

export const RULES: Record<LotteryCode, LotteryRule> = {
  ssq: {
    code: "ssq", name: "双色球",
    mainCount: 6, mainMax: 33, specialCount: 1, specialMax: 16,
    bigThreshold: 17, zones: [[1, 11], [12, 22], [23, 33]],
  },
  dlt: {
    code: "dlt", name: "超级大乐透",
    mainCount: 5, mainMax: 35, specialCount: 2, specialMax: 12,
    bigThreshold: 18, zones: [[1, 12], [13, 24], [25, 35]],
  },
};

export interface Draw {
  issue: string;
  date: string; // YYYY-MM-DD
  main: number[];    // sorted ascending
  special: number[]; // sorted ascending
}
