// Phase-5 backtest tests: time isolation is the critical property.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES, runBacktestRange, randomBaseline, verdict, type Draw } from "../packages/core/src/index.ts";

// Deterministic synthetic draws (not real data; test fixture only).
function synthetic(n: number): Draw[] {
  const out: Draw[] = [];
  let s = 123456789;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < n; i++) {
    const pool = Array.from({ length: 33 }, (_, k) => k + 1);
    const main: number[] = [];
    for (let k = 0; k < 6; k++) main.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    out.push({
      issue: `2026${String(i + 1).padStart(3, "0")}`, date: "2026-01-01",
      main: main.sort((a, b) => a - b), special: [1 + Math.floor(rnd() * 16)],
    });
  }
  return out;
}

const opts = {
  trainStart: 100, candidatesPerPeriod: 5, seedBase: 42,
  modelCodes: ["M0", "M1", "M7"], m6Simulations: 500, segmentBoundaryYear: 2014,
};

test("time isolation: poisoning future draws does not change past results", () => {
  const draws = synthetic(160);
  const before = runBacktestRange(draws, RULES.ssq, 100, 130, opts);
  const poisoned = draws.map((d, i) =>
    i >= 130 ? { ...d, main: [1, 2, 3, 4, 5, 6], special: [1] } : d);
  const after = runBacktestRange(poisoned, RULES.ssq, 100, 130, opts);
  assert.deepEqual(
    after.map((a) => [a.mainHitsSum, a.specialHitsSum, a.mainHitsDist]),
    before.map((a) => [a.mainHitsSum, a.specialHitsSum, a.mainHitsDist]));
});

test("aggregate accounting", () => {
  const draws = synthetic(160);
  const aggs = runBacktestRange(draws, RULES.ssq, 100, 160, opts);
  for (const a of aggs) {
    assert.equal(a.periods, 60);
    assert.equal(a.tickets, 300);
    assert.equal(a.mainHitsDist.reduce((x, y) => x + y, 0), 300);
    assert.equal(a.periodAvgMainHits.length, 60);
  }
});

test("random baseline near theory on synthetic uniform data", () => {
  const draws = synthetic(600);
  const base = randomBaseline(draws, RULES.ssq, { ...opts, trainStart: 100 }, 10);
  const mean = base.avgMainHitsPerSeed.reduce((a, b) => a + b, 0) / 10;
  assert.ok(Math.abs(mean - 36 / 33) < 0.05, `baseline mean=${mean}`);
  const aggs = runBacktestRange(draws, RULES.ssq, 100, 600, opts);
  const v = verdict(aggs[0], RULES.ssq, base.avgMainHitsPerSeed);
  assert.ok(v.ci95[0] < v.avgMainHits && v.avgMainHits < v.ci95[1] + 0.2);
});
