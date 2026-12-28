// Phase-7 after-draw processing on canonical repo files (CSV + state.json):
// 1) evaluate stored candidates whose target issue has now been drawn;
// 2) generate next-issue candidates (A-D x5) if not already present.
// Idempotent: safe to run on every scheduled update.
import { readFileSync, writeFileSync } from "node:fs";
import {
  RULES, STRATEGY_MODEL, generateCandidates, evaluate,
  type Draw, type LotteryCode, type Strategy,
} from "../packages/core/src/index.ts";

const root = new URL("../", import.meta.url).pathname;
const fmt = (n: number) => String(n).padStart(2, "0");

function loadCsv(code: LotteryCode): Draw[] {
  const text = readFileSync(root + `data/exports/${code}_draws.csv`, "utf-8");
  return text.trim().split("\n").slice(1).map((line) => {
    const [issue, date, main, special] = line.split(",");
    return { issue, date, main: main.split(" ").map(Number), special: special.split(" ").map(Number) };
  });
}

const state = JSON.parse(readFileSync(root + "data/state.json", "utf-8"));
state.candidateResults ??= [];
const evaluated = new Set(state.candidateResults.map(
  (r: any) => `${r.lottery_id}|${r.target_issue}|${r.strategy}|${r.main_numbers}`));

for (const code of ["ssq", "dlt"] as LotteryCode[]) {
  const rule = RULES[code];
  const draws = loadCsv(code);
  const byIssue = new Map(draws.map((d) => [d.issue, d]));
  const lotteryId = code === "ssq" ? 1 : 2;

  for (const c of state.candidates.filter((x: any) => x.lottery_id === lotteryId)) {
    const draw = byIssue.get(c.target_issue);
    const key = `${lotteryId}|${c.target_issue}|${c.strategy}|${c.main_numbers}`;
    if (!draw || evaluated.has(key)) continue;
    const ev = evaluate(
      { main: c.main_numbers.split(" ").map(Number), special: c.special_numbers.split(" ").map(Number) },
      draw, rule);
    state.candidateResults.push({
      lottery_id: lotteryId, target_issue: c.target_issue, strategy: c.strategy,
      main_numbers: c.main_numbers, special_numbers: c.special_numbers, ...ev,
    });
    console.log(code, c.target_issue, c.strategy, c.main_numbers, "+", c.special_numbers,
      `命中 ${ev.mainHits}+${ev.specialHits}`, ev.prizeTier ?? "未中奖");
  }

  const last = draws[draws.length - 1];
  const targetIssue = String(Number(last.issue) + 1);
  const have = state.candidates.some(
    (x: any) => x.lottery_id === lotteryId && x.target_issue === targetIssue);
  if (!have) {
    const seedBase = Number(targetIssue) * 10;
    (["A", "B", "C", "D"] as Strategy[]).forEach((strategy, si) => {
      const seed = seedBase + si;
      const cands = generateCandidates(draws, rule, STRATEGY_MODEL[strategy], 5, seed);
      for (const c of cands) {
        state.candidates.push({
          lottery_id: lotteryId, target_issue: targetIssue, strategy,
          model_code: c.modelCode, seed,
          main_numbers: c.main.map(fmt).join(" "),
          special_numbers: c.special.map(fmt).join(" "),
          score: c.score, structure_json: JSON.stringify(c.structure),
        });
      }
    });
    console.log(code, "generated candidates for", targetIssue);
  }
}
writeFileSync(root + "data/state.json", JSON.stringify(state, null, 1));
console.log("after-draw done");
