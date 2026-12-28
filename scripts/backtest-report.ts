// Merge backtest shards, compute random baseline + verdicts, persist to DB,
// write docs/PHASE5-BACKTEST.md. Run after shards finish.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import {
  RULES, mergeAggregates, randomBaseline, verdict,
  type Draw, type LotteryCode, type ModelAggregate,
} from "../packages/core/src/index.ts";

const dbPath = new URL("../db/lucklab.sqlite3", import.meta.url).pathname;
const db = new DatabaseSync(dbPath);
db.exec(`
CREATE TABLE IF NOT EXISTS backtest_runs(
  id INTEGER PRIMARY KEY, lottery_id INTEGER, params_json TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS backtest_summaries(
  id INTEGER PRIMARY KEY, run_id INTEGER, model_code TEXT, periods INTEGER,
  tickets INTEGER, avg_main_hits REAL, avg_special_hits REAL,
  baseline_percentile REAL, conclusion TEXT, detail_json TEXT);
`);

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

const opts = {
  trainStart: 500, candidatesPerPeriod: 5, seedBase: 20261228,
  modelCodes: ["M0", "M1", "M2", "M3", "M4", "M5", "M6", "M7"],
  m6Simulations: 2000, segmentBoundaryYear: 2014,
};
const MODEL_NAMES: Record<string, string> = {
  M0: "纯随机对照", M1: "历史频率", M2: "近期加权", M3: "遗漏统计",
  M4: "结构平衡", M5: "共现", M6: "蒙特卡洛", M7: "综合评分",
};

let md = `# LUCK LAB 滚动回测报告（第五阶段）\n\n`;
md += `协议：训练起始 500 期，之后逐期滚动（训练只用目标期之前数据，时间隔离已测试）；每模型每期 5 组；M6 回测模拟数 2000（线上 20000）；随机基准为 M0 同协议 40 个种子分布；结论由百分位模板生成。\n`;

for (const code of ["ssq", "dlt"] as LotteryCode[]) {
  const rule = RULES[code];
  const draws = loadDraws(code);
  const parts: ModelAggregate[][] = [0, 1, 2, 3].map((i) =>
    JSON.parse(readFileSync(new URL(`../data/backtest/${code}-${i}.json`, import.meta.url), "utf-8")));
  const aggs = mergeAggregates(parts);
  const baseline = randomBaseline(draws, rule, opts, 40);
  const baseMean = baseline.avgMainHitsPerSeed.reduce((a, b) => a + b, 0) / 40;
  const theory = (rule.mainCount * rule.mainCount) / rule.mainMax;
  const testPeriods = draws.length - opts.trainStart;

  md += `\n## ${rule.name}（测试 ${testPeriods} 期 × 5 组 = ${testPeriods * 5} 注/模型，理论平均主区命中 ${theory.toFixed(3)}，随机基准均值 ${baseMean.toFixed(3)}）\n\n`;
  md += `| 模型 | 平均主区命中 | 95%CI | 特别区命中率 | 命中≥3主区 | 随机百分位 | 结论 |\n|---|---:|---|---:|---:|---:|---|\n`;

  const runInfo = db.prepare(
    "INSERT INTO backtest_runs(lottery_id,params_json,created_at) VALUES(?,?,?)")
    .run(code === "ssq" ? 1 : 2, JSON.stringify(opts), new Date().toISOString());
  const runId = Number(runInfo.lastInsertRowid);
  const ins = db.prepare(
    `INSERT INTO backtest_summaries(run_id,model_code,periods,tickets,avg_main_hits,
     avg_special_hits,baseline_percentile,conclusion,detail_json) VALUES(?,?,?,?,?,?,?,?,?)`);

  for (const agg of aggs) {
    const v = verdict(agg, rule, baseline.avgMainHitsPerSeed);
    const specialRate = agg.specialHitsSum / agg.tickets;
    const ge3 = agg.mainHitsDist.slice(3).reduce((a, b) => a + b, 0);
    md += `| ${agg.modelCode} ${MODEL_NAMES[agg.modelCode]} | ${v.avgMainHits.toFixed(3)} | ` +
      `${v.ci95[0].toFixed(3)}–${v.ci95[1].toFixed(3)} | ${specialRate.toFixed(3)} | ${ge3} | ` +
      `${(v.baselinePercentile * 100).toFixed(0)}% | ${v.conclusion} |\n`;
    ins.run(runId, agg.modelCode, agg.periods, agg.tickets, v.avgMainHits,
      specialRate, v.baselinePercentile, v.conclusion,
      JSON.stringify({ mainHitsDist: agg.mainHitsDist, prizeCounts: agg.prizeCounts, segments: agg.segments }));
  }

  md += `\n命中分布与奖级（注数）：\n\n`;
  for (const agg of aggs) {
    md += `- ${agg.modelCode}：主区命中分布 [${agg.mainHitsDist.join(", ")}]；奖级 ${JSON.stringify(agg.prizeCounts)}\n`;
  }

  if (code === "dlt") {
    md += `\n大乐透分段（2014 年前 vs 2014 年起，平均前区命中）：\n\n`;
    for (const agg of aggs) {
      const pre = agg.segments.pre, post = agg.segments.post;
      md += `- ${agg.modelCode}：2014前 ${pre.periods}期 ${(pre.mainHitsSum / pre.tickets).toFixed(3)}；` +
        `2014起 ${post.periods}期 ${(post.mainHitsSum / post.tickets).toFixed(3)}（理论 ${theory.toFixed(3)}）\n`;
    }
  }
}

md += `\n## 解读纪律\n\n- 百分位在 2.5%–97.5% 之间即与随机无显著差异；8 个模型同时比较时，个别模型冲到高百分位也可能是多重比较的假阳性，需未来前瞻数据确认。\n- 回测用全历史训练（负责人决定）；大乐透早期偏差的影响见分段表。\n- 任何模型即使回测占优，也不等于未来中奖概率更高。\n`;

writeFileSync(new URL("../docs/PHASE5-BACKTEST.md", import.meta.url), md);
db.close();
console.log(md);
