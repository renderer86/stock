import csv
import io
import unittest

from crawler_apt_trades import records, retain_history


class ApartmentTests(unittest.TestCase):
    def test_cancelled_sales_and_broker_flag(self):
        stream = io.StringIO()
        writer = csv.writer(stream)
        header = [""] * 18
        header[0], header[5], header[9] = "NO", "단지명", "거래금액(만원)"
        writer.writerow(header)
        sale = ["1", "서울특별시 가구 나동", "12", "", "", "테스트", "84.9", "202612",
                "3", "12,345", "", "5", "", "", "2001", "", "-", "직거래"]
        writer.writerow(sale)
        sale[16] = "26.12.07"
        writer.writerow(sale)
        stream.seek(0)
        self.assertEqual([r[2] for r in records(stream, "1")], [[20261203, 0, 84.9, "5", 12345, 0, 1]])

    def test_only_expired_days_are_added_once(self):
        before = dict(end="2026-12-29", complexes=[["서울특별시 가구 나동", "12", "단지", "2001", "uid"]],
                      trades=[[0, 20260930, 0, 84.2, "1", 70000, 0, 1],
                              [0, 20260930, 1, 84.3, "2", 40000, 0, 2],
                              [0, 20260930, 2, 84.9, "3", 5000, 90, 3],
                              [0, 20261001, 0, 84.9, "4", 71000, 0, 0]])
        today = dict(start="2026-10-01", end="2026-12-30", trades=before["trades"][-1:])
        retain_history(before, today)
        retain_history(today, today)
        self.assertEqual(today["rollup"]["uid"], [[202609, 84, 0, 0, 1, 40000, 1, 5000, 90]])

    def test_invalid_date_window(self):
        with self.assertRaises(ValueError):
            retain_history({"end": "2026-09-28"}, {"start": "2026-10-01", "end": "2026-12-30"})
