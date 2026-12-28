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
let modelProfiles: any = { version: 1, categories: [], models: [] };
try {
  modelProfiles = JSON.parse(readFileSync(root + "data/model-profiles.json", "utf-8"));
} catch {
  // Profiles are authored in data/model-profiles.json (V2 Phase 2).
}
let updateLog: any = null;
try { updateLog = JSON.parse(readFileSync(root + "data/update-log.json", "utf-8")); } catch {}
let m01TopSummary: any = null;
try { m01TopSummary = JSON.parse(readFileSync(root + "data/m01-top-backtest-summary.json", "utf-8")); } catch {}
const out: any = { generatedAt: new Date().toISOString(), lotteries: {}, updateLog,
  candidates: state.candidates, candidateResults: state.candidateResults ?? [],
  predictionRegistry, researchRegistry: predictionRegistry.researchEvents ?? [], modelProfiles, m01TopSummary,
  backtest: state.backtest, sources: state.sources };
for (const code of ["ssq", "dlt"]) {
  const text = readFileSync(root + `data/exports/${code}_draws.csv`, "utf-8");
  out.lotteries[code] = { draws: text.trim().split("\n").slice(1).map((line) => {
    const [issue, date, main, special] = line.split(",");
    return [issue, date, main.split(" ").map(Number), special.split(" ").map(Number)];
  })};
}
writeFileSync(root + "apps/web/public/data/lucklab.json", JSON.stringify(out));
try {
  const detail = readFileSync(root + "data/backtest-detail.json", "utf-8");
  writeFileSync(root + "apps/web/public/data/backtest-detail.json", detail);
} catch { /* Phase 5 detail exported by scripts/export-backtest-detail.ts */ }
for (const f of readdirSync(root + "packages/core/src")) {
  const src = readFileSync(root + "packages/core/src/" + f, "utf-8")
    .replace(/from "(\.\/[a-z0-9-]+)\.ts"/g, 'from "$1"');
  writeFileSync(root + "apps/web/lib/core/" + f, src);
}
console.log("web data exported");
