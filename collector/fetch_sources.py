#!/usr/bin/env python3
"""LUCK LAB phase-2 collector.

Fetches full draw history from two independent public sources and saves raw
snapshots. Official endpoints (cwl.gov.cn / sporttery.cn) are WAF-blocked
from this network (verified 2026-12-28: HTTP 403 / 567), so phase 2 uses:
  Source A: ahbencat/futurefortune GitHub dataset (daily auto-update, JSON)
  Source B: one.hape.app year pages (HTML tables)
Records are only marked valid after A/B cross-check in build_db.py.
Low frequency: one request per 1.5s, identifying User-Agent.
"""
import json, re, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
UA = "LuckLab/0.2 (personal lottery data research; contact: repo owner)"
DELAY = 1.5

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, r.read().decode("utf-8", "replace")

def save(name, text):
    RAW.mkdir(parents=True, exist_ok=True)
    p = RAW / name
    p.write_text(text, encoding="utf-8")
    return p

def check_robots(base):
    try:
        _, t = fetch(base + "/robots.txt")
        print(f"robots {base}:\n{t[:500]}")
        return t
    except Exception as e:
        print(f"robots {base}: unavailable ({e})")
        return ""

def fetch_futurefortune():
    for branch in ("main", "master"):
        url = f"https://raw.githubusercontent.com/ahbencat/futurefortune/{branch}/datas/ssq_all_data.json"
        try:
            status, text = fetch(url)
            print(f"futurefortune branch={branch} ssq status={status} bytes={len(text)}")
            save("futurefortune_ssq.json", text)
            time.sleep(DELAY)
            url2 = f"https://raw.githubusercontent.com/ahbencat/futurefortune/{branch}/datas/dlt_all_data.json"
            status, text = fetch(url2)
            print(f"futurefortune branch={branch} dlt status={status} bytes={len(text)}")
            save("futurefortune_dlt.json", text)
            return branch
        except urllib.error.HTTPError as e:
            print(f"futurefortune branch={branch} HTTP {e.code}")
    return None

ROW_RE = re.compile(r"\|\s*(\d{7})\s*\|\s*([\d ]+?)\s*\|")

def fetch_onehape():
    check_robots("https://one.hape.app")
    out = {}
    for code, slug, years in (("ssq", "union-lotto", range(2003, 2027)),
                              ("dlt", "super-lotto", range(2007, 2027))):
        rows = {}
        for y in years:
            url = f"https://one.hape.app/{slug}/history?year={y}"
            # browser-rendered markdown is not available here; fetch HTML and
            # extract issue/number patterns from table cells instead.
            try:
                status, html = fetch(url)
            except Exception as e:
                print(f"onehape {code} {y} FAILED {e}")
                continue
            save(f"onehape_{code}_{y}.html", html)
            # page embeds draws:[[issue,n1..n7],...] in its payload
            for issue, nums in re.findall(r"\[(\d{7}),([\d,]+)\]", html):
                vals = [int(x) for x in nums.split(",")]
                if len(vals) == 7:
                    rows[issue] = vals
            print(f"onehape {code} {y} status={status} rows_so_far={len(rows)}")
            time.sleep(DELAY)
        out[code] = rows
        save(f"onehape_{code}.json", json.dumps(rows, ensure_ascii=False, indent=0))
    return out

if __name__ == "__main__":
    print("fetched_at", datetime.now(timezone.utc).isoformat())
    branch = fetch_futurefortune()
    print("futurefortune branch:", branch)
    if "--skip-onehape" not in sys.argv:
        fetch_onehape()
    print("done")
