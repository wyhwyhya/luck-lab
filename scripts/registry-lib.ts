// Node-side append-only prediction registry operations.
// The registry file is an event log: registrations and settlements are only
// appended. Existing events are never edited by this module.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  OFFICIAL_MODEL,
  RULES,
  canonicalJson,
  generateM11Candidates,
  registryHeadHash,
  registryRegistrations,
  registrySettlements,
  settlementResults,
  uniformLogProbability,
  validatePredictionCandidates,
  type Draw,
  type LotteryCode,
  type PredictionEvent,
  type PredictionRegistration,
  type PredictionRegistry,
  type PredictionSettlement,
} from "../packages/core/src/index.ts";

export const REGISTRY_RELATIVE_PATH = "data/prediction-registry.json";
export const M11_CANDIDATE_COUNT = 5;

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function loadDrawCsv(root: string, code: LotteryCode): Draw[] {
  const text = readFileSync(root + `data/exports/${code}_draws.csv`, "utf-8");
  return text.trim().split("\n").slice(1).map((line) => {
    const [issue, date, main, special] = line.split(",");
    return {
      issue,
      date,
      main: main.split(" ").map(Number),
      special: special.split(" ").map(Number),
    };
  });
}

export function loadRegistry(root: string): PredictionRegistry {
  const path = root + REGISTRY_RELATIVE_PATH;
  if (!existsSync(path)) return { version: 1, events: [] };
  const parsed = JSON.parse(readFileSync(path, "utf-8")) as PredictionRegistry;
  if (parsed.version !== 1 || !Array.isArray(parsed.events)) {
    throw new Error("unsupported prediction registry format");
  }
  return parsed;
}

export function saveRegistry(root: string, registry: PredictionRegistry): void {
  writeFileSync(root + REGISTRY_RELATIVE_PATH, JSON.stringify(registry, null, 1) + "\n");
}

export function m11ConfigHash(): string {
  return sha256Text(canonicalJson({
    modelCode: OFFICIAL_MODEL.code,
    modelVersion: OFFICIAL_MODEL.version,
    candidateCount: M11_CANDIDATE_COUNT,
    uniqueCandidates: true,
    diversityFilter: false,
    score: null,
    distribution: "uniform over legal combinations",
  }));
}

export function m11CodeHash(root: string): string {
  const files = [
    "packages/core/src/models.ts",
    "packages/core/src/registry.ts",
    "scripts/registry-lib.ts",
  ];
  return sha256Text(files.map((file) => `${file}\n${readFileSync(root + file, "utf-8")}`).join("\n"));
}

function finalizeEvent<T extends Record<string, unknown>>(
  payload: T,
  prefix: "reg" | "set",
): T & { id: string; eventHash: string } {
  const eventHash = sha256Text(canonicalJson(payload));
  return { ...payload, id: `${prefix}-${eventHash.slice(0, 16)}`, eventHash };
}

export function deriveM11Seed(input: {
  previousHash: string;
  lottery: LotteryCode;
  targetIssue: string;
  dataHash: string;
  configHash: string;
}): number {
  const digest = sha256Text([
    input.previousHash,
    input.lottery,
    input.targetIssue,
    input.dataHash,
    input.configHash,
  ].join("|"));
  return Number.parseInt(digest.slice(0, 8), 16) >>> 0;
}

export function registerNextM11(
  root: string,
  registry: PredictionRegistry,
  code: LotteryCode,
  registeredAt = new Date().toISOString(),
): PredictionRegistration | null {
  const draws = loadDrawCsv(root, code);
  const last = draws[draws.length - 1];
  const targetIssue = String(Number(last.issue) + 1);
  const existing = registryRegistrations(registry).find(
    (event) => event.lottery === code && event.targetIssue === targetIssue && event.modelCode === "M11",
  );
  if (existing) return null;

  const rule = RULES[code];
  const dataHash = sha256File(root + `data/exports/${code}_draws.csv`);
  const configHash = m11ConfigHash();
  const previousHash = registryHeadHash(registry);
  const seed = deriveM11Seed({
    previousHash,
    lottery: code,
    targetIssue,
    dataHash,
    configHash,
  });
  const candidates = generateM11Candidates(rule, M11_CANDIDATE_COUNT, seed).map((candidate) => ({
    main: candidate.main,
    special: candidate.special,
    logProbability: uniformLogProbability(rule),
  }));
  validatePredictionCandidates(rule, candidates);

  const payload = {
    eventType: "registration" as const,
    lottery: code,
    targetIssue,
    dataCutoffIssue: last.issue,
    dataHash,
    modelCode: "M11" as const,
    modelVersion: OFFICIAL_MODEL.version,
    configHash,
    codeHash: m11CodeHash(root),
    seed,
    seedCommitment: sha256Text(`M11-seed:${seed}`),
    candidateCount: M11_CANDIDATE_COUNT,
    candidates,
    registeredAt,
    previousHash,
  };
  const event = finalizeEvent(payload, "reg") as PredictionRegistration;
  registry.events.push(event);
  return event;
}

export function settleAvailableM11(
  root: string,
  registry: PredictionRegistry,
  settledAt = new Date().toISOString(),
): PredictionSettlement[] {
  const settledRegistrationIds = new Set(
    registrySettlements(registry).map((event) => event.registrationId),
  );
  const created: PredictionSettlement[] = [];
  for (const registration of registryRegistrations(registry)) {
    if (settledRegistrationIds.has(registration.id)) continue;
    const draws = loadDrawCsv(root, registration.lottery);
    const draw = draws.find((item) => item.issue === registration.targetIssue);
    if (!draw) continue;
    const rule = RULES[registration.lottery];
    const payload = {
      eventType: "settlement" as const,
      registrationId: registration.id,
      registrationHash: registration.eventHash,
      lottery: registration.lottery,
      targetIssue: registration.targetIssue,
      drawDate: draw.date,
      actualMain: draw.main,
      actualSpecial: draw.special,
      results: settlementResults(registration, draw, rule),
      settledAt,
      previousHash: registryHeadHash(registry),
    };
    const event = finalizeEvent(payload, "set") as PredictionSettlement;
    registry.events.push(event);
    created.push(event);
  }
  return created;
}

function eventPayload(event: PredictionEvent): Record<string, unknown> {
  const { id: _id, eventHash: _eventHash, ...payload } = event as unknown as Record<string, unknown>;
  return payload;
}

export function verifyRegistry(registry: PredictionRegistry): void {
  let previousHash = "GENESIS";
  const registrationKeys = new Set<string>();
  const registrationsById = new Map<string, PredictionRegistration>();
  const settledIds = new Set<string>();

  for (const event of registry.events) {
    if (event.previousHash !== previousHash) {
      throw new Error(`registry hash chain broken at ${event.id}`);
    }
    const expectedHash = sha256Text(canonicalJson(eventPayload(event)));
    if (event.eventHash !== expectedHash) throw new Error(`event hash mismatch at ${event.id}`);
    const expectedId = `${event.eventType === "registration" ? "reg" : "set"}-${expectedHash.slice(0, 16)}`;
    if (event.id !== expectedId) throw new Error(`event id mismatch at ${event.id}`);
    previousHash = event.eventHash;

    if (event.eventType === "registration") {
      const key = `${event.lottery}|${event.targetIssue}|${event.modelCode}`;
      if (registrationKeys.has(key)) throw new Error(`duplicate registration ${key}`);
      registrationKeys.add(key);
      registrationsById.set(event.id, event);
      const rule = RULES[event.lottery];
      validatePredictionCandidates(rule, event.candidates);
      if (event.candidateCount !== event.candidates.length) {
        throw new Error(`candidate count mismatch at ${event.id}`);
      }
      if (event.seedCommitment !== sha256Text(`M11-seed:${event.seed}`)) {
        throw new Error(`seed commitment mismatch at ${event.id}`);
      }
      const reproduced = generateM11Candidates(rule, event.candidateCount, event.seed)
        .map((candidate) => ({
          main: candidate.main,
          special: candidate.special,
          logProbability: uniformLogProbability(rule),
        }));
      if (canonicalJson(reproduced) !== canonicalJson(event.candidates)) {
        throw new Error(`candidate reproduction mismatch at ${event.id}`);
      }
    } else {
      if (settledIds.has(event.registrationId)) {
        throw new Error(`duplicate settlement for ${event.registrationId}`);
      }
      settledIds.add(event.registrationId);
      const registration = registrationsById.get(event.registrationId);
      if (!registration) throw new Error(`settlement references unknown registration ${event.registrationId}`);
      if (event.registrationHash !== registration.eventHash) {
        throw new Error(`settlement registration hash mismatch at ${event.id}`);
      }
      const draw: Draw = {
        issue: event.targetIssue,
        date: event.drawDate,
        main: event.actualMain,
        special: event.actualSpecial,
      };
      const expectedResults = settlementResults(registration, draw, RULES[event.lottery]);
      if (canonicalJson(expectedResults) !== canonicalJson(event.results)) {
        throw new Error(`settlement result mismatch at ${event.id}`);
      }
    }
  }
}

export function updatePredictionRegistry(root: string): {
  registered: PredictionRegistration[];
  settled: PredictionSettlement[];
  registry: PredictionRegistry;
} {
  const registry = loadRegistry(root);
  verifyRegistry(registry);
  const settled = settleAvailableM11(root, registry);
  const registered: PredictionRegistration[] = [];
  for (const code of ["ssq", "dlt"] as LotteryCode[]) {
    const event = registerNextM11(root, registry, code);
    if (event) registered.push(event);
  }
  verifyRegistry(registry);
  saveRegistry(root, registry);
  return { registered, settled, registry };
}
