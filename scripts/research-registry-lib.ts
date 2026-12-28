// M01-TOP Phase D: research-identity prospective registry.
// Stored in data/prediction-registry.json under `researchEvents`, alongside
// (never mixed into) the M11 official `events` log, so the existing
// auto-commit workflow persists both. Append-only: settlements reference the
// registration hash and never edit the original registration.
// M01-TOP is a research model with no proven predictive advantage; M11
// remains the sole official engine.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  RULES, canonicalJson, evaluate, generateM01Top,
  M01_TOP_DEFAULT_PARAMS, M01_TOP_MODEL,
  type Draw, type LotteryCode,
} from "../packages/core/src/index.ts";
import { loadDrawCsv, sha256File, sha256Text } from "./registry-lib.ts";

export interface ResearchCandidate {
  rank: number;
  main: number[];
  special: number[];
  score: number;
}

export interface ResearchRegistration {
  eventType: "research-registration";
  id: string;
  lottery: LotteryCode;
  targetIssue: string;
  dataCutoffIssue: string;
  dataHash: string;
  snapshotHash: string;
  modelCode: "M01-TOP";
  modelVersion: string;
  status: "research";
  evidenceStatus: string;
  params: typeof M01_TOP_DEFAULT_PARAMS;
  paramsHash: string;
  coverage: "GLOBAL_OPTIMUM";
  candidateCount: number;
  candidates: ResearchCandidate[];
  registeredAt: string;
  previousHash: string;
  eventHash: string;
}

export interface ResearchSettlement {
  eventType: "research-settlement";
  id: string;
  registrationId: string;
  registrationHash: string;
  lottery: LotteryCode;
  targetIssue: string;
  drawDate: string;
  actualMain: number[];
  actualSpecial: number[];
  results: { mainHits: number; specialHits: number; prizeTier: string | null }[];
  settledAt: string;
  previousHash: string;
  eventHash: string;
}

export type ResearchEvent = ResearchRegistration | ResearchSettlement;

const FILE = "data/prediction-registry.json";
export const RESEARCH_CANDIDATE_COUNT = 5;

function loadFile(root: string): Record<string, any> {
  const path = root + FILE;
  if (!existsSync(path)) return { version: 1, events: [], researchEvents: [] };
  const parsed = JSON.parse(readFileSync(path, "utf-8"));
  if (parsed.version !== 1 || !Array.isArray(parsed.events))
    throw new Error("unsupported prediction registry format");
  parsed.researchEvents ??= [];
  if (!Array.isArray(parsed.researchEvents))
    throw new Error("unsupported research registry format");
  return parsed;
}

function saveFile(root: string, data: Record<string, any>): void {
  writeFileSync(root + FILE, JSON.stringify(data, null, 1) + "\n");
}

export function loadResearchEvents(root: string): ResearchEvent[] {
  return loadFile(root).researchEvents as ResearchEvent[];
}

function headHash(events: ResearchEvent[]): string {
  return events.length ? events[events.length - 1].eventHash : "GENESIS";
}

function finalize<T extends Record<string, unknown>>(
  payload: T, prefix: "rreg" | "rset",
): T & { id: string; eventHash: string } {
  const eventHash = sha256Text(canonicalJson(payload));
  return { ...payload, id: `${prefix}-${eventHash.slice(0, 16)}`, eventHash };
}

export function registerNextM01Top(
  root: string, events: ResearchEvent[], code: LotteryCode,
  registeredAt = new Date().toISOString(),
): ResearchRegistration | null {
  const draws = loadDrawCsv(root, code);
  const last = draws[draws.length - 1];
  const targetIssue = String(Number(last.issue) + 1);
  const existing = events.find((e) => e.eventType === "research-registration"
    && e.lottery === code && e.targetIssue === targetIssue);
  if (existing) return null;

  const result = generateM01Top(draws, RULES[code], RESEARCH_CANDIDATE_COUNT,
    M01_TOP_DEFAULT_PARAMS);
  const payload = {
    eventType: "research-registration" as const,
    lottery: code,
    targetIssue,
    dataCutoffIssue: last.issue,
    dataHash: sha256File(root + `data/exports/${code}_draws.csv`),
    snapshotHash: result.snapshotHash,
    modelCode: "M01-TOP" as const,
    modelVersion: M01_TOP_MODEL.version,
    status: "research" as const,
    evidenceStatus: M01_TOP_MODEL.evidenceStatus,
    params: { ...M01_TOP_DEFAULT_PARAMS },
    paramsHash: result.paramsHash,
    coverage: result.coverage,
    candidateCount: RESEARCH_CANDIDATE_COUNT,
    candidates: result.records.map((r) => ({
      rank: r.rank, main: r.main, special: r.special, score: r.score,
    })),
    registeredAt,
    previousHash: headHash(events),
  };
  const event = finalize(payload, "rreg") as ResearchRegistration;
  events.push(event);
  return event;
}

export function settleAvailableM01Top(
  root: string, events: ResearchEvent[],
  settledAt = new Date().toISOString(),
): ResearchSettlement[] {
  const settledIds = new Set(events
    .filter((e) => e.eventType === "research-settlement")
    .map((e) => (e as ResearchSettlement).registrationId));
  const created: ResearchSettlement[] = [];
  for (const reg of events.filter(
    (e): e is ResearchRegistration => e.eventType === "research-registration")) {
    if (settledIds.has(reg.id)) continue;
    const draw = loadDrawCsv(root, reg.lottery)
      .find((d) => d.issue === reg.targetIssue);
    if (!draw) continue;
    const payload = {
      eventType: "research-settlement" as const,
      registrationId: reg.id,
      registrationHash: reg.eventHash,
      lottery: reg.lottery,
      targetIssue: reg.targetIssue,
      drawDate: draw.date,
      actualMain: draw.main,
      actualSpecial: draw.special,
      results: reg.candidates.map((c) => evaluate(c, draw, RULES[reg.lottery])),
      settledAt,
      previousHash: headHash(events),
    };
    const event = finalize(payload, "rset") as ResearchSettlement;
    events.push(event);
    created.push(event);
  }
  return created;
}

export function verifyResearchEvents(root: string, events: ResearchEvent[]): void {
  let previousHash = "GENESIS";
  const registrations = new Map<string, ResearchRegistration>();
  const keys = new Set<string>();
  const settled = new Set<string>();
  for (const event of events) {
    if (event.previousHash !== previousHash)
      throw new Error(`research registry hash chain broken at ${event.id}`);
    const { id: _id, eventHash: _hash, ...payload } = event as any;
    const expected = sha256Text(canonicalJson(payload));
    if (event.eventHash !== expected)
      throw new Error(`research event hash mismatch at ${event.id}`);
    const prefix = event.eventType === "research-registration" ? "rreg" : "rset";
    if (event.id !== `${prefix}-${expected.slice(0, 16)}`)
      throw new Error(`research event id mismatch at ${event.id}`);
    previousHash = event.eventHash;

    if (event.eventType === "research-registration") {
      const key = `${event.lottery}|${event.targetIssue}|${event.modelCode}`;
      if (keys.has(key)) throw new Error(`duplicate research registration ${key}`);
      keys.add(key);
      registrations.set(event.id, event);
      if (event.status !== "research" || event.coverage !== "GLOBAL_OPTIMUM")
        throw new Error(`research registration identity mismatch at ${event.id}`);
      // Reproduce Top-K from the snapshot ending at the cutoff issue.
      const draws = loadDrawCsv(root, event.lottery);
      const cutoffIdx = draws.findIndex((d) => d.issue === event.dataCutoffIssue);
      if (cutoffIdx < 0) throw new Error(`cutoff issue not found at ${event.id}`);
      const reproduced = generateM01Top(draws.slice(0, cutoffIdx + 1),
        RULES[event.lottery], event.candidateCount, event.params);
      if (reproduced.snapshotHash !== event.snapshotHash)
        throw new Error(`snapshot hash mismatch at ${event.id}`);
      if (reproduced.paramsHash !== event.paramsHash)
        throw new Error(`params hash mismatch at ${event.id}`);
      const expectedCandidates = reproduced.records.map((r) => ({
        rank: r.rank, main: r.main, special: r.special, score: r.score,
      }));
      if (canonicalJson(expectedCandidates) !== canonicalJson(event.candidates))
        throw new Error(`research candidate reproduction mismatch at ${event.id}`);
    } else {
      if (settled.has(event.registrationId))
        throw new Error(`duplicate research settlement for ${event.registrationId}`);
      settled.add(event.registrationId);
      const reg = registrations.get(event.registrationId);
      if (!reg) throw new Error(`research settlement references unknown ${event.registrationId}`);
      if (event.registrationHash !== reg.eventHash)
        throw new Error(`research settlement hash mismatch at ${event.id}`);
      const draw: Draw = {
        issue: event.targetIssue, date: event.drawDate,
        main: event.actualMain, special: event.actualSpecial,
      };
      const expectedResults = reg.candidates.map(
        (c) => evaluate(c, draw, RULES[event.lottery]));
      if (canonicalJson(expectedResults) !== canonicalJson(event.results))
        throw new Error(`research settlement result mismatch at ${event.id}`);
    }
  }
}

export function updateResearchRegistry(root: string): {
  registered: ResearchRegistration[];
  settled: ResearchSettlement[];
  events: ResearchEvent[];
} {
  const data = loadFile(root);
  const events = data.researchEvents as ResearchEvent[];
  verifyResearchEvents(root, events);
  const settled = settleAvailableM01Top(root, events);
  const registered: ResearchRegistration[] = [];
  for (const code of ["ssq", "dlt"] as LotteryCode[]) {
    const event = registerNextM01Top(root, events, code);
    if (event) registered.push(event);
  }
  verifyResearchEvents(root, events);
  data.researchEvents = events;
  saveFile(root, data);
  return { registered, settled, events };
}
