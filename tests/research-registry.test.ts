// M01-TOP Phase D research registry tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  loadResearchEvents, updateResearchRegistry, verifyResearchEvents,
} from "../scripts/research-registry-lib.ts";

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "lucklab-research-")) + "/";
  mkdirSync(root + "data/exports", { recursive: true });
  const src = new URL("../", import.meta.url).pathname;
  for (const code of ["ssq", "dlt"])
    copyFileSync(src + `data/exports/${code}_draws.csv`,
      root + `data/exports/${code}_draws.csv`);
  const registry = JSON.parse(readFileSync(
    src + "data/prediction-registry.json", "utf-8"));
  registry.researchEvents = [];
  writeFileSync(root + "data/prediction-registry.json",
    JSON.stringify(registry, null, 1));
  return root;
}

test("research registry registers Top-5 for both lotteries, idempotent", () => {
  const root = tempRoot();
  const first = updateResearchRegistry(root);
  assert.equal(first.registered.length, 2);
  for (const event of first.registered) {
    assert.equal(event.modelCode, "M01-TOP");
    assert.equal(event.status, "research");
    assert.equal(event.coverage, "GLOBAL_OPTIMUM");
    assert.equal(event.candidates.length, 5);
    assert.ok(event.paramsHash.length >= 16);
    assert.ok(event.snapshotHash.length >= 16);
  }
  const second = updateResearchRegistry(root);
  assert.equal(second.registered.length, 0);
  assert.equal(second.events.length, 2);
  verifyResearchEvents(root, loadResearchEvents(root));
  // M11 official events untouched and separate.
  const file = JSON.parse(readFileSync(root + "data/prediction-registry.json", "utf-8"));
  assert.ok(file.events.every((e: any) => e.modelCode === "M11" || e.eventType === "settlement"));
  assert.equal(file.researchEvents.length, 2);
});

test("research settlement appends without mutating registration", () => {
  const root = tempRoot();
  const { registered } = updateResearchRegistry(root);
  const ssq = registered.find((e) => e.lottery === "ssq")!;
  const before = JSON.stringify(ssq);
  // Append a synthetic draw for the target issue.
  const csvPath = root + "data/exports/ssq_draws.csv";
  const top = ssq.candidates[0];
  writeFileSync(csvPath, readFileSync(csvPath, "utf-8").trimEnd()
    + `\n${ssq.targetIssue},2026-12-29,${top.main.join(" ")},${top.special.join(" ")}\n`);
  const update = updateResearchRegistry(root);
  assert.equal(update.settled.length, 1);
  assert.equal(update.settled[0].results[0].mainHits, 6);
  const events = loadResearchEvents(root);
  const original = events.find((e) => e.id === ssq.id)!;
  assert.equal(JSON.stringify(original), before);
  verifyResearchEvents(root, events);
});
