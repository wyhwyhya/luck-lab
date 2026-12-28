// Canonical repo files (CSV + state.json) -> apps/web data + core copy.
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
const root = new URL("../", import.meta.url).pathname;
mkdirSync(root + "apps/web/public/data", { recursive: true });
mkdirSync(root + "apps/web/lib/core", { recursive: true });
const state = JSON.parse(readFileSync(root + "data/state.json", "utf-8"));
let predictionRegistry: any = { version: 1, events: [] };
try {
  predictionRegistry = JSON.parse(readFileSync(root + "data/prediction-registry.json", "utf-8"));
} catch {
  // Registry is created by scripts/prediction-registry.ts / after-draw.
}
const out: any = { generatedAt: new Date().toISOString(), lotteries: {},
  candidates: state.candidates, candidateResults: state.candidateResults ?? [],
  predictionRegistry,
  backtest: state.backtest, sources: state.sources };
for (const code of ["ssq", "dlt"]) {
  const text = readFileSync(root + `data/exports/${code}_draws.csv`, "utf-8");
  out.lotteries[code] = { draws: text.trim().split("\n").slice(1).map((line) => {
    const [issue, date, main, special] = line.split(",");
    return [issue, date, main.split(" ").map(Number), special.split(" ").map(Number)];
  })};
}
writeFileSync(root + "apps/web/public/data/lucklab.json", JSON.stringify(out));
for (const f of readdirSync(root + "packages/core/src")) {
  const src = readFileSync(root + "packages/core/src/" + f, "utf-8")
    .replace(/from "(\.\/[a-z]+)\.ts"/g, 'from "$1"');
  writeFileSync(root + "apps/web/lib/core/" + f, src);
}
console.log("web data exported");
