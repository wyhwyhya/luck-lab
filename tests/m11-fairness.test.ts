// V3 Phase 1: M11 uniform-sampling fairness tests.
// Statistical tests cannot prove randomness; they detect gross bias.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES, generateM11Candidates, makeRng, uniformSample }
  from "../packages/core/src/index.ts";

function chiSquare(counts: number[], expected: number): number {
  return counts.reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
}

test("M11 single-number frequency uniform (ssq red, 60000 draws)", () => {
  const rng = makeRng(20261228);
  const counts = new Array(33).fill(0);
  const N = 60000;
  for (let i = 0; i < N; i++)
    for (const n of uniformSample(rng, 33, 6)) counts[n - 1]++;
  const chi2 = chiSquare(counts, N * 6 / 33);
  // df=32, 99.9% critical ~62.5; deterministic seed must stay well below
  assert.ok(chi2 < 62.5, `chi2=${chi2.toFixed(1)}`);
});

test("M11 blue frequency uniform and independent of red sum", () => {
  const rng = makeRng(987654321);
  const blue = new Array(16).fill(0);
  let hiBlueHiSum = 0, hiBlue = 0, loBlueHiSum = 0, loBlue = 0;
  const N = 40000;
  for (let i = 0; i < N; i++) {
    const main = uniformSample(rng, 33, 6);
    const b = uniformSample(rng, 16, 1)[0];
    blue[b - 1]++;
    const hiSum = main.reduce((a, x) => a + x, 0) > 102;
    if (b > 8) { hiBlue++; if (hiSum) hiBlueHiSum++; }
    else { loBlue++; if (hiSum) loBlueHiSum++; }
  }
  assert.ok(chiSquare(blue, N / 16) < 37.7, "blue chi2 df15 99.9%");
  const diff = Math.abs(hiBlueHiSum / hiBlue - loBlueHiSum / loBlue);
  assert.ok(diff < 0.02, `independence diff=${diff.toFixed(4)}`);
});

test("M11 dlt front/back uniform, no duplicates within ticket", () => {
  const cands = generateM11Candidates(RULES.dlt, 2000, 424242);
  const keys = new Set(cands.map((c) => c.main.join("-") + "+" + c.special.join("-")));
  assert.equal(keys.size, 2000);
  for (const c of cands) {
    assert.equal(new Set(c.main).size, 5);
    assert.equal(new Set(c.special).size, 2);
    assert.ok(c.main.every((n) => n >= 1 && n <= 35));
    assert.ok(c.special.every((n) => n >= 1 && n <= 12));
    assert.equal(c.score, null);
  }
});

test("M11 seed reproducibility", () => {
  const a = generateM11Candidates(RULES.ssq, 5, 2026150);
  const b = generateM11Candidates(RULES.ssq, 5, 2026150);
  assert.deepEqual(a.map((c) => [c.main, c.special]),
                   b.map((c) => [c.main, c.special]));
});
