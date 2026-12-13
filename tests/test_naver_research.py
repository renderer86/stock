from __future__ import annotations

import unittest
from datetime import date
from unittest.mock import patch

import crawler_naver_research as research


PDF = "https://stock.pstatic.net/stock-research/company/15/20261201_company_16721000.pdf"
TODAY = date(2026, 12, 13)


def report(nid, code="192820", published="2026-12-01"):
    return {
        "nid": str(nid), "itemCode": code, "writeDate": published,
        "title": "제목", "content": "<p>첫 줄<br>둘째 &amp; 셋째</p>",
        "brokerName": "대신증권", "goalPrice": "390000", "opinionText": "Buy",
        "opinionType": "buy",
    }


class NaverResearchTests(unittest.TestCase):
    def test_excerpt_and_optional_values(self):
        row = research.normalize_report(report(1))
        self.assertEqual(row["summary"], "첫 줄 둘째 & 셋째")
        self.assertEqual(row["target_price"], 390000)
        item = report(2, "5930")
        item.update(goalPrice="0", content="본문 " * 500, opinionText=None)
        row = research.normalize_report(item)
        self.assertEqual(row["code"], "005930")
        self.assertLessEqual(len(row["summary"]), 111)
        self.assertTrue(row["summary"].endswith("…"))
        self.assertIsNone(row["target_price"])
        self.assertEqual(row["opinion"], "없음")

    @patch("crawler_naver_research.fetch")
    def test_pdf_belongs_to_the_selected_report(self, fetch):
        item = report(98599)
        row = research.normalize_report(item)
        fetch.return_value = {**item, "attachUrl": PDF}
        self.assertEqual(research.fetch_pdf(None, row), PDF)
        for url in (None, "javascript:alert(1)", PDF.replace("stock.pstatic.net", "example.org")):
            fetch.return_value = {**item, "attachUrl": url}
            self.assertIsNone(research.fetch_pdf(None, row))
        fetch.return_value = {**item, "itemCode": "005930", "attachUrl": PDF}
        with self.assertRaises(ValueError):
            research.fetch_pdf(None, row)

    @patch("crawler_naver_research.fetch_pdf", return_value=PDF)
    @patch("crawler_naver_research.fetch")
    def test_paginated_sorted_and_deduplicated_before_detail_requests(self, fetch, pdf):
        fetch.side_effect = [
            {"items": [report(i) for i in range(1, 13)], "hasNext": True, "totalCount": 15},
            {"items": [report(12), report(13, "005930"), report(14, published="2026-11-20")],
             "hasNext": False},
        ]
        data = research.collect(None, {}, TODAY)
        self.assertEqual([call.kwargs["index"] for call in fetch.call_args_list], [0, 1])
        self.assertEqual([r["id"] for r in data["reports"]["192820"]],
                         [str(i) for i in range(12, 2, -1)])
        self.assertEqual(data["reports"]["005930"][0]["id"], "13")
        self.assertEqual(data["count"], 11)
        self.assertEqual(pdf.call_count, 11)

    @patch("crawler_naver_research.fetch_pdf", return_value=PDF)
    @patch("crawler_naver_research.fetch_reports")
    def test_incremental_refresh_reuses_links_and_retries_missing_ones(self, listing, pdf):
        old = [research.normalize_report(report(i, published=day)) for i, day in enumerate(
            ["2026-09-14", "2026-09-15", "2026-11-30", "2026-12-01"], start=1)]
        for row in old:
            row["pdf_url"] = PDF if row["id"] != "3" else None
        listed = [research.normalize_report(report(i, published=day)) for i, day in
                  [(3, "2026-11-30"), (4, "2026-12-01"), (5, "2026-12-11")]]
        listing.return_value = listed
        data = research.collect(None, {"reports": {"192820": old}}, TODAY)
        listing.assert_called_once_with(None, date(2026, 11, 30), TODAY)
        self.assertEqual([r["id"] for r in data["reports"]["192820"]], ["5", "4", "3", "2"])
        self.assertEqual([call.args[1]["id"] for call in pdf.call_args_list], ["5", "3"])

    @patch("crawler_naver_research.fetch", return_value={"items": [], "hasNext": False})
    def test_bad_listing_does_not_produce_an_empty_snapshot(self, _fetch):
        with self.assertRaises(ValueError):
            research.collect(None, {}, TODAY)


if __name__ == "__main__":
    unittest.main()
