// Generates docs/PHASE3-STATS-SNAPSHOT.md from the phase-2 database.
// Run: node scripts/stats-snapshot.ts
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
import {
  RULES, frequencies, omissions, structureSummary, coOccurrence,
  uniformityTest, coldHot, type Draw, type LotteryCode,
} from "../packages/core/src/index.ts";

function loadDraws(code: LotteryCode): Draw[] {
  const db = new DatabaseSync(new URL("../db/lucklab.sqlite3", import.meta.url).pathname,
    { readOnly: true });
  const rows = db.prepare(
    `SELECT d.issue, d.draw_date, d.main_numbers, d.special_numbers
     FROM draws d JOIN lotteries l ON l.id = d.lottery_id
     WHERE l.code = ? AND d.status = 'valid' ORDER BY d.issue`).all(code) as any[];
  db.close();
  return rows.map((r) => ({
    issue: r.issue, date: r.draw_date,
    main: r.main_numbers.split(" ").map(Number),
    special: r.special_numbers.split(" ").map(Number),
  }));
}

const fmt = (n: number) => String(n).padStart(2, "0");
let md = `# LUCK LAB 统计快照（第三阶段引擎生成）\n\n生成日期：2026-12-28。所有指标由 packages/core 统计引擎从历史库复算；历史统计不构成未来概率优势。\n`;

for (const code of ["ssq", "dlt"] as LotteryCode[]) {
  const rule = RULES[code];
  const draws = loadDraws(code);
  const latest = draws[draws.length - 1];
  const mainName = code === "ssq" ? "红球" : "前区";
  const specName = code === "ssq" ? "蓝球" : "后区";
  md += `\n## ${rule.name}（共 ${draws.length} 期，最新 ${latest.issue} ${latest.date}：${latest.main.map(fmt).join(" ")} + ${latest.special.map(fmt).join(" ")}）\n`;

  for (const [zone, label] of [["main", mainName], ["special", specName]] as const) {
    const all = uniformityTest(draws, rule, zone);
    const recent = uniformityTest(draws.slice(-100), rule, zone);
    const ch = coldHot(draws, rule, zone, 100, 5);
    const om = [...omissions(draws, rule, zone)].sort((a, b) => b.current - a.current).slice(0, 5);
    const freqAll = [...frequencies(draws, rule, zone)].sort((a, b) => b.total - a.total);
    md += `\n### ${label}\n`;
    md += `- 均匀性卡方检验：全历史 χ²=${all.chiSquare.toFixed(1)}（df=${all.degreesOfFreedom}，p=${all.pValue.toFixed(3)}）；近100期 χ²=${recent.chiSquare.toFixed(1)}（p=${recent.pValue.toFixed(3)}）。p>0.05 表示与均匀随机无显著差异。\n`;
    md += `- 全历史最热：${freqAll.slice(0, 5).map((f) => `${fmt(f.number)}(${f.total}次)`).join("、")}；最冷：${freqAll.slice(-5).reverse().map((f) => `${fmt(f.number)}(${f.total}次)`).join("、")}；理论期望 ${freqAll[0].expectedTotal.toFixed(1)} 次/号。\n`;
    md += `- 近100期最热：${ch.hot.map((f) => `${fmt(f.number)}(${f.windows["100"]}次)`).join("、")}；最冷：${ch.cold.map((f) => `${fmt(f.number)}(${f.windows["100"]}次)`).join("、")}。\n`;
    md += `- 当前遗漏最长：${om.map((o) => `${fmt(o.number)}(遗漏${o.current}期,历史最大${o.max})`).join("、")}。\n`;
  }

  const s = structureSummary(draws, rule);
  const s100 = structureSummary(draws.slice(-100), rule);
  md += `\n### ${mainName}结构（全历史 / 近100期）\n`;
  md += `- 和值均值 ${s.sumMean.toFixed(1)} / ${s100.sumMean.toFixed(1)}（理论 ${s.theoreticalSumMean}），范围 ${s.sumMin}–${s.sumMax}；跨度均值 ${s.spanMean.toFixed(1)}。\n`;
  md += `- 奇偶比分布：${Object.entries(s.oddEven).sort().map(([k, v]) => `${k} ${v}期`).join("、")}。\n`;
  md += `- 含连号期数 ${s.withConsecutive}/${s.draws}（${(100 * s.withConsecutive / s.draws).toFixed(1)}%）；与上期重号期数 ${s.withRepeat}/${s.draws - 1}（${(100 * s.withRepeat / (s.draws - 1)).toFixed(1)}%），平均重号 ${s.repeatMean.toFixed(2)} 个。\n`;
  md += `- 分区总数 ${s.zoneTotals.join(" / ")}（理论各 ${(s.draws * rule.mainCount / rule.zones.length).toFixed(0)}）。\n`;
  const pairs = coOccurrence(draws, rule, "main", 2, 5);
  md += `- ${mainName}双号共现 TOP5：${pairs.map((p) => `${p.numbers.map(fmt).join("-")}(${p.count}次,期望${p.expected.toFixed(0)})`).join("、")}。\n`;
}

writeFileSync(new URL("../docs/PHASE3-STATS-SNAPSHOT.md", import.meta.url), md);
console.log(md);
