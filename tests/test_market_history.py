import unittest

from build_market_history import account, split_quarter, collect
from collections import defaultdict


class MarketHistoryTests(unittest.TestCase):
    def test_trade_only(self):
        self.assertEqual(account("BS", "dart_ShortTermTradeReceivable", "매출채권"), "ar")
        self.assertEqual(account("BS", "ifrs-full_TradeAndOtherCurrentPayables", "매입채무 및 기타채무"), "apOther")
        self.assertIsNone(account("BS", "ifrs-full_NoncurrentPayables", "매입채무"))

    def test_cash_flow_and_balances(self):
        self.assertEqual(split_quarter({"ar": 30, "cfo": -3, "cfi": 43}, {"ar": 12, "cfo": 10}, 4),
                         {"ar": 30, "cfo": -13})
        self.assertEqual(split_quarter({"op": 35, "single_op": 12}, {}, 2), {"op": 12})

    def test_revised_comparative(self):
        header = [""] * 12 + ["당기 3분기 3개월", "당기 3분기 누적", "전기 3분기 3개월", "전기 3분기 누적"]
        universe = {"000001": {"month": 12, "basis": "CFS", "rows": defaultdict(dict)}}
        for year in (2025, 2026):
            row = ["손익계산서 연결", "[000001]"] + [""] * 5 + [f"{year}-09-30", "", "KRW",
                  "ifrs-full_Revenue", "매출액", "450", "1,200", "390", "900"]
            collect(header, [row], "PL", year, 3, universe)
        data = universe["000001"]["rows"]
        self.assertEqual(data[2025 * 4 + 3]["sales"], 900)
        self.assertEqual(data[2026 * 4 + 3]["sales"], 1200)
