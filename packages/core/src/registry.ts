// Append-only prediction registry types and pure helpers.
// Registrations are immutable. Settlements are separate append-only events
// that reference a registration hash; settling never edits the registration.

import type { Draw, LotteryCode, LotteryRule } from "./types.ts";
import { evaluate, uniformLogProbability, type Evaluation } from "./models.ts";

export interface PredictionCandidate {
  main: number[];
  special: number[];
  logProbability: number;
}

export interface PredictionRegistration {
  eventType: "registration";
  id: string;
  lottery: LotteryCode;
  targetIssue: string;
  dataCutoffIssue: string;
  dataHash: string;
  modelCode: "M11";
  modelVersion: string;
  configHash: string;
  codeHash: string;
  seed: number;
  seedCommitment: string;
  candidateCount: number;
  candidates: PredictionCandidate[];
  registeredAt: string;
  previousHash: string;
  eventHash: string;
}

export interface PredictionSettlement {
  eventType: "settlement";
  id: string;
  registrationId: string;
  registrationHash: string;
  lottery: LotteryCode;
  targetIssue: string;
  drawDate: string;
  actualMain: number[];
  actualSpecial: number[];
  results: Evaluation[];
  settledAt: string;
  previousHash: string;
  eventHash: string;
}

export type PredictionEvent = PredictionRegistration | PredictionSettlement;

export interface PredictionRegistry {
  version: 1;
  events: PredictionEvent[];
}

export const EMPTY_PREDICTION_REGISTRY: PredictionRegistry = {
  version: 1,
  events: [],
};

export function registryRegistrations(registry: PredictionRegistry): PredictionRegistration[] {
  return registry.events.filter(
    (event): event is PredictionRegistration => event.eventType === "registration",
  );
}

export function registrySettlements(registry: PredictionRegistry): PredictionSettlement[] {
  return registry.events.filter(
    (event): event is PredictionSettlement => event.eventType === "settlement",
  );
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

function assertLegalZone(values: number[], count: number, max: number, label: string): void {
  if (values.length !== count) throw new Error(`${label} must contain ${count} numbers`);
  if (new Set(values).size !== count) throw new Error(`${label} contains duplicates`);
  if (!values.every((n) => Number.isInteger(n) && n >= 1 && n <= max)) {
    throw new Error(`${label} contains an out-of-range number`);
  }
  const sorted = [...values].sort((a, b) => a - b);
  if (values.some((n, i) => n !== sorted[i])) throw new Error(`${label} must be sorted`);
}

export function validatePredictionCandidates(
  rule: LotteryRule,
  candidates: PredictionCandidate[],
): void {
  const expectedLogProbability = uniformLogProbability(rule);
  const seen = new Set<string>();
  for (const candidate of candidates) {
    assertLegalZone(candidate.main, rule.mainCount, rule.mainMax, "main");
    assertLegalZone(candidate.special, rule.specialCount, rule.specialMax, "special");
    if (Math.abs(candidate.logProbability - expectedLogProbability) > 1e-12) {
      throw new Error("candidate logProbability is not the M11 uniform value");
    }
    const key = candidate.main.join("-") + "+" + candidate.special.join("-");
    if (seen.has(key)) throw new Error("duplicate prediction candidate");
    seen.add(key);
  }
}

export function settlementResults(
  registration: PredictionRegistration,
  draw: Draw,
  rule: LotteryRule,
): Evaluation[] {
  if (registration.lottery !== rule.code) throw new Error("lottery mismatch");
  if (registration.targetIssue !== draw.issue) throw new Error("target issue mismatch");
  validatePredictionCandidates(rule, registration.candidates);
  return registration.candidates.map((candidate) => evaluate(candidate, draw, rule));
}

export function registryHeadHash(registry: PredictionRegistry): string {
  return registry.events.length
    ? registry.events[registry.events.length - 1].eventHash
    : "GENESIS";
}
