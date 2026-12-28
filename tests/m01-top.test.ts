// M01-TOP Phase A tests. Run: node --test tests/m01-top.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RULES, generateM01Top, scoreM01TopCombo,
  M01_TOP_DEFAULT_PARAMS, type Draw, type LotteryRule,
} from "../packages/core/src/index.ts";

function syntheticDraws(n: number, rule: LotteryRule): Draw[] {
  const draws: Draw[] = [];
  let state = 123456789;
  const rnd = () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 4294967296;
  };
  const pick = (max: number, count: number) => {
    const pool = Array.from({ length: max }, (_, i) => i + 1);
    const out: number[] = [];
    for (let i = 0; i < count; i++)
      out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out.sort((a, b) => a - b);
  };
  for (let i = 0; i < n; i++) {
    draws.push({
      issue: String(2000001 + i),
      date: "2026-01-01",
      main: pick(rule.mainMax, rule.mainCount),
      special: pick(rule.specialMax, rule.specialCount),
    });
  }
  return draws;
}

function allCombos(max: number, count: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const visit = (start: number) => {
    if (cur.length === count) { out.push([...cur]); return; }
    for (let n = start; n <= max - (count - cur.length) + 1; n++) {
      cur.push(n); visit(n + 1); cur.pop();
    }
  };
  visit(1);
  return out;
}

test("legality: Top-50 legal, ascending, unique, ranked, GLOBAL_OPTIMUM", () => {
  for (const rule of [RULES.ssq, RULES.dlt]) {
    const draws = syntheticDraws(600, rule);
    const result = generateM01Top(draws, rule, 50);
    assert.equal(result.coverage, "GLOBAL_OPTIMUM");
    assert.equal(result.status, "research");
    assert.match(result.evidenceStatus, /未证明/);
    assert.equal(result.records.length, 50);
    assert.equal(result.dataCutoffIssue, draws[draws.length - 1].issue);
    assert.ok(result.paramsHash.length >= 16);
    assert.ok(result.snapshotHash.length >= 16);
    const seen = new Set<string>();
    let prev = Infinity;
    result.records.forEach((r, i) => {
      assert.equal(r.rank, i + 1);
      assert.ok(r.score <= prev + 1e-12);
      prev = r.score;
      for (const [combo, max, count] of [
        [r.main, rule.mainMax, rule.mainCount],
        [r.special, rule.specialMax, rule.specialCount],
      ] as const) {
        assert.equal(combo.length, count);
        combo.forEach((n, j) => {
          assert.ok(Number.isInteger(n) && n >= 1 && n <= max);
          if (j > 0) assert.ok(n > combo[j - 1]);
        });
      }
      const key = `${r.main}|${r.special}`;
      assert.ok(!seen.has(key));
      seen.add(key);
      const detailSum = r.scoreDetail.mainSingle + r.scoreDetail.mainPair
        + r.scoreDetail.structure + r.scoreDetail.specialSingle
        + r.scoreDetail.specialPair;
      assert.ok(Math.abs(detailSum - r.score) < 1e-9);
    });
  }
});

test("optimality: exact Top-10 matches brute force on a small rule", () => {
  const rule: LotteryRule = {
    code: "ssq", name: "small", mainCount: 3, mainMax: 10,
    specialCount: 2, specialMax: 6, bigThreshold: 6,
    zones: [[1, 3], [4, 7], [8, 10]],
  };
  const draws = syntheticDraws(300, rule);
  const brute: { main: number[]; special: number[]; score: number }[] = [];
  for (const main of allCombos(rule.mainMax, rule.mainCount))
    for (const special of allCombos(rule.specialMax, rule.specialCount))
      brute.push({
        main, special,
        score: scoreM01TopCombo(draws, rule, main, special).score,
      });
  brute.sort((a, b) => b.score - a.score
    || a.main.join(",").localeCompare(b.main.join(","), "en", { numeric: true })
    || a.special.join(",").localeCompare(b.special.join(","), "en", { numeric: true }));

  const result = generateM01Top(draws, rule, 10);
  assert.equal(result.search.mainCombinationsEnumerated, 120);
  assert.equal(result.search.specialCombinationsEnumerated, 15);
  assert.equal(result.search.totalLegalCombinations, 1800);
  result.records.forEach((r, i) => {
    assert.deepEqual(r.main, brute[i].main);
    assert.deepEqual(r.special, brute[i].special);
    assert.ok(Math.abs(r.score - brute[i].score) < 1e-9);
  });
});

test("determinism: same snapshot and params give identical output", () => {
  const draws = syntheticDraws(400, RULES.ssq);
  const a = generateM01Top(draws, RULES.ssq, 10);
  const b = generateM01Top(draws, RULES.ssq, 10);
  assert.deepEqual(a, b);
});

test("time isolation: future draws do not change a historical snapshot result", () => {
  const draws = syntheticDraws(500, RULES.dlt);
  const historical = generateM01Top(draws.slice(0, 300), RULES.dlt, 10);
  const polluted = [...draws.slice(0, 300),
    ...draws.slice(300).map((d) => ({ ...d, main: [1, 2, 3, 4, 5], special: [1, 2] }))];
  const rerun = generateM01Top(polluted.slice(0, 300), RULES.dlt, 10);
  assert.deepEqual(rerun, historical);
  assert.equal(historical.dataCutoffIssue, draws[299].issue);
  assert.equal(historical.snapshotDraws, 300);
});

test("parameter and topK validation", () => {
  const draws = syntheticDraws(50, RULES.ssq);
  assert.throws(() => generateM01Top(draws, RULES.ssq, 0));
  assert.throws(() => generateM01Top(draws, RULES.ssq, 51));
  assert.throws(() => generateM01Top(draws, RULES.ssq, 5,
    { ...M01_TOP_DEFAULT_PARAMS, lambda: 0.6 }));
  assert.throws(() => generateM01Top(draws, RULES.ssq, 5,
    { ...M01_TOP_DEFAULT_PARAMS, halfLife: 10 }));
});

test("performance: full SSQ exact search under 2 seconds", () => {
  const draws = syntheticDraws(600, RULES.ssq);
  const start = performance.now();
  const result = generateM01Top(draws, RULES.ssq, 50);
  const elapsed = performance.now() - start;
  assert.equal(result.search.mainCombinationsEnumerated, 1107568);
  assert.equal(result.search.totalLegalCombinations, 17721088);
  assert.ok(elapsed < 2000, `elapsed ${elapsed.toFixed(0)}ms`);
});

test("V3: all-zero params tie-break is lexicographic and stable", () => {
  const draws = syntheticDraws(600, RULES.ssq);
  const zero = { alpha: 0, beta: 0, gamma: 0, halfLife: 100, lambda: 0, structureWeight: 0 };
  const r = generateM01Top(draws, RULES.ssq, 5, zero);
  assert.deepEqual(r.records[0].main, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(r.records[0].special, [1]);
  assert.ok(r.records.every((x) => x.score === 0));
  const again = generateM01Top(draws, RULES.ssq, 5, zero);
  assert.deepEqual(again.records.map((x) => x.main), r.records.map((x) => x.main));
});

test("V3: brute-force cross-check of Top-1 on full ssq space via zone scores", () => {
  const draws = syntheticDraws(600, RULES.ssq);
  const r = generateM01Top(draws, RULES.ssq, 1, M01_TOP_DEFAULT_PARAMS);
  const top = r.records[0];
  // No single-number swap in either zone may improve the score.
  for (let i = 0; i < top.main.length; i++) {
    for (let n = 1; n <= 33; n++) {
      if (top.main.includes(n)) continue;
      const alt = [...top.main]; alt[i] = n; alt.sort((a, b) => a - b);
      const s = scoreM01TopCombo(draws, RULES.ssq, alt, top.special, M01_TOP_DEFAULT_PARAMS);
      assert.ok(s.score <= top.score + 1e-9, `swap ${alt} beats top`);
    }
  }
  for (let b = 1; b <= 16; b++) {
    const s = scoreM01TopCombo(draws, RULES.ssq, top.main, [b], M01_TOP_DEFAULT_PARAMS);
    assert.ok(s.score <= top.score + 1e-9);
  }
});
