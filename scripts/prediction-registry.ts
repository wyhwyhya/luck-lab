#!/usr/bin/env node
// CLI: node scripts/prediction-registry.ts [update|verify]
import {
  loadRegistry,
  updatePredictionRegistry,
  verifyRegistry,
} from "./registry-lib.ts";
import { loadResearchEvents, updateResearchRegistry, verifyResearchEvents } from "./research-registry-lib.ts";

const root = new URL("../", import.meta.url).pathname;
const command = process.argv[2] ?? "update";

if (command === "verify") {
  const registry = loadRegistry(root);
  verifyRegistry(registry);
  const researchEvents = loadResearchEvents(root);
  verifyResearchEvents(root, researchEvents);
  console.log(`prediction registry verified: ${registry.events.length} M11 events, ${researchEvents.length} M01-TOP research events`);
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
  const research = updateResearchRegistry(root);
  for (const event of research.registered) {
    console.log(`registered M01-TOP (research) ${event.lottery} ${event.targetIssue}: ${event.id} ${event.eventHash}`);
  }
  console.log(`prediction registry updated: ${registry.events.length} M11 events, ${research.events.length} M01-TOP research events`);
} else {
  throw new Error(`unknown command ${command}`);
}
