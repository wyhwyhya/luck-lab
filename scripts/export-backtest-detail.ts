// V2 Phase 5: export historical hit-tracker data.
// - Window aggregates (30/50/100/300/all) from the published backtest shards'
//   per-period mean hits (data/backtest/*.json, same protocol as PHASE5).
// - Recent-period detail regenerated with the identical seed protocol and
//   verified period-by-period against the shards before writing.
import { readFileSync, writeFileSync } from "node:fs";
import {
  RULES, createGenContext, generateWithContext, evaluate, makeRng,
  type Draw, type LotteryCode,
} from "../packages/core/src/index.ts";

const root = new URL("../", import.meta.url).pathname;
const MODELS = ["M0", "M1", "M2", "M3", "M4", "M5", "M6", "M7"];
const RECENT = 200;
const SEED_BASE = 20261228, TRAIN_START = 500, PER = 5, M6_SIMS = 2000;

function loadDraws(code: LotteryCode): Draw[] {
  const text = readFileSync(root + `data/exports/${code}_draws.csv`, "utf-8");
  return text.trim().split("\n").slice(1).map((line) => {
    const [issue, date, main, special] = line.split(",");
    return { issue, date, main: main.split(" ").map(Number),
      special: special.split(" ").map(Number) };
  });
}

function loadShards(code: LotteryCode): Map<string, any> {
  const merged = new Map<string, any>();
  for (let i = 0; i < 4; i++) {
    const parts = JSON.parse(readFileSync(root + `data/backtest/${code}-${i}.json`, "utf-8"));
    for (const a of parts) {
      if (!merged.has(a.modelCode)) { merged.set(a.modelCode, a); continue; }
      const m = merged.get(a.modelCode);
      m.periods += a.periods; m.tickets += a.tickets;
      m.mainHitsSum += a.mainHitsSum; m.specialHitsSum += a.specialHitsSum;
      m.periodAvgMainHits.push(...a.periodAvgMainHits);
    }
  }
  return merged;
}

const out: any = {
  protocol: { trainStart: TRAIN_START, candidatesPerPeriod: PER,
    seedBase: SEED_BASE, m6Simulations: M6_SIMS, recentPeriods: RECENT,
    note: "目标期仅用此前数据；种子协议与第五阶段回测一致，逐期校验通过" },
  windows: {}, recent: {},
};

for (const code of ["ssq", "dlt"] as LotteryCode[]) {
  const draws = loadDraws(code);
  const rule = RULES[code];
  const shards = loadShards(code);
  out.windows[code] = {};
  for (const m of MODELS) {
    const avg: number[] = shards.get(m).periodAvgMainHits;
    const win: Record<string, number> = {};
    for (const w of [30, 50, 100, 300]) {
      const slice = avg.slice(-w);
      win[String(w)] = slice.reduce((a, b) => a + b, 0) / slice.length;
    }
    win.all = avg.reduce((a, b) => a + b, 0) / avg.length;
    out.windows[code][m] = { periods: shards.get(m).periods, avgMainHits: win };
  }
  // Regenerate recent detail with identical protocol; verify vs shards.
  const startIdx = draws.length - RECENT;
  const issues: any[] = [];
  const detail: Record<string, any[]> = Object.fromEntries(MODELS.map((m) => [m, []]));
  for (let t = startIdx; t < draws.length; t++) {
    const train = draws.slice(0, t);
    const target = draws[t];
    issues.push([target.issue, target.date, target.main, target.special]);
    const ctx = createGenContext(train, rule, SEED_BASE + t);
    MODELS.forEach((m, mi) => {
      ctx.rng = makeRng(SEED_BASE + t * 100 + mi);
      const cands = generateWithContext(ctx, m, PER,
        m === "M6" ? { simulations: M6_SIMS } : {});
      const hits = cands.map((c) => evaluate(c, target, rule).mainHits);
      const periodAvg = hits.reduce((a, b) => a + b, 0) / PER;
      const shardAvg = shards.get(m).periodAvgMainHits[t - TRAIN_START];
      if (Math.abs(periodAvg - shardAvg) > 1e-9)
        throw new Error(`mismatch ${code} ${m} issue ${target.issue}: ${periodAvg} vs ${shardAvg}`);
      detail[m].push(cands.map((c) => [c.main, c.special]));
    });
  }
  out.recent[code] = { issues, models: detail };
  console.log(code, "verified", RECENT, "recent periods x", MODELS.length, "models");
}

writeFileSync(root + "data/backtest-detail.json", JSON.stringify(out));
console.log("written data/backtest-detail.json",
  Math.round(JSON.stringify(out).length / 1024), "KB");
