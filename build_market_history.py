"""Build on-demand Market History shards from OpenDART annual and interim statements."""
from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import re
import zipfile
from collections import defaultdict
from pathlib import Path

from crawler_dart_financial_bulk import (
    create_session, decode_bulk_text, download_bulk_zip, fetch_bulk_listing,
)
from dart_financial_raw_storage import bulk_group_tables
from stock_codes import normalize_stock_code
from market_history_notes import COSTS, FIELDS, validated
from market_history_segments import build_segments, matched_segments
from owner_earnings_notes import apply_annual_da, load_annual_da

RAW = Path("data/dart_financial_raw")
OUTPUT = Path("data/market_history")
PERIODS = {1: ("11013", "FQ"), 2: ("11012", "HY"), 3: ("11014", "TQ")}
CODES = {
    "BS": {
        "Assets": "assets", "Liabilities": "liab", "Equity": "equity",
        "CashAndCashEquivalents": "cash", "Inventories": "inv",
        "PropertyPlantAndEquipment": "ppe", "PropertyPlantAndEquipmentIncludingRightofuseAssets": "ppe",
        "Machinery": "machine",
    },
    "PL": {
        "Revenue": "sales", "CostOfSales": "cost", "OperatingIncomeLoss": "op",
        "ProfitLoss": "net", "GrossProfit": "gp",
        "SalariesWages": "wagesSga", "WagesAndSalaries": "wages",
        "EmployeeBenefitsExpense": "wages",
    },
    "CF": {
        "CashFlowsFromUsedInOperatingActivities": "cfo",
        "CashFlowsFromUsedInInvestingActivities": "cfi",
        "AdjustmentsForDepreciationExpense": "dep",
        "AdjustmentsForAmortisationExpense": "amort",
        "AdjustmentsForDepreciationAndAmortisationExpense": "da",
        "PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities": "buyPpe",
        "ProceedsFromSalesOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities": "sellPpe",
        "PurchaseOfIntangibleAssetsClassifiedAsInvestingActivities": "buyInt",
        "ProceedsFromSalesOfIntangibleAssetsClassifiedAsInvestingActivities": "sellInt",
        "PurchaseOfInvestmentProperty": "buyProp", "ProceedsFromSalesOfInvestmentProperty": "sellProp",
        "PurchaseOfLand": "buyLand", "ProceedsFromSalesOfLand": "sellLand",
    },
}
NAMES = {
    "BS": {
        "매출채권": "ar", "단기매출채권": "ar", "유동매출채권": "ar",
        "매입채무": "ap", "단기매입채무": "ap", "유동매입채무": "ap",
        "매출채권및기타채권": "arOther", "매출채권및기타유동채권": "arOther",
        "매입채무및기타채무": "apOther", "매입채무및기타유동채무": "apOther",
        "재고자산": "inv", "유형자산": "ppe", "기계장치장부금액": "machine",
    },
    "PL": {
        "매출액": "sales", "수익(매출액)": "sales", "영업수익": "sales",
        "총매출액": "gross", "매출에누리등": "allow", "매출에누리": "allow",
        "매출원가": "cost", "영업이익": "op", "영업이익(손실)": "op",
        "종업원급여": "wages", "직원급여": "wages", "급여": "wages", "용역비": "service", "외주용역비": "service",
        "지급수수료": "fee", "광고선전비": "ad",
    },
    "CF": {
        "영업활동현금흐름": "cfo", "투자활동현금흐름": "cfi",
        "감가상각비": "dep", "유형자산감가상각비": "dep", "무형자산상각비": "amort",
        "감가상각비및무형자산상각비": "da",
        **{name + action: side + key for name, key in
           [("유형자산", "Ppe"), ("무형자산", "Int"), ("투자부동산", "Prop"), ("토지", "Land")]
           for action, side in [("취득", "buy"), ("처분", "sell")]},
    },
}
BALANCES = set(CODES["BS"].values()) | set(NAMES["BS"].values())
NOTE_FLOWS = (FIELDS - BALANCES - {"cost"}) | {k + "Sga" for k in COSTS}


def account(statement, code, name):
    if statement == "BS" and any(part in code for part in ("Noncurrent", "NonCurrent", "LongTerm")):
        return None
    label = "".join(name.split())
    if (statement == "PL" and (label.endswith(",판관비") or "SellingGeneralAndAdministrativeExpense" in code)
            and NAMES["PL"].get(label.removesuffix(",판관비")) == "wages"):
        return "wagesSga"
    if code.startswith(("ifrs_", "ifrs-full_", "dart_")):
        field = CODES[statement].get(code.split("_", 1)[1])
        if field:
            return field
    label = label.replace(",판관비", "")
    if statement == "CF":
        label = label.replace("의취득", "취득").replace("의처분", "처분")
    return NAMES[statement].get(label)


def read_tables(year, q, statement, cache, listings, session):
    stem = statement if q == 4 else f"{PERIODS[q][0]}_{statement}"
    files = sorted((RAW / str(year) / "bulk").glob(f"{stem}_*.json.gz"))
    if files:
        for path in files:
            with gzip.open(path, "rt", encoding="utf8") as src:
                for tab in bulk_group_tables(json.load(src)):
                    yield tab["header"], tab["rows"]
        return
    if q == 4:
        raise FileNotFoundError(f"{year}/{statement}")
    period = PERIODS[q][1]
    path = cache / f"{year}_{period}_{statement}.zip"
    if not path.exists() and session:
        if period not in listings:
            listings[period] = fetch_bulk_listing(session, 90, period)
        name = listings[period][year, statement]
        cache.mkdir(parents=True, exist_ok=True)
        path.write_bytes(download_bulk_zip(session, name, timeout=120))
    if not path.exists():
        raise FileNotFoundError(f"{path} is missing. Use --download-missing to backfill OpenDART.")
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            if name.lower().endswith(".txt"):
                rows = csv.reader(io.StringIO(decode_bulk_text(archive.read(name))), delimiter="\t")
                yield next(rows), rows


def amount(row, index):
    if index is None or index >= len(row):
        return None
    text = row[index].strip().replace(",", "")
    if text.startswith("(") and text.endswith(")"):
        text = "-" + text[1:-1]
    try:
        return int(text)
    except ValueError:
        return None


def collect(table, rows, statement, year, q, universe):
    headers = ["".join(h.split()) for h in table]
    current = [i for i, h in enumerate(headers) if i >= 12 and h.startswith("당기")]
    if not current:
        return
    cumulative = next((i for i in current if "누적" in headers[i]), current[0])
    standalone = next((i for i in current if "3개월" in headers[i]), None)
    prior = next((i for i, h in enumerate(headers)
                  if (h == "전기" and q == 4) or (h.startswith("전기") and "누적" in h and q != 4)), None)
    older = next((i for i, h in enumerate(headers) if h == "전전기" and q == 4), None)
    benefit_totals = set()
    for r in rows:
        if len(r) < 13 or r[9].strip() != "KRW":
            continue
        ticker = r[1].strip().strip("[]")
        if len(ticker) != 6:
            ticker = normalize_stock_code(ticker)
        meta = universe.get(ticker)
        if not meta or ("연결" in r[0]) != (meta["basis"] == "CFS"):
            continue
        month = meta["month"]
        if q != 4 and month != 12:
            continue
        if not r[7].strip().startswith(f"{year}-{month if q == 4 else 3*q:02d}-"):
            continue
        key = account(statement, r[10].strip(), r[11])
        if not key:
            continue
        value = amount(r, cumulative)
        if value is None:
            continue
        target = meta["rows"][year * 4 + q]
        if key == "wages":
            # The same statement may also show the salary component as a
            # sub-line of the IFRS employee benefits total, in either order.
            if r[10].strip() in ("ifrs-full_EmployeeBenefitsExpense", "ifrs_EmployeeBenefitsExpense"):
                if ticker not in benefit_totals:
                    target.pop("wages", None)
                    target.pop("single_wages", None)
                    benefit_totals.add(ticker)
            elif ticker in benefit_totals:
                continue
        # Revisions can move a business to discontinued operations. Use the latest
        # like-for-like cumulative comparatives when the prior filing exists.
        if (statement == "PL" and key in {"sales", "op", "cost", "gp", "net", "allow", "gross"}
                or (statement == "BS" and q == 4 and key in {"assets", "equity", "liab"})):
            for lag, col in ((1, prior), (2, older)):
                past = meta["rows"].get((year - lag) * 4 + q)
                if past and key in past and col is not None:
                    comparative = amount(r, col)
                    if comparative is not None:
                        past[key] = abs(comparative) if key == "allow" else comparative
        # Duplicate statement lines must agree. Avoid taking an arbitrary subtotal.
        for k, v in [(key, value), ("single_" + key, amount(r, standalone))]:
            if v is not None:
                if k == "allow" or k.startswith(("buy", "sell")) or k == "single_allow":
                    v = abs(v)
                target[k] = v if target.get(k, v) == v else None


def split_quarter(current, prior, q):
    result = {}
    for key, value in current.items():
        if value is None or key.startswith("single_"):
            continue
        if key in BALANCES or q == 1:
            result[key] = value
        elif prior.get(key) is not None:
            change = value - prior[key]
            # A declining YTD acquisition/disposal figure indicates reclassification.
            if change < 0 and (key.startswith(("buy", "sell")) or key in NOTE_FLOWS):
                continue
            result[key] = change
        elif current.get("single_" + key) is not None:
            result[key] = current["single_" + key]
    return result


def apply_notes(universe):
    # Reviewed report inputs separate trade balances from other receivables/payables.
    for path in sorted(Path("docs/report-inputs").glob("*-*.csv")):
        ticker = path.name.split("-")[0]
        meta = universe.get(ticker)
        if not meta or meta["basis"] != "CFS":
            continue
        for r in csv.DictReader(path.read_text(encoding="utf-8-sig").splitlines()):
            year, q = map(int, r["period"].split("Q"))
            row = meta["rows"].get(year * 4 + q)
            if not row:
                continue
            used = False
            for key in ("ar", "ap"):
                if r[key] and row.get(key) is None:
                    row[key] = int(r[key])
                    used = True
            if used:
                meta.setdefault("notes", {})[r["period"]] = r["receipt"]
    path = Path("config/market_history_notes.csv")
    if path.exists():
        with path.open(encoding="utf8") as src:
            for r in csv.DictReader(src):
                meta = universe.get(r.pop("ticker"))
                year, q = map(int, r.pop("period").split("Q"))
                receipt = r.pop("receipt")
                if meta and meta["basis"] == "CFS":
                    row = meta["rows"].get(year * 4 + q)
                    if row:
                        row.update({key: int(v) for key, v in r.items() if v})
                        meta.setdefault("notes", {})[f"{year}Q{q}"] = receipt


def merge_disclosure(meta, period, record):
    """Fill absent values only. Keep company-wide and SG&A costs in separate series."""
    if (meta["basis"] != record["basis"] or meta["corp"] != record["corp"] or meta["month"] != 12):
        return
    year, q = map(int, period.split("Q"))
    row = meta["rows"].get(year * 4 + q)
    if not row:
        return
    provenance = {}
    tagged, original = record.get("x", {}), record.get("doc", {})
    disputed = {k for k in ("ar", "ap") if k in tagged and k in original and
                (abs(tagged[k] - original[k]) > 1_000_000 or bool(tagged[k]) != bool(original[k]))}
    for source in ("x", "doc", "sga", "docSga"):
        sga = source in ("sga", "docSga")
        for field, amount in validated(record.get(source, {}), row).items():
            if sga and field not in COSTS:
                continue
            key = field + "Sga" if sga else field
            if row.get(key) is not None or key in disputed:
                continue
            if key in ("gross", "allow"):
                both = {**record[source], **row}
                if (any(both.get(k) is None for k in ("sales", "gross", "allow"))
                        or abs(both["gross"] - both["allow"] - both["sales"]) > 1_000_000):
                    continue
            row[key] = amount
            provenance[key] = "doc" if source.startswith("doc") else "x"
    if provenance:
        meta.setdefault("notes", {})[period] = record["receipt"]
        meta.setdefault("noteFields", {})[period] = provenance
    # Annual CCC also needs the opening balance. Use the comparative only
    # where the previous statement's asset total agrees with this filing.
    prev = meta["rows"].get(year * 4)
    if (q == 4 and prev and record.get("priorAssets") and prev.get("assets")
            and abs(prev["assets"] - record["priorAssets"]) <= 1_000_000):
        p = f"{year-1}Q4"
        for key, amount in validated(record.get("prior", {}), prev).items():
            if key in BALANCES and prev.get(key) is None:
                prev[key] = amount
                meta.setdefault("notes", {}).setdefault(p, record["receipt"])
                meta.setdefault("noteFields", {}).setdefault(p, {})[key] = "prior"


def apply_collected_notes(universe):
    root = Path("data/market_history_notes")
    receipts = Path("data/market_history_receipts.json")
    if not receipts.exists():
        return
    index = json.loads(receipts.read_text(encoding="utf8"))
    old = root / "peer_history.json"
    previous = json.loads(old.read_text(encoding="utf8")) if old.exists() else {}
    tables = root / "segments.json"
    segments = json.loads(tables.read_text(encoding="utf8")) if tables.exists() else {}
    lookup = {v["corp"]: t for t, v in universe.items() if v["basis"] == "CFS" and v["month"] == 12}
    for p, filers in index.items():
        y, q = map(int, p.split("Q"))
        for corp, receipt in filers.items():
            ticker = lookup.get(corp)
            if not ticker:
                continue
            meta = universe[ticker]
            i = y*4 + q
            if receipt in previous and q < 4:
                meta["rows"].setdefault(i, previous[receipt])
                meta.setdefault("reports", {})[p] = receipt
            if segments.get(receipt) and matched_segments(segments[receipt], meta["rows"].get(i)):
                meta.setdefault("segmentInputs", {})[i] = segments[receipt]
                meta.setdefault("reports", {})[p] = receipt
    for path in sorted(root.glob("????Q[1-4].json")):
        for ticker, record in json.loads(path.read_text(encoding="utf8")).items():
            meta = universe.get(ticker)
            if meta and index.get(path.stem, {}).get(meta["corp"]) == record["receipt"]:
                merge_disclosure(meta, path.stem, record)


def build(cache, download):
    metrics = json.loads(Path("data/valuation_metrics.json").read_text(encoding="utf8"))
    universe = {}
    for ticker, item in metrics["metrics"].items():
        ticker = item.get("financial_ticker") or ticker
        if item.get("basis") in ("CFS", "OFS") and re.fullmatch("[0-9A-Z]{6}", ticker):
            universe[ticker] = {"basis": item["basis"], "month": item.get("fiscal_month") or 12,
                                "corp": item.get("corp_code"), "rows": defaultdict(dict)}
    year, month = map(int, metrics["required_period_end"].split("-")[:2])
    last = year * 4 + month // 3
    last_fy = last // 4 - 1
    listings = {}
    session = create_session() if download else None
    start = last_fy - 9
    quarterly_start = last_fy - 3
    for y in range(start, year + 1):
        print(f"Market History {y}", flush=True)
        for q in range(1, 5):
            if y * 4 + q > last or (y < quarterly_start and q != 4):
                continue
            for statement in ("BS", "PL", "CF"):
                for header, rows in read_tables(y, q, statement, cache, listings, session):
                    collect(header, rows, statement, y, q, universe)
    apply_notes(universe)
    apply_collected_notes(universe)
    supplements, receipts = load_annual_da()
    shards = defaultdict(dict)
    for ticker, meta in sorted(universe.items()):
        rows = meta.pop("rows")
        if not rows:
            continue
        annual, quarters = {}, {}
        first_quarter = start if ticker in ("005930", "000660") else quarterly_start
        if "segmentInputs" in meta:
            meta["segments"] = build_segments(meta.pop("segmentInputs"), rows, first_quarter)
        for index, row in sorted(rows.items()):
            y, offset = divmod(index - 1, 4)
            q = offset + 1
            if q == 4:
                annual[str(y)] = {k: v for k, v in row.items() if v is not None and not k.startswith("single_")}
            if y >= first_quarter and meta["month"] == 12:
                quarters[f"{y}Q{q}"] = split_quarter(row, rows.get(index - 1, {}), q)
        company = {**meta, "annual": annual, "quarters": quarters}
        apply_annual_da(company, supplements.get(ticker), receipts)
        shards[ticker[-3:-1]][ticker] = company
    if not shards:
        raise ValueError("No OpenDART financial history found")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for key, companies in shards.items():
        data = json.dumps(companies, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        (OUTPUT / f"{key}.json").write_text(data + "\n", encoding="utf8", newline="\n")
    print("Market History issuers:", sum(map(len, shards.values())))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path("tmp/history-bulk"))
    parser.add_argument("--download-missing", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.download_missing)
