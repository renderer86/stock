"""Collect segment tables and extend the Samsung Electronics / SK hynix comparison."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import json
import os
from pathlib import Path
import re

from build_market_history import account
from crawler_market_history_notes import (CACHE, INDEX, NOTES, REPORT, Dart, fetch_document, load_env_file,
                                          period, receipts, save, universe)
from market_history_segments import read_segments


def earlier(rows, receipt, corp):
    result = {}
    for r in rows:
        if r["corp_code"] != corp or r["rcept_no"] != receipt or r.get("currency") != "KRW":
            continue
        stmt = {"IS": "PL", "CIS": "PL", "BS": "BS", "CF": "CF"}.get(r["sj_div"])
        if not stmt:
            continue
        k = account(stmt, r["account_id"], r["account_nm"])
        v = r.get("thstrm_add_amount") or r.get("thstrm_amount")
        if k and v and re.fullmatch(r"-?\d+", v):
            n = abs(int(v)) if k.startswith(("buy", "sell")) else int(v)
            result[k] = n if result.get(k, n) == n else None
    return {k: v for k, v in result.items() if v is not None}


def collect(offline, seconds, workers, max_documents, reparse):
    load_env_file(Path(".env"))
    companies, last = universe()
    pair = {t: companies[t] for t in ("005930", "000660") if t in companies}
    CACHE.mkdir(parents=True, exist_ok=True)
    periods = [period(i) for i in range(last, (last//4 - 10) * 4, -1)]
    key = os.getenv("DART_API_KEY")
    client = Dart(key, seconds) if key and not offline else None
    index = receipts(client, pair, periods, False) if client else json.loads(INDEX.read_text(encoding="utf8"))
    segments, old = NOTES / "segments.json", NOTES / "peer_history.json"
    tables = json.loads(segments.read_text(encoding="utf8")) if segments.exists() else {}
    previous = json.loads(old.read_text(encoding="utf8")) if old.exists() else {}
    for p in periods:
        for t, corp in pair.items():
            receipt = index.get(p, {}).get(corp)
            if not receipt:
                continue
            if client and t == "005930" and receipt not in tables:
                fetch_document(client, receipt)
            if int(p[:4]) >= last//4 - 4 or receipt in previous:
                continue
            path = CACHE / (receipt + ".json")
            if path.exists():
                rows = json.loads(path.read_text(encoding="utf8"))
            elif client:
                rows = client.get("fnlttSinglAcntAll.json", corp_code=corp, bsns_year=p[:4],
                                  reprt_code=REPORT[int(p[-1])], fs_div="CFS")
            else:
                continue
            parsed = earlier(rows or [], receipt, corp)
            if parsed:
                previous[receipt] = parsed
    save(old, previous)
    # Scan across industries, prioritizing issuers with previously matched tables.
    # A checked receipt (including one with no segment breakdown) is never re-requested.
    if client and max_documents:
        known = {corp for batch in index.values() for corp, r in batch.items() if tables.get(r)}
        targets = sorted(set(companies.values()), key=lambda c: (c not in known, c))
        count = 0
        for corp in targets:
            if client.stopped or count >= max_documents:
                break
            for p in periods[:9]:
                receipt = index.get(p, {}).get(corp)
                if not receipt or receipt in tables or (CACHE / (receipt + ".doc.zip")).exists():
                    continue
                fetch_document(client, receipt)
                count += 1
                if client.stopped or count >= max_documents:
                    break
    pending = [(f.name[:14], f) for f in CACHE.glob("*.doc.zip") if reparse or f.name[:14] not in tables]
    with ProcessPoolExecutor(workers) as pool:
        for receipt, result in pool.map(read_segments, pending, chunksize=8):
            if result is not None:
                tables[receipt] = result
    save(segments, tables)
    print("Documents checked:", len(tables), "paired tables:", sum(bool(v) for v in tables.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--seconds", type=int, default=120)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--max-documents", type=int, default=150)
    parser.add_argument("--reparse", action="store_true")
    args = parser.parse_args()
    collect(args.offline, args.seconds, args.workers, args.max_documents, args.reparse)
