"""Reconcile annual DART financing cash flows before estimating FCFE."""

from collections import defaultdict
from pathlib import Path
import re

from crawler_dart_financial_details import ACCOUNT_SPECS, parse_amount
from dart_financial_raw_storage import bulk_group_tables, read_gzip_json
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
