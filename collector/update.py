#!/usr/bin/env python3
"""LUCK LAB phase-7 auto update.

Fetches the two independent sources, and appends a new draw to the canonical
CSV only when BOTH sources agree on issue, numbers and validity. Any
disagreement or invalid record: write data/update-log.json, exit 2, change
nothing (the deploy workflow then fails and the old site stays live).
No new draw: exit 0 with result=no_change.
"""
import csv, json, re, sys, time, urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "LuckLab/0.3 (personal lottery data research)"
RULES = {
    "ssq": dict(main_n=6, main_max=33, special_n=1, special_max=16,
                hape="union-lotto"),
    "dlt": dict(main_n=5, main_max=35, special_n=2, special_max=12,
                hape="super-lotto"),
}

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")

def norm_issue(code, raw):
    raw = str(raw)
    return "20" + raw if code == "dlt" and len(raw) == 5 else raw

def source_a(code):
    for branch in ("master", "main"):
        try:
            text = fetch(f"https://raw.githubusercontent.com/ahbencat/futurefortune/{branch}/datas/{code}_all_data.json")
            return {norm_issue(code, r["issue_no"]):
                    (sorted(int(x) for x in r["front"]),
                     sorted(int(x) for x in r["back"]), r["date"])
                    for r in json.loads(text)}
        except Exception as e:
            print(f"source A {code} branch={branch} failed: {e}")
    raise RuntimeError(f"source A unavailable for {code}")

def source_b(code, years):
    rule, out = RULES[code], {}
    for y in years:
        html = fetch(f"https://one.hape.app/{rule['hape']}/history?year={y}")
        time.sleep(1.5)
        for issue, nums in re.findall(r'\[(\d{7}),([\d,]+)\]', html):
            parts = [int(x) for x in nums.split(",")]
            if len(parts) == rule["main_n"] + rule["special_n"]:
                out[issue] = (sorted(parts[:rule["main_n"]]),
                              sorted(parts[rule["main_n"]:]))
    if not out:
        raise RuntimeError(f"source B empty for {code}")
    return out

def valid(code, issue, main, special, draw_date):
    rule = RULES[code]
    if len(main) != rule["main_n"] or len(set(main)) != len(main): return False
    if any(not 1 <= n <= rule["main_max"] for n in main): return False
    if len(special) != rule["special_n"] or len(set(special)) != len(special): return False
    if any(not 1 <= n <= rule["special_max"] for n in special): return False
    try:
        return int(issue[:4]) == date.fromisoformat(draw_date).year
    except Exception:
        return False

def read_csv(code):
    path = ROOT / "data" / "exports" / f"{code}_draws.csv"
    with path.open(encoding="utf-8") as f:
        return path, list(csv.DictReader(f))

def main():
    log = {"checked_at": datetime.now(timezone.utc).isoformat(), "results": {}}
    problems = []
    this_year = datetime.now(timezone.utc).year
    for code in ("ssq", "dlt"):
        path, rows = read_csv(code)
        known = {r["issue"] for r in rows}
        last_issue = max(known)
        a = source_a(code)
        b = source_b(code, [this_year - 1, this_year])
        added = []
        for issue in sorted(set(a) - known):
            main, special, draw_date = a[issue]
            if issue not in b:
                problems.append(f"{code} {issue}: in source A only, waiting for B")
                continue
            if b[issue] != (main, special):
                problems.append(f"{code} {issue}: A/B disagree A={main}+{special} B={b[issue]}")
                continue
            if not valid(code, issue, main, special, draw_date):
                problems.append(f"{code} {issue}: invalid record {main}+{special} {draw_date}")
                continue
            added.append((issue, draw_date, main, special))
        # also verify the latest known issue still agrees in both sources
        if last_issue in a and last_issue in b:
            main, special, _ = a[last_issue]
            if b[last_issue] != (main, special):
                problems.append(f"{code} {last_issue}: latest known issue now disagrees")
        if added and not problems:
            with path.open("a", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                for issue, draw_date, main, special in added:
                    w.writerow([issue, draw_date,
                                " ".join(f"{n:02d}" for n in main),
                                " ".join(f"{n:02d}" for n in special), "valid"])
        log["results"][code] = {"last_known": last_issue,
                                "added": [x[0] for x in added] if not problems else []}
        print(code, log["results"][code])
    log["problems"] = problems
    (ROOT / "data" / "update-log.json").write_text(
        json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
    if problems:
        print("PROBLEMS:", *problems, sep="\n")
        sys.exit(2)
    print("update ok")

if __name__ == "__main__":
    main()
