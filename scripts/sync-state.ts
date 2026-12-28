// DB -> data/state.json (canonical repo state for candidates/backtest/sources)
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
const root = new URL("../", import.meta.url).pathname;
const db = new DatabaseSync(root + "db/lucklab.sqlite3", { readOnly: true });
const state = {
  candidates: db.prepare(
    `SELECT s.lottery_id, s.target_issue, s.strategy, s.model_code, s.seed,
            c.main_numbers, c.special_numbers, c.score, c.structure_json
     FROM candidate_sets s JOIN candidates c ON c.set_id=s.id ORDER BY s.id, c.id`).all(),
  candidateResults: [],
  backtest: db.prepare(
    `SELECT r.lottery_id, b.* FROM backtest_summaries b JOIN backtest_runs r ON r.id=b.run_id
     WHERE r.id IN (SELECT MAX(id) FROM backtest_runs GROUP BY lottery_id)`).all(),
  sources: db.prepare("SELECT name, type, detail, last_checked_at, health FROM data_sources").all(),
};
writeFileSync(root + "data/state.json", JSON.stringify(state, null, 1));
console.log("state synced", state.candidates.length, "candidates");
