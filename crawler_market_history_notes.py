"""Resolve DART receipts in batches and cache fiscal-period XBRL filings for Market History."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
import json
import os
from pathlib import Path
import re
import threading
import time

import requests

from env_loader import load_env_file
from market_history_notes import extract

API = "https://opendart.fss.or.kr/api/"
REPORT = {1: "11013", 2: "11012", 3: "11014", 4: "11011"}
CACHE = Path("tmp/history-notes")
INDEX = Path("data/market_history_receipts.json")
NOTES = Path("data/market_history_notes")


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n",
                   encoding="utf8", newline="\n")
    tmp.replace(path)


def universe():
    data = json.loads(Path("data/valuation_metrics.json").read_text(encoding="utf8"))
    companies = {}
    for ticker, item in data["metrics"].items():
        ticker = item.get("financial_ticker") or ticker
        if (item.get("basis") in ("CFS", "OFS") and item.get("corp_code")
                and (item.get("fiscal_month") or 12) == 12):
            companies[ticker] = item["corp_code"]
    year, month = map(int, data["required_period_end"].split("-")[:2])
    return companies, year * 4 + month // 3


def period(index):
    y, q = divmod(index - 1, 4)
    return f"{y}Q{q + 1}"


class Dart:
    def __init__(self, key, seconds, interval=0.105):
        self.key = key
        self.local = threading.local()
        self.lock = threading.Lock()
        self.next_request = 0
        self.deadline = time.monotonic() + seconds
        self.stopped = False
        self.errors = 0
        self.interval = interval

    def get(self, endpoint, **params):
        if not hasattr(self.local, "session"):
            self.local.session = requests.Session()
        for retry in range(3):
            with self.lock:
                if self.stopped or time.monotonic() >= self.deadline:
                    self.stopped = True
                    return
                time.sleep(max(0, self.next_request - time.monotonic()))
                self.next_request = time.monotonic() + self.interval
            try:
                r = self.local.session.get(API + endpoint, params=dict(crtfc_key=self.key, **params), timeout=(8, 30))
                if r.status_code in (403, 429):
                    self.stopped = True
                    print("DART HTTP limit", r.status_code, flush=True)
                    return
                r.raise_for_status()
                if endpoint.endswith(".json"):
                    data = r.json()
                    status = data["status"]
                    if status == "000":
                        return data["list"]
                elif r.content.startswith(b"PK"):
                    return r.content
                else:
                    match = re.search(rb"<status>(\d+)</status>", r.content)
                    status = match[1].decode() if match else "unknown"
                if status in ("013", "014"):
                    return []
                if status in ("010", "011", "012", "020", "021", "901"):
                    self.stopped = True
                    print("DART stopped, status", status, flush=True)
                    return
            except (requests.RequestException, ValueError, KeyError):
                pass  # Never log URLs containing a key.
            time.sleep(2 ** retry)
        self.errors += 1
        if self.errors >= 12:
            self.stopped = True


def receipts(client, companies, periods, refresh):
    index = json.loads(INDEX.read_text(encoding="utf8")) if INDEX.exists() else {}
    batches = []
    for per in periods:
        missing = [corp for corp in sorted(set(companies.values())) if refresh or corp not in index.get(per, {})]
        batches.extend((per, missing[i:i+100]) for i in range(0, len(missing), 100))

    def fetch(batch):
        per, corps = batch
        code = REPORT[int(per[-1])]
        rows = client.get("fnlttMultiAcnt.json", corp_code=",".join(corps), bsns_year=per[:4], reprt_code=code)
        found = {}
        for r in rows or []:
            if (r["corp_code"] in corps and r["reprt_code"] == code and r["bsns_year"] == per[:4]
                    and re.fullmatch(r"\d{14}", r["rcept_no"])):
                found[r["corp_code"]] = max(found.get(r["corp_code"], ""), r["rcept_no"])
        return per, found

    with ThreadPoolExecutor(3) as pool:
        for per, found in pool.map(fetch, batches):
            index.setdefault(per, {}).update(found)
    save(INDEX, index)
    print("Receipts:", {p: len(index.get(p, {})) for p in periods}, flush=True)
    return index


def fetch_document(client, receipt):
    """The original document includes conventional note tables for non-tagged filers."""
    target = CACHE / (receipt + ".doc.zip")
    if target.exists():
        return True
    data = client.get("document.xml", rcept_no=receipt)
    if data:
        tmp = target.with_suffix(".part")
        tmp.write_bytes(data)
        tmp.replace(target)
        return True
    return False


def load_notes(periods):
    return {p: json.loads(f.read_text(encoding="utf8")) if (f := NOTES / (p + ".json")).exists() else {}
            for p in periods}


def matching(notes, per, t, item, receipt):
    r = notes[per].get(t, {})
    return r if (r.get("receipt") == receipt and r.get("corp") == item["corp"]
                 and r.get("basis") == item["basis"]) else {}


def period_base(item, per):
    if per.endswith("Q4"):
        return item.get("annual", {}).get(per[:4]) or item["quarters"].get(per)
    return item["quarters"].get(per)


def parse_pending(index, history, notes, workers=4, reparse=False):
    jobs = []
    for per in notes:
        for t, item in history.items():
            receipt = index.get(per, {}).get(item["corp"])
            base = period_base(item, per)
            if not receipt or not base:
                continue
            previous = matching(notes, per, t, item, receipt)
            if (reparse or "x" not in previous) and (CACHE / (receipt + ".zip")).exists():
                previous = {}
            if previous and ("doc" in previous or not (CACHE / (receipt + ".doc.zip")).exists()):
                continue
            if not previous and not (CACHE / (receipt + ".zip")).exists() and not (CACHE / (receipt + ".doc.zip")).exists():
                continue
            jobs.append((t, item["corp"], item["basis"], per, receipt, CACHE, base, previous))
    if not jobs:
        return
    print("Parsing", len(jobs), "filings", flush=True)
    with ProcessPoolExecutor(workers) as pool:
        for i, (t, per, record) in enumerate(pool.map(extract, jobs, chunksize=5), 1):
            if record:
                notes[per][t] = record
            if i % 500 == 0 or i == len(jobs):
                for p, rows in notes.items():
                    if rows:
                        save(NOTES / (p + ".json"), rows)
                print(i, "parsed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quarters", type=int, default=4)
    parser.add_argument("--seconds", type=int, default=1800)
    parser.add_argument("--max-filings", type=int, default=0)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--tickers", default="")
    parser.add_argument("--offline", action="store_true", help="Only parse cached archives")
    parser.add_argument("--reparse", action="store_true", help="Re-read archived XBRL after parser changes")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    load_env_file(Path(".env"))
    key = os.getenv("DART_API_KEY")
    if not key and not args.offline:
        raise SystemExit("Missing DART_API_KEY")
    client = Dart(key, args.seconds)
    companies, last = universe()
    if args.tickers:
        companies = {t: companies[t] for t in args.tickers.split(",")}
    periods = [period(last - i) for i in range(args.quarters)]
    index = (json.loads(INDEX.read_text(encoding="utf8")) if args.offline
             else receipts(client, companies, periods, args.refresh))
    CACHE.mkdir(parents=True, exist_ok=True)
    history = {t: d for f in Path("data/market_history").glob("*.json")
               for t, d in json.loads(f.read_text(encoding="utf8")).items() if companies.get(t) == d["corp"]}
    notes = load_notes(periods)
    if args.offline:
        parse_pending(index, history, notes, args.workers, args.reparse)
        return

    def priority(t):
        rows = [history.get(t, {}).get("quarters", {}).get(p, {}) for p in periods[:4]]
        base = all({"sales", "cost", "inv"} <= r.keys() for r in rows)
        missing = any("ar" not in r or "ap" not in r for r in rows)
        return (not base, not missing, t)

    jobs = []
    for t in sorted(history, key=priority):
        for per in periods:
            receipt = index.get(per, {}).get(companies[t])
            base = period_base(history[t], per)
            if not receipt or not base:
                continue
            previous = matching(notes, per, t, history[t], receipt)
            if "x" not in previous:
                previous = {}
            if previous and ("doc" in previous or not needs_document(previous, base)):
                continue
            jobs.append((t, per, receipt, previous))
    if args.max_filings:
        jobs = jobs[:args.max_filings]
    print("Pending filings:", len(jobs), flush=True)

    def download(job):
        t, per, receipt, previous = job
        path = CACHE / (receipt + ".zip")
        base = period_base(history[t], per)
        if not previous and not path.exists():
            data = client.get("fnlttXbrl.xml", rcept_no=receipt, reprt_code=REPORT[int(per[-1])])
            if data is None:
                return 0
            if data:
                tmp = CACHE / (receipt + ".part")
                tmp.write_bytes(data)
                tmp.replace(path)
        if not previous and path.exists():
            _, _, previous = extract((t, companies[t], history[t]["basis"], per, receipt, CACHE, base, {}))
        if not previous or needs_document(previous, base):
            fetch_document(client, receipt)
        return 1

    count = 0
    with ThreadPoolExecutor(6) as pool:
        for i, added in enumerate(pool.map(download, jobs), 1):
            count += added
            if i % 250 == 0 and not client.stopped:
                print(i, "checked,", count, "downloaded", flush=True)
    parse_pending(index, history, notes, args.workers)
    print("Checked", count, "filings. Request failures:", client.errors, "stopped:", client.stopped)


def needs_document(record, base):
    available = {**base, **record.get("x", {})}
    return ("ar" not in available or "ap" not in available or "wages" not in available
            or not (record.get("sga") or {"wages", "ad", "fee", "machine"} & record.get("x", {}).keys()))


if __name__ == "__main__":
    main()
