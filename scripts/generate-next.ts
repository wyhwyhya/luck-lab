// Phase-4: generate next-issue candidates (strategies A-D, 5 each) for both
// lotteries and persist them. Training data: full history (owner decision
// 2026-12-28). Seeds are recorded so every set is reproducible.
// Run: node scripts/generate-next.ts [seed]
import { DatabaseSync } from "node:sqlite";
import {
  RULES, MODELS, STRATEGY_MODEL, generateCandidates,
  type Draw, type LotteryCode, type Strategy,
} from "../packages/core/src/index.ts";

const seedBase = Number(process.argv[2] ?? 20261228);
const dbPath = new URL("../db/lucklab.sqlite3", import.meta.url).pathname;
const db = new DatabaseSync(dbPath);

db.exec(`
CREATE TABLE IF NOT EXISTS model_versions(
  id INTEGER PRIMARY KEY, model_code TEXT, version TEXT, params_json TEXT,
  description TEXT, UNIQUE(model_code, version));
CREATE TABLE IF NOT EXISTS candidate_sets(
  id INTEGER PRIMARY KEY, lottery_id INTEGER, target_issue TEXT, strategy TEXT,
  model_code TEXT, model_version TEXT, seed INTEGER, train_draws INTEGER,
  generated_at TEXT);
CREATE TABLE IF NOT EXISTS candidates(
  id INTEGER PRIMARY KEY, set_id INTEGER, main_numbers TEXT, special_numbers TEXT,
  score REAL, score_detail_json TEXT, structure_json TEXT,
  is_favorite INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS candidate_results(
  id INTEGER PRIMARY KEY, candidate_id INTEGER, draw_issue TEXT,
  main_hits INTEGER, special_hits INTEGER, prize_tier TEXT);
`);

const insModel = db.prepare(
  "INSERT OR IGNORE INTO model_versions(model_code,version,params_json,description) VALUES(?,?,?,?)");
for (const m of MODELS) insModel.run(m.code, m.version, JSON.stringify(m.params), m.description);
insModel.run("M0", "1.0.0", "{}", "纯随机对照（均匀抽样）");

function loadDraws(code: LotteryCode): Draw[] {
  const rows = db.prepare(
    `SELECT d.issue, d.draw_date, d.main_numbers, d.special_numbers
     FROM draws d JOIN lotteries l ON l.id = d.lottery_id
     WHERE l.code = ? AND d.status = 'valid' ORDER BY d.issue`).all(code) as any[];
  return rows.map((r) => ({
    issue: r.issue, date: r.draw_date,
    main: r.main_numbers.split(" ").map(Number),
    special: r.special_numbers.split(" ").map(Number),
  }));
}

const fmt = (n: number) => String(n).padStart(2, "0");
const now = new Date().toISOString();

for (const code of ["ssq", "dlt"] as LotteryCode[]) {
  const rule = RULES[code];
  const draws = loadDraws(code);
  const last = draws[draws.length - 1];
  const targetIssue = String(Number(last.issue) + 1);
  const lotteryId = code === "ssq" ? 1 : 2;
  console.log(`\n== ${rule.name} 下一期 ${targetIssue}（训练 ${draws.length} 期全历史，种子基数 ${seedBase}）`);
  console.log("评分是相对排序，不是中奖概率；每注理论概率相同。");
  (["A", "B", "C", "D"] as Strategy[]).forEach((strategy, si) => {
    const modelCode = STRATEGY_MODEL[strategy];
    const seed = seedBase + si * 1000 + (code === "dlt" ? 500 : 0);
    const cands = generateCandidates(draws, rule, modelCode, 5, seed);
    const setInfo = db.prepare(
      `INSERT INTO candidate_sets(lottery_id,target_issue,strategy,model_code,
       model_version,seed,train_draws,generated_at) VALUES(?,?,?,?,?,?,?,?)`)
      .run(lotteryId, targetIssue, strategy, modelCode,
        cands[0]?.modelVersion ?? "1.0.0", seed, draws.length, now);
    const setId = Number(setInfo.lastInsertRowid);
    const insCand = db.prepare(
      `INSERT INTO candidates(set_id,main_numbers,special_numbers,score,
       score_detail_json,structure_json) VALUES(?,?,?,?,?,?)`);
    const names = { A: "综合统计(M7)", B: "均衡结构(M4)", C: "随机模拟(M6)", D: "纯随机对照" };
    console.log(`\n策略${strategy} ${names[strategy]} seed=${seed}`);
    for (const c of cands) {
      insCand.run(setId, c.main.map(fmt).join(" "), c.special.map(fmt).join(" "),
        c.score, JSON.stringify(c.scoreDetail), JSON.stringify(c.structure));
      console.log(
        `  ${c.main.map(fmt).join(" ")} + ${c.special.map(fmt).join(" ")}` +
        `  评分${c.score} 奇偶${c.structure.odd}:${c.structure.even}` +
        ` 大小${c.structure.big}:${c.structure.small} 和值${c.structure.sum}` +
        ` 分区${c.structure.zoneCounts.join("-")}`);
    }
  });
}
db.close();
console.log("\n已写入 candidate_sets / candidates 表。");
