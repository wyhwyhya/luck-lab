// One shard of the rolling backtest. Args: code fromIdx toIdx outFile
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
import { RULES, runBacktestRange, type Draw, type LotteryCode } from "../packages/core/src/index.ts";

const [code, fromS, toS, outFile] = process.argv.slice(2) as [LotteryCode, string, string, string];
const db = new DatabaseSync(new URL("../db/lucklab.sqlite3", import.meta.url).pathname, { readOnly: true });
const rows = db.prepare(
  `SELECT d.issue, d.draw_date, d.main_numbers, d.special_numbers
   FROM draws d JOIN lotteries l ON l.id = d.lottery_id
   WHERE l.code = ? AND d.status = 'valid' ORDER BY d.issue`).all(code) as any[];
db.close();
const draws: Draw[] = rows.map((r) => ({
  issue: r.issue, date: r.draw_date,
  main: r.main_numbers.split(" ").map(Number),
  special: r.special_numbers.split(" ").map(Number),
}));
const opts = {
  trainStart: 500, candidatesPerPeriod: 5, seedBase: 20261228,
  modelCodes: ["M0", "M1", "M2", "M3", "M4", "M5", "M6", "M7"],
  m6Simulations: 2000, segmentBoundaryYear: 2014,
};
const t0 = Date.now();
const aggs = runBacktestRange(draws, RULES[code], Number(fromS), Number(toS), opts);
writeFileSync(outFile, JSON.stringify(aggs));
console.log(code, fromS, toS, "done in", Math.round((Date.now() - t0) / 1000), "s");
