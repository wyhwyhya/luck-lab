#!/usr/bin/env python3
"""LUCK LAB phase-2: validate dual-source history and build the database.

Source A: futurefortune JSON (issue, date, front[], back[])
Source B: one.hape.app year pages (issue -> 7 numbers)
A record is status=valid only when both sources agree (or, for the single
newest SSQ issue not yet in A, when B agrees with the independent cmsbet /
liequ readings recorded during the 2026-12-28 analysis).
Output: db/lucklab.sqlite3, data/exports/*.csv, docs/PHASE2-VALIDATION.json
Schema mirrors the phase-1 design; SQLite is the phase-2 local store and is
kept Postgres-portable (no SQLite-only types in core tables).
"""
import csv, json, sqlite3
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"

RULES = {
    "ssq": dict(name="双色球", main_n=6, main_max=33, special_n=1, special_max=16,
                weekdays={1, 3, 6}),   # Tue/Thu/Sun (Mon=0)
    "dlt": dict(name="超级大乐透", main_n=5, main_max=35, special_n=2, special_max=12,
                weekdays={0, 2, 5}),   # Mon/Wed/Sat
}
# SSQ 2026149 verified 2026-12-28 against one.hape + cmsbet matrix + liequ
EXTRA_VERIFIED = {"ssq": {"2026149": ([2, 6, 17, 19, 24, 27], [12], "2026-12-27")}}

def norm_issue(code, raw):
    raw = str(raw)
    if code == "dlt" and len(raw) == 5:      # 07001 -> 2007001
        return "20" + raw
    return raw

def load_a(code):
    data = json.loads((RAW / f"futurefortune_{code}.json").read_text(encoding="utf-8"))
    out = {}
    for r in data:
        issue = norm_issue(code, r["issue_no"])
        out[issue] = (sorted(int(x) for x in r["front"]),
                      sorted(int(x) for x in r["back"]), r["date"])
    return out

def load_b(code):
    data = json.loads((RAW / f"onehape_{code}.json").read_text(encoding="utf-8"))
    rule = RULES[code]
    return {issue: (sorted(nums[:rule["main_n"]]), sorted(nums[rule["main_n"]:]))
            for issue, nums in data.items()}

def validate(code, issue, main, special, draw_date):
    rule, errs = RULES[code], []
    if len(main) != rule["main_n"] or len(set(main)) != len(main):
        errs.append("main count/dup")
    if any(not 1 <= n <= rule["main_max"] for n in main):
        errs.append("main range")
    if len(special) != rule["special_n"] or len(set(special)) != len(special):
        errs.append("special count/dup")
    if any(not 1 <= n <= rule["special_max"] for n in special):
        errs.append("special range")
    if draw_date:
        try:
            d = date.fromisoformat(draw_date)
            if int(issue[:4]) != d.year:
                errs.append("issue year != date year")
        except ValueError:
            errs.append("bad date")
    return errs

SCHEMA = """
CREATE TABLE lotteries(id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT);
CREATE TABLE rule_versions(id INTEGER PRIMARY KEY, lottery_id INTEGER, kind TEXT,
  version TEXT, effective_from_issue TEXT, effective_to_issue TEXT, config_json TEXT);
CREATE TABLE data_sources(id INTEGER PRIMARY KEY, name TEXT, type TEXT, detail TEXT,
  last_checked_at TEXT, health TEXT);
CREATE TABLE draws(id INTEGER PRIMARY KEY, lottery_id INTEGER, issue TEXT, year INTEGER,
  seq_in_year INTEGER, draw_date TEXT, main_numbers TEXT, special_numbers TEXT,
  status TEXT, source_note TEXT, fetched_at TEXT,
  UNIQUE(lottery_id, issue));
CREATE TABLE data_issues(id INTEGER PRIMARY KEY, lottery_code TEXT, issue TEXT,
  issue_type TEXT, detail_json TEXT, resolution TEXT);
CREATE TABLE update_jobs(id INTEGER PRIMARY KEY, started_at TEXT, finished_at TEXT,
  result TEXT, detail TEXT);
CREATE TABLE settings(key TEXT PRIMARY KEY, value_json TEXT);
"""

def main():
    report = {}
    db_path = ROOT / "db" / "lucklab.sqlite3"
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()
    con = sqlite3.connect(db_path)
    con.executescript(SCHEMA)
    con.executemany("INSERT INTO lotteries VALUES(?,?,?)",
                    [(1, "ssq", "双色球"), (2, "dlt", "超级大乐透")])
    con.executemany("INSERT INTO rule_versions VALUES(?,?,?,?,?,?,?)", [
        (1, 1, "pool", "ssq-pool-v1", "2003001", None,
         json.dumps({"main": [6, 33], "special": [1, 16]})),
        (2, 2, "pool", "dlt-pool-v1", "2007001", None,
         json.dumps({"main": [5, 35], "special": [2, 12]})),
    ])
    con.executemany("INSERT INTO data_sources VALUES(?,?,?,?,?,?)", [
        (1, "cwl.gov.cn 中国福彩网", "official",
         "双色球主源(设计);2026-12-28 实测本机与浏览器均 403,暂不可达", "2026-12-28", "blocked"),
        (2, "lottery.gov.cn 中国体彩网", "official",
         "大乐透主源(设计);2026-12-28 浏览器可达,最新期与双源一致;接口直连 567", "2026-12-28", "partial"),
        (3, "ahbencat/futurefortune (GitHub)", "third_party",
         "Source A: datas/ssq_all_data.json, dlt_all_data.json,每日自动更新", "2026-12-28", "ok"),
        (4, "one.hape.app", "third_party",
         "Source B: 按年历史页,robots 允许抓取", "2026-12-28", "ok"),
    ])

    for lid, code in ((1, "ssq"), (2, "dlt")):
        a, b = load_a(code), load_b(code)
        issues = sorted(set(a) | set(b))
        stats = Counter()
        mismatches, invalid, weekday_off = [], [], []
        rows = []
        for issue in issues:
            in_a, in_b = issue in a, issue in b
            if in_a and in_b:
                main, special, ddate = a[issue]
                agree = (main, special) == b[issue]
                status = "valid" if agree else "pending_review"
                note = "A+B agree" if agree else "A/B mismatch"
                if not agree:
                    mismatches.append({"issue": issue, "A": a[issue][:2], "B": b[issue]})
                    stats["mismatch"] += 1
                else:
                    stats["both_agree"] += 1
            elif in_b and issue in EXTRA_VERIFIED.get(code, {}):
                main, special, ddate = EXTRA_VERIFIED[code][issue]
                agree = (main, special) == b[issue]
                status = "valid" if agree else "pending_review"
                note = "B + cmsbet/liequ verified 2026-12-28"
                stats["extra_verified"] += 1
            elif in_a:
                main, special, ddate = a[issue]
                status, note = "pending_review", "only in A"
                stats["only_a"] += 1
            else:
                main, special = b[issue]
                ddate, status, note = None, "pending_review", "only in B, no date"
                stats["only_b"] += 1
            errs = validate(code, issue, main, special, ddate)
            if errs:
                invalid.append({"issue": issue, "errors": errs})
                status = "pending_review"
            if ddate and date.fromisoformat(ddate).weekday() not in RULES[code]["weekdays"]:
                weekday_off.append(issue)   # holiday schedule shifts are expected
            rows.append((lid, issue, int(issue[:4]), int(issue[4:]), ddate,
                         " ".join(f"{n:02d}" for n in main),
                         " ".join(f"{n:02d}" for n in special),
                         status, note, "2026-12-28"))
        con.executemany(
            "INSERT INTO draws(lottery_id,issue,year,seq_in_year,draw_date,"
            "main_numbers,special_numbers,status,source_note,fetched_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?)", rows)
        for m in mismatches:
            con.execute("INSERT INTO data_issues(lottery_code,issue,issue_type,detail_json)"
                        " VALUES(?,?,?,?)", (code, m["issue"], "source_mismatch",
                                             json.dumps(m, ensure_ascii=False)))
        # continuity: seq_in_year must be 1..N per year with no gaps
        by_year = defaultdict(list)
        for issue in issues:
            by_year[int(issue[:4])].append(int(issue[4:]))
        gaps = {y: sorted(set(range(1, max(s) + 1)) - set(s))
                for y, s in by_year.items()}
        gaps = {y: g for y, g in gaps.items() if g}
        valid = sum(1 for r in rows if r[7] == "valid")
        report[code] = {
            "source_a_count": len(a), "source_b_count": len(b),
            "union_count": len(issues), "valid_count": valid,
            "pending_count": len(rows) - valid,
            "first_issue": issues[0], "last_issue": issues[-1],
            "stats": dict(stats), "mismatches": mismatches[:20],
            "invalid": invalid[:20], "year_gaps": gaps,
            "weekday_off_count": len(weekday_off),
            "weekday_off_sample": weekday_off[:10],
            "per_year_counts": {y: len(s) for y, s in sorted(by_year.items())},
        }
        # CSV export (valid only)
        exp = ROOT / "data" / "exports" / f"{code}_draws.csv"
        exp.parent.mkdir(parents=True, exist_ok=True)
        with exp.open("w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["issue", "draw_date", "main_numbers", "special_numbers", "status"])
            for r in rows:
                w.writerow([r[1], r[4] or "", r[5], r[6], r[7]])
        print(code, json.dumps({k: report[code][k] for k in
              ("source_a_count", "source_b_count", "union_count", "valid_count",
               "pending_count", "first_issue", "last_issue", "stats",
               "year_gaps", "weekday_off_count")}, ensure_ascii=False))
        print(code, "mismatches", len(mismatches), "invalid", len(invalid))
    con.commit()
    con.close()
    out = ROOT / "docs" / "PHASE2-VALIDATION.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("db", db_path, "report", out)

if __name__ == "__main__":
    main()
