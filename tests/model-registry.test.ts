// V2 Phase 3 registry tests. Run: node --test tests/model-registry.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  RULES, listModels, getModel, generateWithModel, generateCandidates,
  registerModel, validateIdentity,
} from "../packages/core/src/index.ts";

test("registry lists M0-M7, M01-TOP and M11, M11 sole official", () => {
  const ids = listModels().map((m) => m.model_id);
  assert.deepEqual(ids, ["M0", "M1", "M01-TOP", "M2", "M3", "M4", "M5", "M6", "M7", "M11"]);
  assert.deepEqual(listModels({ status: "official" }).map((m) => m.model_id), ["M11"]);
  assert.equal(listModels({ category: "machine-learning" }).length, 0);
});

test("registry identities match data/model-profiles.json", () => {
  const profiles = JSON.parse(readFileSync(
    new URL("../data/model-profiles.json", import.meta.url), "utf-8"));
  for (const p of profiles.models) {
    const a = getModel(p.model_id);
    assert.ok(a, p.model_id);
    assert.equal(a.identity.model_version, p.model_version, p.model_id);
    assert.equal(a.identity.model_type, p.model_type, p.model_id);
    assert.equal(a.identity.status, p.status, p.model_id);
  }
});

test("generateWithModel matches legacy generateCandidates exactly", () => {
  const draws: any[] = [];
  for (const id of ["M11", "M0"]) {
    const a = generateWithModel(id, draws, RULES.ssq, 5, 42);
    const b = generateCandidates(draws, RULES.ssq, id, 5, 42);
    assert.deepEqual(a, b);
  }
});

test("governance: non-M11 official and duplicate versions rejected", () => {
  const bad: any = {
    model_id: "M99", model_name: "x", model_version: "1.0.0",
    model_type: "statistical", status: "official",
    supported_lottery_types: ["ssq"], implementation_identifier: "x",
  };
  assert.ok(validateIdentity(bad).length > 0);
  assert.throws(() => registerModel({ identity: bad, generate: () => [] }));
  const dup = getModel("M11")!;
  assert.throws(() => registerModel(dup));
  assert.throws(() => generateWithModel("NOPE", [], RULES.ssq, 5, 1));
});

test("M01-TOP generates exact Top-K research candidates via registry", () => {
  const csv = readFileSync(new URL("../data/exports/ssq_draws.csv", import.meta.url), "utf-8");
  const draws = csv.trim().split("\n").slice(1).map((line) => {
    const [issue, date, main, special] = line.split(",");
    return { issue, date, main: main.split(" ").map(Number),
             special: special.split(" ").map(Number) };
  });
  const cands = generateWithModel("M01-TOP", draws, RULES.ssq, 5, 1);
  assert.equal(cands.length, 5);
  assert.equal(cands[0].modelCode, "M01-TOP");
  for (let i = 1; i < cands.length; i++)
    assert.ok((cands[i - 1].score ?? 0) >= (cands[i].score ?? 0));
  const again = generateWithModel("M01-TOP", draws, RULES.ssq, 5, 999);
  assert.deepEqual(again.map((c) => c.main), cands.map((c) => c.main));
});
