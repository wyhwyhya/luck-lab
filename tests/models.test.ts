// Phase-4 model tests. Run: node --test tests/models.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  RULES, MODELS, generateCandidates, evaluate, type Draw, type LotteryCode,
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

function assertLegal(cands: ReturnType<typeof generateCandidates>, code: LotteryCode) {
  const rule = RULES[code];
  assert.equal(cands.length, 5);
  const keys = new Set<string>();
  for (const c of cands) {
    assert.equal(c.main.length, rule.mainCount);
    assert.equal(new Set(c.main).size, rule.mainCount);
    assert.ok(c.main.every((n) => n >= 1 && n <= rule.mainMax));
    assert.deepEqual([...c.main].sort((a, b) => a - b), c.main);
    assert.equal(c.special.length, rule.specialCount);
    assert.equal(new Set(c.special).size, rule.specialCount);
    assert.ok(c.special.every((n) => n >= 1 && n <= rule.specialMax));
    assert.ok(c.score >= 0 && c.score <= 100);
    keys.add(c.main.join("-") + "+" + c.special.join("-"));
  }
  assert.equal(keys.size, 5); // all distinct
}

test("all models generate legal distinct candidates, both lotteries", () => {
  for (const code of ["ssq", "dlt"] as LotteryCode[]) {
    const draws = loadDraws(code);
    for (const m of [...MODELS.map((x) => x.code), "M0"]) {
      assertLegal(generateCandidates(draws, RULES[code], m, 5, 42), code);
    }
  }
});

test("seed reproducibility", () => {
  const draws = loadDraws("ssq");
  const a = generateCandidates(draws, RULES.ssq, "M7", 5, 12345);
  const b = generateCandidates(draws, RULES.ssq, "M7", 5, 12345);
  assert.deepEqual(a.map((c) => c.main), b.map((c) => c.main));
  const c = generateCandidates(draws, RULES.ssq, "M7", 5, 999);
  assert.notDeepEqual(a.map((x) => x.main), c.map((x) => x.main));
});

test("M4 balanced structure constraints hold", () => {
  const draws = loadDraws("ssq");
  for (const c of generateCandidates(draws, RULES.ssq, "M4", 5, 7)) {
    assert.ok(Math.abs(c.structure.odd - c.structure.even) <= 2);
    assert.ok(c.structure.zoneCounts.every((z) => z >= 1));
  }
});

test("evaluation and prize tiers", () => {
  const draw: Draw = { issue: "x", date: "2026-12-27", main: [2, 6, 17, 19, 24, 27], special: [12] };
  assert.deepEqual(evaluate({ main: [2, 6, 17, 19, 24, 27], special: [12] }, draw, RULES.ssq),
    { mainHits: 6, specialHits: 1, prizeTier: "一等奖" });
  assert.equal(evaluate({ main: [1, 3, 4, 5, 7, 8], special: [12] }, draw, RULES.ssq).prizeTier,
    "六等奖");
  assert.equal(evaluate({ main: [1, 3, 4, 5, 7, 8], special: [1] }, draw, RULES.ssq).prizeTier,
    null);
  const dltDraw: Draw = { issue: "x", date: "2026-12-26", main: [4, 10, 23, 28, 33], special: [4, 9] };
  assert.equal(evaluate({ main: [4, 10, 23, 28, 33], special: [4, 9] }, dltDraw, RULES.dlt).prizeTier,
    "一等奖");
  assert.equal(evaluate({ main: [4, 10, 23, 28, 1], special: [4, 9] }, dltDraw, RULES.dlt).prizeTier,
    "三等奖"); // 4+2 under 2026 rules
  assert.equal(evaluate({ main: [1, 2, 3, 5, 6], special: [4, 9] }, dltDraw, RULES.dlt).prizeTier,
    "七等奖"); // 0+2
});
