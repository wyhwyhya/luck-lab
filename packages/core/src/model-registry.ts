// V2 Phase 3: unified model interface & registry.
// New models join by implementing ModelAdapter and calling registerModel();
// selector / profile / generator / arena read from here + data/model-profiles.json.
// Governance: only M11 may hold "official" status. Promoting a research model
// requires pre-registration, strict out-of-sample validation and owner review
// (algorithm track); registerModel enforces this at runtime.
import { generateCandidates, type Candidate } from "./models.ts";
import { generateM01Top, M01_TOP_DEFAULT_PARAMS } from "./m01-top.ts";
import { structureOf } from "./stats.ts";
import type { Draw, LotteryCode, LotteryRule } from "./types.ts";

export type ModelCategory =
  | "random" | "statistical" | "probability"
  | "machine-learning" | "ensemble" | "custom";
export type ModelStatus = "official" | "baseline" | "research" | "archived";

export interface ModelIdentity {
  model_id: string;
  model_name: string;
  model_version: string;
  model_type: ModelCategory;
  status: ModelStatus;
  supported_lottery_types: LotteryCode[];
  implementation_identifier: string;
}

export interface ModelAdapter {
  identity: ModelIdentity;
  generate(
    draws: Draw[], rule: LotteryRule, count: number, seed: number,
    params?: Record<string, number>,
  ): Candidate[];
}

const CATEGORIES: ModelCategory[] = [
  "random", "statistical", "probability", "machine-learning", "ensemble", "custom",
];
const registry = new Map<string, ModelAdapter>();

export function validateIdentity(id: ModelIdentity): string[] {
  const errors: string[] = [];
  if (!/^M\d+$/.test(id.model_id) && !/^[A-Z][A-Z0-9_-]*$/.test(id.model_id))
    errors.push(`invalid model_id: ${id.model_id}`);
  if (!/^\d+\.\d+\.\d+$/.test(id.model_version))
    errors.push(`invalid model_version: ${id.model_version}`);
  if (!CATEGORIES.includes(id.model_type))
    errors.push(`unknown model_type: ${id.model_type}`);
  if (id.supported_lottery_types.length === 0)
    errors.push("supported_lottery_types must not be empty");
  if (id.status === "official" && id.model_id !== "M11")
    errors.push("only M11 may be official; promotion needs owner review");
  return errors;
}

export function registerModel(adapter: ModelAdapter): void {
  const errors = validateIdentity(adapter.identity);
  if (errors.length) throw new Error(errors.join("; "));
  const key = `${adapter.identity.model_id}@${adapter.identity.model_version}`;
  if (registry.has(key)) throw new Error(`duplicate model version: ${key}`);
  registry.set(key, adapter);
}

export function listModels(filter?: {
  category?: ModelCategory; status?: ModelStatus;
}): ModelIdentity[] {
  return [...registry.values()]
    .map((a) => a.identity)
    .filter((id) => !filter?.category || id.model_type === filter.category)
    .filter((id) => !filter?.status || id.status === filter.status)
    .sort((a, b) => a.model_id.localeCompare(b.model_id, "en", { numeric: true }));
}

export function getModel(modelId: string): ModelAdapter | undefined {
  const versions = [...registry.values()].filter(
    (a) => a.identity.model_id === modelId);
  return versions[versions.length - 1];
}

export function generateWithModel(
  modelId: string, draws: Draw[], rule: LotteryRule,
  count: number, seed: number, params?: Record<string, number>,
): Candidate[] {
  const adapter = getModel(modelId);
  if (!adapter) throw new Error(`unknown model: ${modelId}`);
  if (!adapter.identity.supported_lottery_types.includes(rule.code))
    throw new Error(`${modelId} does not support ${rule.code}`);
  return adapter.generate(draws, rule, count, seed, params);
}

// Built-in adapters delegate to the existing core implementations,
// so behaviour and seeds are unchanged from pre-registry versions.
const BUILTIN: [string, string, string, ModelCategory, ModelStatus][] = [
  ["M11", "均匀随机正式引擎", "1.0.0", "random", "official"],
  ["M0", "纯随机对照", "1.0.0", "random", "baseline"],
  ["M1", "历史频率加权", "1.0.0", "statistical", "research"],
  ["M2", "近期加权", "1.0.0", "statistical", "research"],
  ["M3", "遗漏回补", "1.0.0", "statistical", "research"],
  ["M4", "结构平衡", "1.0.0", "probability", "research"],
  ["M5", "共现贪心", "1.0.0", "statistical", "research"],
  ["M6", "蒙特卡洛典型度", "1.1.0", "probability", "research"],
  ["M7", "综合评分", "1.0.0", "ensemble", "research"],
];

for (const [id, name, version, type, status] of BUILTIN) {
  registerModel({
    identity: {
      model_id: id, model_name: name, model_version: version,
      model_type: type, status,
      supported_lottery_types: ["ssq", "dlt"],
      implementation_identifier: `packages/core/src/models.ts#${id}`,
    },
    generate: (draws, rule, count, seed, params) =>
      generateCandidates(draws, rule, id, count, seed, params),
  });
}

// M01-TOP (stage C product integration): research identity only.
// Exact Top-K by scheme-B score; score is an internal ranking quantity,
// not a probability. Stage B walk-forward found no predictive advantage.
registerModel({
  identity: {
    model_id: "M01-TOP", model_name: "最高评分优选模型", model_version: "1.0.0",
    model_type: "ensemble", status: "research",
    supported_lottery_types: ["ssq", "dlt"],
    implementation_identifier: "packages/core/src/m01-top.ts#generateM01Top",
  },
  generate: (draws, rule, count, _seed, params) => {
    const merged = { ...M01_TOP_DEFAULT_PARAMS, ...(params ?? {}) };
    const result = generateM01Top(draws, rule, count, merged);
    const prev = draws[draws.length - 1];
    return result.records.map((r) => ({
      main: r.main, special: r.special,
      structure: structureOf(
        { issue: "", date: "", main: r.main, special: r.special }, rule, prev),
      score: Math.round(r.score * 100) / 100,
      scoreDetail: { ...r.scoreDetail },
      modelCode: "M01-TOP", modelVersion: "1.0.0",
    }));
  },
});
