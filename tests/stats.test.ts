// Phase-3 golden tests. Run: node --test tests/stats.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  RULES, frequencies, omissions, structureOf, structureSummary,
  coOccurrence, uniformityTest, coldHot, type Draw,
} from "../packages/core/src/index.ts";

const ssq = RULES.ssq, dlt = RULES.dlt;

function loadDraws(code: "ssq" | "dlt"): Draw[] {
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

test("handcrafted frequency / omission / structure", () => {
  const draws: Draw[] = [
    { issue: "1", date: "2026-01-01", main: [1, 2, 3, 17, 32, 33], special: [5] },
    { issue: "2", date: "2026-01-04", main: [1, 5, 9, 17, 20, 33], special: [5] },
    { issue: "3", date: "2026-01-06", main: [2, 5, 9, 11, 20, 30], special: [16] },
  ];
  const f = frequencies(draws, ssq, "main");
  assert.equal(f.find((x) => x.number === 1)!.total, 2);
  assert.equal(f.find((x) => x.number === 33)!.windows["10"], 2);
  assert.equal(f.find((x) => x.number === 4)!.total, 0);
  const o = omissions(draws, ssq, "main");
  assert.equal(o.find((x) => x.number === 33)!.current, 1);
  assert.equal(o.find((x) => x.number === 1)!.current, 1);
  assert.equal(o.find((x) => x.number === 30)!.current, 0);
  assert.equal(o.find((x) => x.number === 4)!.current, 3);
  const s = structureOf(draws[0], ssq);
  assert.deepEqual([s.odd, s.even, s.big, s.small, s.sum, s.span], [4, 2, 3, 3, 88, 32]);
  assert.equal(s.consecutivePairs, 3); // 1-2, 2-3, 32-33
  assert.deepEqual(s.zoneCounts, [3, 1, 2]);
  const s2 = structureOf(draws[1], ssq, draws[0]);
  assert.equal(s2.repeatFromPrev, 3); // 1, 17, 33
});

test("golden: SSQ last-200 red/blue frequencies match independent analysis", () => {
  const draws = loadDraws("ssq").slice(-200);
  const red = frequencies(draws, ssq, "main").map((f) => f.total);
  assert.deepEqual(red, [40,47,37,43,38,35,30,30,45,42,29,26,48,39,34,35,31,
    38,34,27,28,43,31,50,40,30,33,34,30,49,35,34,35]);
  const blue = frequencies(draws, ssq, "special").map((f) => f.total);
  assert.deepEqual(blue, [13,17,15,17,15,7,11,16,7,16,12,15,11,7,10,11]);
  const sum = structureSummary(draws, ssq);
  assert.deepEqual(sum.zoneTotals, [416, 383, 401]);
  const oddTotal = draws.reduce((a, d) => a + d.main.filter((n) => n % 2).length, 0);
  assert.equal(oddTotal, 598);
});

test("golden: SSQ last-100 chi-square matches earlier computation", () => {
  const draws = loadDraws("ssq").slice(-100);
  const red = uniformityTest(draws, ssq, "main");
  assert.ok(Math.abs(red.chiSquare - 26.6) < 0.2, `chi2=${red.chiSquare}`);
  assert.ok(red.pValue > 0.6 && red.pValue < 0.85, `p=${red.pValue}`);
  const blue = uniformityTest(draws, ssq, "special");
  assert.ok(Math.abs(blue.chiSquare - 15.8) < 0.2, `chi2=${blue.chiSquare}`);
});

test("full history sanity: both lotteries", () => {
  for (const [code, rule, n] of [["ssq", ssq, 3546], ["dlt", dlt, 2966]] as const) {
    const draws = loadDraws(code);
    assert.equal(draws.length, n);
    const f = frequencies(draws, rule, "main");
    assert.equal(f.reduce((a, x) => a + x.total, 0), n * rule.mainCount);
    const o = omissions(draws, rule, "main");
    assert.ok(o.every((x) => x.current >= 0 && x.appearances > 0));
    const pairs = coOccurrence(draws, rule, "main", 2, 5);
    assert.equal(pairs.length, 5);
    assert.ok(pairs[0].count >= pairs[4].count);
    assert.ok(pairs[0].reliable); // full-history pair expectation >> 10
    const triples = coOccurrence(draws, rule, "main", 3, 5);
    assert.ok(triples[0].expected > 0);
    const ch = coldHot(draws, rule, "main", 100, 5);
    assert.equal(ch.hot.length, 5);
    const sum = structureSummary(draws, rule);
    assert.equal(Object.values(sum.oddEven).reduce((a, b) => a + b, 0), n);
    assert.ok(Math.abs(sum.sumMean - sum.theoreticalSumMean) < 2,
      `${code} sumMean=${sum.sumMean} theory=${sum.theoreticalSumMean}`);
  }
});

test("co-occurrence reliability flag on small sample", () => {
  const draws = loadDraws("ssq").slice(-30);
  const triples = coOccurrence(draws, ssq, "main", 3, 5);
  assert.ok(triples.every((t) => !t.reliable));
});

test("V3 verdictLabel follows pre-defined rules", async () => {
  const { verdictLabel } = await import("../packages/core/src/index.ts");
  assert.equal(verdictLabel(0.012, -0.02, 0.045, 1.0), "与随机基准基本一致");
  assert.equal(verdictLabel(-0.047, -0.08, -0.01, 0.554), "当前测试表现低于随机基准");
  assert.equal(verdictLabel(0.03, 0.01, 0.05, 0.01), "观察到差异，但尚未证明稳定优势");
  assert.equal(verdictLabel(0.01, -0.2, 0.22, 0.9), "当前样本不足以判断");
});
