import unittest
from pathlib import Path

from bs4 import BeautifulSoup

from scripts.report_financials import analyze, cycle, load_rows, report_tables


ROOT = Path(__file__).resolve().parents[1]


class ReportFinancialsTests(unittest.TestCase):
    def test_days_and_missing_accounts(self):
        balances = [dict(ar=10, inventory=20, ap=5), dict(ar=30, inventory=40, ap=15)]
        self.assertEqual(cycle(730, 365, balances), dict(dso=10, dio=30, dpo=10, ccc=30))
        with self.assertRaises(ValueError):
            cycle(730, 0, balances)
        del balances[1]["ap"]
        with self.assertRaises(KeyError):
            cycle(730, 365, balances)

    def test_cumulative_flows_and_balance_averages(self):
        rows = load_rows(ROOT / "docs/report-inputs/290650-2026Q3.csv")
        result = analyze(rows)
        current = result["ttm"]["2026Q3"]
        self.assertEqual(current["sales"], 132194822413)
        self.assertEqual(current["cogs"], 53209391169)
        self.assertAlmostEqual(current["dso"], 29904517500 * 365 / current["sales"])
        self.assertAlmostEqual(result["annual"][2025]["dpo"],
                               (2330860000 + 1398855000) / 2 * 365 / 40087891765)
        self.assertAlmostEqual(result["windows"][3]["sales_cagr_pct"], 13.86546, places=5)
        sensitivity = result["extra_working_capital_10_days_krw"]
        self.assertEqual(sensitivity["dio"], -sensitivity["dpo"])
        self.assertAlmostEqual(sensitivity["dso"] / 1e8, 36.22, places=2)

    def test_publications(self):
        for ticker, slug, days in [("290650", "lncbio", 345.2), ("214450", "pharmaresearch", 234.7)]:
            with self.subTest(ticker=ticker):
                rows = load_rows(ROOT / f"docs/report-inputs/{ticker}-2026Q3.csv")
                result = analyze(rows)
                self.assertEqual(round(result["ttm"]["2026Q3"]["ccc"], 1), days)
                html = (ROOT / f"assets/reports/{slug}-2026-11-15.html").read_text(encoding="utf-8")
                for table in report_tables(result).values():
                    self.assertIn(table, html)
                page = BeautifulSoup(html, "html.parser")
                ids = [node["id"] for node in page.select("[id]")]
                self.assertEqual(len(ids), len(set(ids)))
                toc = page.select(".research-toc [data-report-jump]")
                sections = page.select(".research-section")
                self.assertEqual(len(toc), 11)
                self.assertEqual(len(sections), 11)
                for n, (button, section) in enumerate(zip(toc, sections), 1):
                    heading = section.h3
                    self.assertEqual(button["data-report-jump"], heading["id"])
                    self.assertEqual(section["aria-labelledby"], heading["id"])
                    self.assertEqual(heading.span.text, f"{n:02d}")
                    self.assertEqual(heading.text, button.text)
                self.assertIsNotNone(sections[2].select_one(".research-rating"))
