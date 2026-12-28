// Verify in-repo backtest shards against manifest hashes and published
// summaries. Run: node scripts/verify-backtest-shards.ts
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(root + "data/backtest/manifest.json", "utf-8"));

for (const file of manifest.files) {
  const bytes = readFileSync(root + file.path);
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (bytes.length !== file.bytes || hash !== file.sha256)
    throw new Error(`shard mismatch ${file.path}`);
}
console.log(`manifest ok: ${manifest.files.length} shards`);

// M0-M7 window aggregates must reproduce data/backtest-detail.json windows.
const detail = JSON.parse(readFileSync(root + "data/backtest-detail.json", "utf-8"));
for (const code of ["ssq", "dlt"]) {
  const merged = new Map<string, any>();
  for (let i = 0; i < 4; i++) {
    const parts = JSON.parse(readFileSync(root + `data/backtest/${code}-${i}.json`, "utf-8"));
    for (const a of parts) {
      if (!merged.has(a.modelCode)) { merged.set(a.modelCode, { ...a, periodAvgMainHits: [...a.periodAvgMainHits] }); continue; }
      const m = merged.get(a.modelCode);
      m.periods += a.periods;
      m.periodAvgMainHits.push(...a.periodAvgMainHits);
    }
  }
  for (const [model, agg] of merged) {
    const published = detail.windows[code][model];
    if (agg.periods !== published.periods)
      throw new Error(`periods mismatch ${code} ${model}`);
    for (const w of [30, 50, 100, 300]) {
      const slice = agg.periodAvgMainHits.slice(-w);
      const mean = slice.reduce((a: number, b: number) => a + b, 0) / slice.length;
      if (Math.abs(mean - published.avgMainHits[String(w)]) > 1e-12)
        throw new Error(`window mismatch ${code} ${model} ${w}`);
    }
  }
  console.log(code, "M0-M7 windows reproduced from shards");
}

// M01-TOP compact shards must reproduce locked-set Top-K means in summary.
const summary = JSON.parse(readFileSync(root + "data/m01-top-backtest-summary.json", "utf-8"));
const lockedStart: Record<string, number> = { ssq: 2800, dlt: 2300 };
for (const code of ["ssq", "dlt"]) {
  const periods: any[] = [];
  for (let i = 1; i <= 4; i++)
    periods.push(...JSON.parse(readFileSync(root + `data/backtest/m01-top/${code}-${i}.json`, "utf-8")));
  periods.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < periods.length; i++)
    if (periods[i][0] !== periods[i - 1][0] + 1)
      throw new Error(`M01-TOP shard gap ${code} at idx ${periods[i][0]}`);
  const locked = periods.filter((p) => p[0] >= lockedStart[code]);
  for (const k of [1, 5, 10, 50]) {
    let sum = 0, count = 0;
    for (const p of locked)
      for (const cand of p[5].slice(0, k)) {
        sum += cand[0].filter((n: number) => p[3].includes(n)).length;
        count++;
      }
    const mean = sum / count;
    const published = summary.lotteries[code].locked.byK[String(k)].meanMainHits;
    if (Math.abs(mean - published) > 1e-9)
      throw new Error(`M01-TOP locked mismatch ${code} Top-${k}: ${mean} vs ${published}`);
  }
  console.log(code, `M01-TOP ${periods.length} periods, locked Top-K reproduced`);
}
console.log("backtest shards verified");
