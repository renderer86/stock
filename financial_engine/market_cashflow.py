"""Reconcile annual and trailing DART cash flows before estimating FCFE."""

from collections import defaultdict
from pathlib import Path
import re

from crawler_dart_financial_details import ACCOUNT_SPECS, parse_amount
from dart_financial_raw_storage import bulk_group_tables, read_gzip_json
from financial_engine.interim import trailing_cash_components
from stock_codes import normalize_stock_code


# Never use changes in balance-sheet debt as a proxy for borrowed cash.
# These are financing lines, not changes in assets with similar names.
DEBT_IN = {
    "ProceedsFromBorrowingsClassifiedAsFinancingActivities", "ProceedsFromCurrentBorrowings",
    "ProceedsFromNoncurrentBorrowings", "ProceedsFromShortTermBorrowings", "ProceedsFromLongTermBorrowings",
    "ProceedsFromIssueOfBondsNotesAndDebentures", "ProceedsFromBonds", "IncreaseInShortTermBonds",
    "ProceedsFromConvertibleBonds", "ProceedsFromBondWithWarrant", "ProceedsFromExchangeableBond",
}
DEBT_OUT = {
    "RepaymentsOfBorrowingsClassifiedAsFinancingActivities", "RepaymentsOfCurrentBorrowings",
    "RepaymentsOfNoncurrentBorrowings", "RepaymentsOfShortTermBorrowings", "RepaymentsOfLongTermBorrowings",
    "RepaymentsOfBondsNotesAndDebentures", "RepaymentsOfBonds", "DecreaseInShortTermBonds",
    "RepaymentsOfConvertibleBonds", "RepaymentsOfBondWithWarrant", "RepaymentsOfExchangeableBond",
}
OTHER_IN = {
    "IncreaseInGuaranteeDepositsAsFinancialActivities", "ProceedsFromExerciseOfShareOptions",
    "ProceedsFromIssuingShares", "DispositionOfTreasuryShares", "ProceedsFromSaleOrIssueOfTreasuryShares",
    "ProceedsFromPaidinCapitalIncrease", "ProceedsFromChangesInOwnershipInterestsInSubsidiaries",
    "ProceedsFromContributionsOfNoncontrollingInterests", "IncreaseInNoncontrollingInterests",
    "ProceedsFromGovernmentGrantsClassifiedAsFinancingActivities", "IssueOfEquity",
}
OTHER_OUT = {
    "DecreaseInGuaranteeDepositsAsFinancialActivities", "DividendsPaidClassifiedAsFinancingActivities",
    "AcquisitionOfTreasuryShares", "PurchaseOfTreasuryShares", "PaymentForStockIssueCost",
    "PaymentsForShareIssueCosts", "PaymentsFromChangesInOwnershipInterestsInSubsidiaries",
    "DecreaseInNoncontrollingInterests", "RepaymentForGovernmentGrantsClassifiedAsFinancingActivities",
}
FINANCING = "ifrs-full_CashFlowsFromUsedInFinancingActivities"
FINANCE_INTEREST = "ifrs-full_InterestPaidClassifiedAsFinancingActivities"


def reconciled_financing(rows):
    """Rows are (account ID, indented account name, KRW). Reject uncertain totals."""
    headers = [i for i, (tag, _, _) in enumerate(rows) if tag == FINANCING]
    if len(headers) != 1:
        return None
    index = headers[0]
    _, name, total = rows[index]
    indent = len(name) - len(name.lstrip())
    balance = borrowing = lease = interest = 0
    depth = None
    other_equity = None
    for tag, label, value in rows[index + 1:]:
        spaces = len(label) - len(label.lstrip())
        if spaces <= indent:
            break
        compact = re.sub(r"\s+", "", label)
        # Some issuers supply both inflow/outflow subtotals and their children.
        # Only the detail lines may contribute to the financing reconciliation.
        if re.fullmatch(r"(?:[12][.)])?재무활동(?:으로인한|으로부터의)?현금유[입출]액?", compact):
            continue
        if depth is None:
            depth = spaces
        if value is None or spaces != depth:
            return None
        if not value:
            continue
        key = tag.split("_", 1)[-1] if tag.startswith(("ifrs-full_", "dart_")) else ""
        if tag in ACCOUNT_SPECS["lease_principal_paid"]["ids"] or compact in ACCOUNT_SPECS["lease_principal_paid"]["aliases"]:
            lease += abs(value)
            balance -= abs(value)
        elif tag == FINANCE_INTEREST:
            interest += abs(value)
            balance -= abs(value)
        elif key == "CashFlowsFromUsedInIncreaseDecreaseInCurrentBorrowings":
            balance += value
            borrowing += value
        elif compact in {"비지배지분의증감", "비지배지분과의거래", "종속기업유상증자및소유지분변동"}:
            # The sign of a net equity movement can differ between XBRL
            # presentations. It must reconcile and can never enter borrowings.
            if other_equity is not None:
                return None
            other_equity = abs(value)
        elif key in DEBT_IN or key in DEBT_OUT:
            if "우선주" in label:
                return None
            signed = abs(value) if key in DEBT_IN else -abs(value)
            balance += signed
            borrowing += signed
        elif key in OTHER_IN or key in OTHER_OUT:
            balance += abs(value) if key in OTHER_IN else -abs(value)
        elif re.fullmatch(r"(?:(?:유동성)?(?:장기|단기)?차입금|유동성장기부채|사채및장기차입금|전환사채|유동성사채)의?(상환|감소|차입|증가|발행)", compact):
            signed = -abs(value) if compact.endswith(("상환", "감소")) else abs(value)
            balance += signed
            borrowing += signed
        elif compact in {"유상증자", "종속기업의유상증자", "임대보증금의증가", "예수보증금의증가"}:
            balance += abs(value)
        elif compact in {"배당금의지급", "자기주식의취득", "주식발행비용", "임대보증금의감소", "예수보증금의감소"}:
            balance -= abs(value)
        else:
            return None
    if total is None or depth is None or abs(total - balance) != (other_equity or 0):
        return None
    return borrowing, lease, interest


def outside_interest(rows):
    """Interest in CFO is already deducted. Never subtract it twice."""
    operating = "ifrs-full_InterestPaidClassifiedAsOperatingActivities"
    investing = "ifrs-full_InterestPaidClassifiedAsInvestingActivities"
    tags = [tag for tag, _, _ in rows if tag in {FINANCE_INTEREST, investing, operating}]
    if not tags or len(tags) != len(set(tags)):
        return None
    if any(("DividendsPaidClassifiedAsOperating" in tag and value != 0)
           or (tag in tags and value is None) for tag, _, value in rows):
        return None
    return sum(abs(n) for tag, _, n in rows if tag in {FINANCE_INTEREST, investing})


def cashflow_adjustments(rows):
    """Only accept CFO and investments from the very same cash-flow statement."""
    financing = reconciled_financing(rows)
    if financing is None:
        return None
    borrowing, lease, _ = financing
    values = {}
    for field in ("operating_cash_flow", "capex_ppe", "capex_intangibles"):
        matches = [n for tag, _, n in rows if tag in ACCOUNT_SPECS[field]["ids"]]
        if len(matches) != 1 or matches[0] is None:
            return None
        values[field] = matches[0]
    return (values["operating_cash_flow"], abs(values["capex_ppe"]) + abs(values["capex_intangibles"]),
            lease, borrowing)


def add_annual_fcfe(data_dir: Path, histories: dict) -> None:
    """Match by entity, fiscal closing date and basis, never by row position."""
    targets = {(ticker, h["basis"], item["end"]): item for ticker, h in histories.items()
               for item in h["annual"] if item.get("cash") is not None}
    for year in sorted({end[:4] for _, _, end in targets}):
        for path in sorted((data_dir / "dart_financial_raw" / year / "bulk").glob("CF_*.json.gz")):
            raw = read_gzip_json(path)
            grouped = defaultdict(list)
            for table in bulk_group_tables(raw):
                if len(table["header"]) < 13 or table["header"][12].strip() != "당기":
                    continue
                for cells in table["rows"]:
                    if len(cells) < 13 or cells[9].strip() != "KRW":
                        continue
                    key = (normalize_stock_code(cells[1]), raw["basis"], cells[7].strip())
                    if key in targets:
                        grouped[key].append((cells[10].strip(), cells[11], parse_amount(cells[12])))
            for key, rows in grouped.items():
                item = targets[key]
                interest = outside_interest(rows)
                if interest is None:
                    continue
                item["outside_interest"] = interest
                adjustment = cashflow_adjustments(rows)
                if adjustment and adjustment[:3] == (item["cash"], item.get("capex"), item.get("lease")):
                    borrowing = adjustment[3]
                    item.update(net_borrowing=borrowing, fcfe=item["fcf"] + borrowing - interest)


def trailing_cash_row(history, annual, interim, metric):
    """Only combine a validated full fiscal year and its two matching YTD flows."""
    start, end = metric.get("period_start"), metric.get("period_end")
    if (not start or not end or not interim or end != interim.get("period_end") or metric.get("method") == "annual"
            or interim.get("report_code") not in {"11013", "11012", "11014"}
            or metric.get("report_code") not in {interim["report_code"], "original"}
            or history["basis"] != interim.get("basis") or history["corp_code"] != interim.get("corp_code")):
        return None
    prev = next((r for r in history["annual"] if int(r["end"][:4]) == annual.get("fiscal_year")), None)
    if not prev or prev.get("cash") is None or not start <= prev["end"] < end:
        return None
    flows = trailing_cash_components(annual, interim)
    if not flows:
        return None
    row = {"end": end, "annual_end": prev["end"], "cash": flows.get("operating_cash_flow"),
           "lease": flows.get("lease_principal_paid")}
    if "capex_ppe" in flows and "capex_intangibles" in flows:
        row["capex"] = flows["capex_ppe"] + flows["capex_intangibles"]
    if all(row.get(key) is not None for key in ("cash", "capex", "lease")):
        row["fcf"] = row["cash"] - row["capex"] - row["lease"]
    return row


def _interim_rows(raw, targets):
    """Read both YTD columns once per source shard, preserving financing indentation."""
    grouped = defaultdict(list)
    if "records_by_ticker" in raw:
        for ticker, report in targets.items():
            record = raw["records_by_ticker"].get(ticker, {})
            params = record.get("request_parameters", {})
            if (record.get("response_status") != "000" or params.get("fs_div") != report["basis"]
                    or params.get("corp_code") != report["corp_code"]
                    or params.get("bsns_year") != str(report["fiscal_year"])
                    or params.get("reprt_code") != report["report_code"]):
                continue
            for row in record.get("rows", []):
                if row.get("sj_div") == "CF" and row.get("currency") == "KRW":
                    grouped[ticker].append((row["account_id"], row["account_nm"],
                                            parse_amount(row.get("thstrm_amount")),
                                            parse_amount(row.get("frmtrm_q_amount"))))
    else:
        for table in bulk_group_tables(raw):
            header = table["header"]
            if len(header) < 14 or not header[12].startswith("당기") or not header[13].startswith("전기"):
                continue
            for cells in table["rows"]:
                if len(cells) < 14 or cells[9].strip() != "KRW":
                    continue
                ticker = normalize_stock_code(cells[1])
                report = targets.get(ticker)
                if report and raw["basis"] == report["basis"] and cells[7].strip() == report["period_end"]:
                    grouped[ticker].append((cells[10].strip(), cells[11], parse_amount(cells[12]), parse_amount(cells[13])))
    return grouped


def add_trailing_adjustments(data_dir: Path, histories: dict, companies: dict) -> None:
    targets = defaultdict(dict)
    for ticker, history in histories.items():
        if "ttm" not in history:
            continue
        report = companies[ticker]
        ref = report.get("raw_ref") or (report.get("raw_financial_statements") or {}).get("CF")
        if ref:
            targets[ref][ticker] = report
    for ref, reports in targets.items():
        for ticker, pairs in _interim_rows(read_gzip_json(data_dir / ref), reports).items():
            history = histories[ticker]
            item = history["ttm"]
            annual = next(r for r in history["annual"] if r["end"] == item["annual_end"])
            periods = [[(row[0], row[1], row[i]) for row in pairs] for i in (2, 3)]
            latest, prior = map(outside_interest, periods)
            if None in (annual.get("outside_interest"), latest, prior):
                continue
            interest = annual["outside_interest"] + latest - prior
            if interest < 0:
                continue
            item["outside_interest"] = interest
            if annual.get("net_borrowing") is None or item.get("fcf") is None:
                continue
            latest, prior = map(cashflow_adjustments, periods)
            if latest and prior and all(annual[k] + latest[i] - prior[i] == item[k]
                                        for i, k in enumerate(("cash", "capex", "lease"))):
                debt = annual["net_borrowing"] + latest[3] - prior[3]
                item.update(net_borrowing=debt, fcfe=item["fcf"] - interest + debt)
