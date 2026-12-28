// Algorithm phase-3 tests: M11 official engine + append-only registry.
// Run: node --test tests/m11-registry.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RULES,
  generateCandidates,
  generateM11Candidates,
  registryRegistrations,
  uniformCombinationCount,
  uniformLogProbability,
  type LotteryCode,
} from "../packages/core/src/index.ts";
import {
  deriveM11Seed,
  loadRegistry,
  registerNextM11,
  settleAvailableM11,
  verifyRegistry,
} from "../scripts/registry-lib.ts";

const root = new URL("../", import.meta.url).pathname;

test("M11 generates legal unique candidates with no score", () => {
  for (const code of ["ssq", "dlt"] as LotteryCode[]) {
    const rule = RULES[code];
    const candidates = generateM11Candidates(rule, 5, 20261228);
    assert.equal(candidates.length, 5);
    assert.equal(new Set(candidates.map((c) => c.main.join("-") + "+" + c.special.join("-"))).size, 5);
    for (const candidate of candidates) {
      assert.equal(candidate.modelCode, "M11");
      assert.equal(candidate.score, null);
      assert.equal(candidate.main.length, rule.mainCount);
      assert.equal(new Set(candidate.main).size, rule.mainCount);
      assert.equal(candidate.special.length, rule.specialCount);
      assert.equal(new Set(candidate.special).size, rule.specialCount);
      assert.equal(candidate.scoreDetail.uniformLogProbability, uniformLogProbability(rule));
    }
    assert.deepEqual(
      generateCandidates([], rule, "M11", 5, 20261228).map((c) => [c.main, c.special]),
      candidates.map((c) => [c.main, c.special]),
    );
  }
  assert.equal(Math.round(uniformCombinationCount(RULES.ssq)), 17721088);
  assert.equal(Math.round(uniformCombinationCount(RULES.dlt)), 21425712);
});

test("M11 seed derivation is deterministic and input-sensitive", () => {
  const input = {
    previousHash: "GENESIS",
    lottery: "ssq" as const,
    targetIssue: "2026150",
    dataHash: "a".repeat(64),
    configHash: "b".repeat(64),
  };
  assert.equal(deriveM11Seed(input), deriveM11Seed(input));
  assert.notEqual(deriveM11Seed(input), deriveM11Seed({ ...input, targetIssue: "2026151" }));
});

test("registry registration is idempotent and hash-chain verifiable", () => {
  const registry = { version: 1 as const, events: [] };
  const first = registerNextM11(root, registry, "ssq", "2026-12-28T14:20:00+08:00");
  assert.ok(first);
  assert.equal(first.modelCode, "M11");
  assert.equal(first.candidates.length, 5);
  const snapshot = JSON.stringify(first);
  const second = registerNextM11(root, registry, "ssq", "2026-12-28T14:21:00+08:00");
  assert.equal(second, null);
  assert.equal(registryRegistrations(registry).length, 1);
  assert.equal(JSON.stringify(registryRegistrations(registry)[0]), snapshot);
  verifyRegistry(registry);
});

test("settlement appends without mutating registration", () => {
  const registry = { version: 1 as const, events: [] };
  const registration = registerNextM11(root, registry, "dlt", "2026-12-28T14:20:00+08:00");
  assert.ok(registration);
  const before = JSON.stringify(registration);
  // Target draw is not in the frozen CSV yet at phase-3 implementation time;
  // settlement must therefore be a no-op rather than inventing a result.
  const settled = settleAvailableM11(root, registry, "2026-12-28T14:21:00+08:00");
  assert.equal(settled.length, 0);
  assert.equal(JSON.stringify(registryRegistrations(registry)[0]), before);
  verifyRegistry(registry);
});

test("saved registry verifies if present", () => {
  const registry = loadRegistry(root);
  verifyRegistry(registry);
});
