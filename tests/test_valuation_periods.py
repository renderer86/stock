import unittest

from crawler_valuation_periods import income_period


class ValuationPeriodTests(unittest.TestCase):
    def test_statement_period_distinguishes_half_year_annual_report(self):
        row = {"fs_div": "CFS", "sj_div": "IS", "thstrm_dt": "2025.07.01 ~ 2025.12.31"}
        self.assertEqual(income_period([row], "CFS")["duration_days"], 184)
        self.assertEqual(income_period([{**row, "thstrm_dt": "2025.01.01 ~ 2025.12.31"}], "CFS")["duration_days"], 365)
        self.assertEqual(income_period([row], "OFS"), {})

    def test_conflicting_date_ranges_are_not_selected_arbitrarily(self):
        rows = [{"fs_div": "CFS", "sj_div": "IS", "thstrm_dt": "2025.07.01 ~ 2025.12.31"},
                {"fs_div": "CFS", "sj_div": "IS", "thstrm_dt": "2025.01.01 ~ 2025.12.31"}]
        self.assertEqual(income_period(rows, "CFS"), {})
