#!/usr/bin/env node
// CLI: node scripts/prediction-registry.ts [update|verify]
import {
  loadRegistry,
  updatePredictionRegistry,
  verifyRegistry,
} from "./registry-lib.ts";

const root = new URL("../", import.meta.url).pathname;
const command = process.argv[2] ?? "update";

if (command === "verify") {
  const registry = loadRegistry(root);
  verifyRegistry(registry);
  console.log(`prediction registry verified: ${registry.events.length} events`);
} else if (command === "update") {
  const { registered, settled, registry } = updatePredictionRegistry(root);
  for (const event of settled) {
    console.log(`settled ${event.lottery} ${event.targetIssue}:`,
      event.results.map((r) => `${r.mainHits}+${r.specialHits}`).join(", "));
  }
  for (const event of registered) {
    console.log(`registered M11 ${event.lottery} ${event.targetIssue}: ${event.id} ${event.eventHash}`);
    for (const candidate of event.candidates) {
      console.log(" ",
        candidate.main.map((n) => String(n).padStart(2, "0")).join(" "),
        "+",
        candidate.special.map((n) => String(n).padStart(2, "0")).join(" "));
    }
  }
  console.log(`prediction registry updated: ${registry.events.length} events`);
} else {
  throw new Error(`unknown command ${command}`);
}
