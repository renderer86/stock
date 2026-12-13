"""Collect recent domestic broker reports and their original PDF links from Naver."""
from __future__ import annotations

import argparse
import html
import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

from collector_common import USER_AGENT, atomic_write_json, request_json, utc_now_iso
from stock_codes import normalize_stock_code


API = "https://stock.naver.com/api/stockSecurity/researches/v2/company"
OUTPUT = Path("data/naver_research.json")
KST = timezone(timedelta(hours=9))
WINDOW_DAYS = 90
PER_STOCK = 10
PDF_URL = re.compile(r"https://stock\.pstatic\.net/stock-research/company/[\w./-]+\.pdf", re.ASCII)


def plain_text(value: Any) -> str:
    text = re.sub(r"<[^>]+>", " ", str(value or ""))
    return " ".join(html.unescape(text).split())


def normalize_report(row: dict) -> dict:
    code = normalize_stock_code(row.get("itemCode"))
    nid = str(row.get("nid") or "")
    title = plain_text(row.get("title"))
    if not code or not nid.isdecimal() or not title:
        raise ValueError("Invalid Naver research item")
    price = str(row.get("goalPrice") or "").replace(",", "")
    text = plain_text(row.get("content"))
    excerpt = " ".join(text.split()[:22])[:110].rstrip()
    return {
        "code": code,
        "id": nid,
        "date": date.fromisoformat(row["writeDate"]).isoformat(),
        "title": title,
        "broker": plain_text(row.get("brokerName")),
        "summary": excerpt + ("…" if len(excerpt) < len(text) else ""),
        "target_price": int(price) if price.isdecimal() and int(price) > 0 else None,
        "opinion": plain_text(row.get("opinionText")) or "없음",
        "opinion_type": row.get("opinionType") or "neutral",
    }


def fetch(session: requests.Session, url: str, **params: Any) -> dict:
    time.sleep(0.12)
    return request_json(session, "GET", url, params=params, timeout=12, attempts=2)


def fetch_reports(session: requests.Session, start: date, end: date) -> list[dict]:
    reports = []
    index = 0
    while True:
        page = fetch(session, API, index=index, size=50,
                     startDate=start.isoformat(), endDate=end.isoformat())
        if not isinstance(page.get("items"), list) or not page["items"]:
            raise ValueError("Empty Naver research page, keeping previous snapshot")
        reports.extend(normalize_report(row) for row in page["items"])
        if not page["hasNext"]:
            return reports
        index += 1
        if index > int(page["totalCount"]) // 50 + 1:
            raise ValueError("Unexpected Naver research pagination")


def fetch_pdf(session: requests.Session, report: dict) -> str | None:
    detail = fetch(session, f"{API}/{report['id']}")
    if (str(detail.get("nid")) != report["id"]
            or normalize_stock_code(detail.get("itemCode")) != report["code"]):
        raise ValueError("Naver research detail did not match its listing")
    url = detail.get("attachUrl") or ""
    return url if PDF_URL.fullmatch(url) and ".." not in url else None


def collect(session: requests.Session, previous: dict, today: date) -> dict:
    cutoff = today - timedelta(days=WINDOW_DAYS - 1)
    cached = {row["id"]: row for rows in previous.get("reports", {}).values()
              for row in rows if row["date"] >= cutoff.isoformat()}
    # Re-read the latest publication day and the preceding day for corrections.
    latest = max((row["date"] for row in cached.values()), default=cutoff.isoformat())
    start = max(cutoff, date.fromisoformat(latest) - timedelta(days=1))
    rows = {nid: row for nid, row in cached.items() if row["date"] < start.isoformat()}
    fresh = fetch_reports(session, start, today)
    rows.update({row["id"]: row for row in fresh})

    reports: dict[str, list[dict]] = {}
    for row in sorted(rows.values(), key=lambda r: (r["date"], int(r["id"])), reverse=True):
        group = reports.setdefault(row["code"], [])
        if len(group) < PER_STOCK:
            group.append(row)

    pending = []
    for group in reports.values():
        for row in group:
            old = cached.get(row["id"])
            if old and old["code"] == row["code"] and old.get("pdf_url"):
                row["pdf_url"] = old["pdf_url"]
            else:
                pending.append(row)
    print(f"[NAVER research] {len(reports)} stocks, {len(pending)} PDF links to look up", flush=True)
    failures = 0
    for i, row in enumerate(pending, 1):
        try:
            row["pdf_url"] = fetch_pdf(session, row)
        except (RuntimeError, ValueError) as exc:
            # The Naver detail page is still usable. Retry missing links next run.
            failures += 1
            print(f"[WARN] Report {row['id']}: {exc}", flush=True)
            row["pdf_url"] = None
            if failures >= 5:
                raise RuntimeError("Repeated detail failures, keeping previous snapshot") from exc
        if i % 100 == 0:
            print(f"[NAVER research] {i}/{len(pending)}", flush=True)

    return {
        "source": "https://stock.naver.com/research/company",
        "crawled_at_utc": utc_now_iso(),
        "window_days": WINDOW_DAYS,
        "count": sum(map(len, reports.values())),
        "reports": reports,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    previous = json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else {}
    with requests.Session() as session:
        session.headers.update({"User-Agent": USER_AGENT})
        payload = collect(session, previous, datetime.now(KST).date())
    atomic_write_json(args.output, payload, compact=True)
    print(f"[NAVER research] {payload['count']} reports saved to {args.output}")


if __name__ == "__main__":
    main()
