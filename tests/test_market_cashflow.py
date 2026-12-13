from pathlib import Path
import gzip
import json
import tempfile
import unittest

from build_valuation_metrics import valuation_history
from financial_engine.market_cashflow import (
    FINANCING, FINANCE_INTEREST, add_annual_fcfe, outside_interest, reconciled_financing,
)


class MarketCashflowTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            ("ifrs-full_CashFlowsFromUsedInOperatingActivities", "영업", 100),
            ("ifrs-full_InterestPaidClassifiedAsOperatingActivities", "  이자", 5),
            ("ifrs-full_PurchaseOfPropertyPlantAndEquipment", "유형", 25),
            ("ifrs-full_PurchaseOfIntangibleAssets", "무형", 5),
            (FINANCING, "재무", -2),
            ("dart_ProceedsFromShortTermBorrowings", "  차입", 30),
            ("dart_RepaymentsOfShortTermBorrowings", "  상환", 20),
            ("dart_PaymentsOfFinanceLeaseLiabilitiesClassifiedAsFinancingActivities", "  리스", 2),
            ("ifrs-full_DividendsPaidClassifiedAsFinancingActivities", "  배당", 10),
        ]

    def test_annual_only_owner_basis_and_no_false_zero(self):
        end = "2025-12-31"
        report = {"basis": "CFS", "report_code": "11011", "fiscal_year": 2025, "period_end": end,
                  "current": {"net_income": 150, "owners_net_income": 100, "revenue": 700}}
        observation = {"corp_code": "corp", "detail_basis": "CFS", "detail_status": "complete",
                       "currency": "KRW", "report_code": "11011",
                       "detail_accounts": {"operating_cash_flow": 90, "capex_ppe": 30, "lease_principal_paid": 5}}

        def extract():
            return valuation_history({end: report}, {2025: observation}, "000001", "CFS", "corp",
                                     12, 2025, {}, False)["annual"]

        self.assertEqual(len(extract()), 1)
        self.assertEqual(extract()[0]["income"], 100)
        self.assertNotIn("fcf", extract()[0])
        observation["detail_accounts"]["capex_intangibles"] = 0
        self.assertEqual(extract()[0]["fcf"], 55)
        observation["detail_basis"] = "OFS"
        self.assertNotIn("fcf", extract()[0])
        report["report_code"] = "11014"
        self.assertEqual(extract(), [])
        report["report_code"] = "11011"
        observation["corp_code"] = "different"
        self.assertEqual(extract(), [])

    def test_reconcile_before_using_net_borrowing(self):
        self.assertEqual(reconciled_financing(self.rows)[:2], (10, 2))
        self.assertEqual(outside_interest(self.rows), 0)
        self.assertIsNone(reconciled_financing(self.rows[:-1]))
        self.assertIsNone(reconciled_financing(self.rows + [("custom", "  unknown", 1)]))
        self.assertIsNone(reconciled_financing(self.rows * 2))
        self.assertIsNone(reconciled_financing(self.rows + [("dart_ProceedsFromBonds", "  사채", None)]))
        self.assertIsNone(outside_interest(self.rows[2:]))

    def test_debt_lease_and_finance_interest_each_counted_once(self):
        self.rows[4] = (FINANCING, "재무", -5)
        self.rows.append((FINANCE_INTEREST, "  이자지급", 3))
        item = {"end": "2025-12-31", "cash": 100, "capex": 30, "lease": 2, "fcf": 68}
        companies = {"000001": {"basis": "CFS", "annual": [item]}}
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "dart_financial_raw/2025/bulk/CF_CFS_0.json.gz"
            archive.parent.mkdir(parents=True)
            rows = [["", "[000001]", "", "", "", "", "12", item["end"], "", "KRW", tag, name, str(n)]
                    for tag, name, n in self.rows]
            table = {"header": [""] * 12 + ["당기"], "rows": rows}
            archive.write_bytes(gzip.compress(json.dumps({"basis": "CFS", "tables": [table]}).encode()))
            add_annual_fcfe(Path(directory), companies)
            self.assertEqual(item["outside_interest"], 3)
            self.assertEqual(item["net_borrowing"], 10)
            self.assertEqual(item["fcfe"], 75)

    def test_published_annual_cashflows(self):
        path = Path(__file__).resolve().parents[1] / "data/valuation_history.json"
        companies = json.loads(path.read_text(encoding="utf-8"))["companies"]
        for company in companies.values():
            ends = [r["end"] for r in company["annual"]]
            self.assertEqual(ends, sorted(set(ends)))
            for row in company["annual"]:
                self.assertIn(company["end_year"] - int(row["end"][:4]), (0, 1, 2))
                if "fcfe" in row:
                    self.assertEqual(row["fcfe"], row["cash"] - row["capex"] - row["lease"]
                                     - row["outside_interest"] + row["net_borrowing"])


if __name__ == "__main__":
    unittest.main()
