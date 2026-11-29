"""Verify annual statement date ranges for fiscal-calendar and new-listing cases."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timezone
import os
from pathlib import Path
import re
import time
from zoneinfo import ZoneInfo

import requests

from build_valuation_metrics import RawReports, build_metrics, read_json
from collector_common import atomic_write_json, utc_now_iso
from dart_financial_raw_storage import ApiRawAccumulator
from dart_financial_storage import load_financial_panel
from env_loader import load_env_file

ENDPOINT = "https://opendart.fss.or.kr/api/fnlttSinglAcnt.json"


def income_period(rows, basis):
    periods = set()
    for row in rows:
        if row.get("fs_div") != basis or row.get("sj_div") not in {"IS", "CIS"}:
            continue
        dates = re.findall(r"\d{4}[.-]\d{2}[.-]\d{2}", str(row.get("thstrm_dt", "")))
        if len(dates) == 2:
            periods.add(tuple(d.replace(".", "-") for d in dates))
    if len(periods) != 1:
        return {}
    start, end = next(iter(periods))
    return {"period_start": start, "period_end": end,
            "duration_days": (date.fromisoformat(end) - date.fromisoformat(start)).days + 1}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", default="data")
    parser.add_argument("--env-file", default=".env")
    parser.add_argument("--as-of", default=datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat())
    parser.add_argument("--max-requests", type=int, default=150)
    args = parser.parse_args()
    root = Path(args.data_dir)
    load_env_file(Path(args.env_file))
    key = os.environ.get("DART_API_KEY")
    if not key:
        print("[VALUATION PERIODS] DART_API_KEY not configured; saved validations retained.")
        return
    panel = load_financial_panel(root / "dart_financial_panel.json")
    market, interim = read_json(root / "market_sum.json"), read_json(root / "dart_financial_interim.json")
    metrics = build_metrics(panel, market, interim, RawReports(root), date.fromisoformat(args.as_of),
                            read_json(root / "dart_corp_codes.json").get("companies", {}))["metrics"]
    quotes = {r["code"]: r for r in market["stocks"]}
    annual_tickers = {r["ticker"] for r in panel.get("observations", [])}
    output = root / "valuation_report_periods.json"
    payload = read_json(output)
    records = payload.setdefault("reports", {})
    targets = {}
    for ticker, metric in metrics.items():
        financial_ticker = metric.get("financial_ticker", ticker)
        if not metric.get("corp_code") or not metric.get("basis"):
            continue
        if (quotes[ticker].get("security_type") != "RT" and metric.get("fiscal_month", 12) == 12
                and financial_ticker in annual_tickers):
            continue
        end = (metric.get("income_inputs", {}).get("annual") or {}).get("period_end")
        year = int(end[:4]) if end else int(args.as_of[:4]) - 1
        targets[(financial_ticker, year, metric["basis"])] = metric["corp_code"]
    accumulator = ApiRawAccumulator(root / "dart_financial_raw")
    session = requests.Session()
    requested = 0
    for (ticker, year, basis), corp in sorted(targets.items()):
        identity = f"{ticker}:{year}:11011:{basis}"
        old = records.get(identity, {})
        if old.get("checked_at_utc"):
            age = (datetime.now(timezone.utc) - datetime.fromisoformat(old["checked_at_utc"])).total_seconds()
            if age < (7 * 86400 if old.get("status") == "000" else 86400):
                continue
        if requested >= args.max_requests:
            break
        params = {"corp_code": corp, "bsns_year": str(year), "reprt_code": "11011", "fs_div": basis}
        requested += 1
        try:
            response = session.get(ENDPOINT, params={**params, "crtfc_key": key}, timeout=40)
            response.raise_for_status()
            raw = response.json()
        except (requests.RequestException, ValueError):
            raw = {"status": "network_error", "list": []}
        rows = raw.get("list", [])
        reference = accumulator.add(year=year, dataset="valuation_period_11011", ticker=ticker,
            corp_code=corp, basis=basis, endpoint=ENDPOINT, request_parameters=params,
            response_status=raw.get("status"), rows=rows)
        records[identity] = {"status": raw.get("status"), "checked_at_utc": utc_now_iso(),
                             "raw_ref": reference, **income_period(rows, basis)}
        if requested % 10 == 0:
            print(f"[VALUATION PERIODS] checked={requested}/{len(targets)}", flush=True)
        if raw.get("status") in {"010", "011", "012", "020", "800", "900", "901"}:
            break
        time.sleep(0.1)
    accumulator.flush()
    payload.update(schema_version=1, updated_at_utc=utc_now_iso(), source_url=ENDPOINT,
                   last_run={"requests": requested, "targets": len(targets)})
    atomic_write_json(output, payload, compact=True)
    print(f"[VALUATION PERIODS] saved requests={requested} targets={len(targets)}", flush=True)


if __name__ == "__main__":
    main()
