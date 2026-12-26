import unittest

from owner_earnings_notes import apply_annual_da, candidates, read_tables


class AnnualDATests(unittest.TestCase):
    def test_scope_and_period(self):
        doc = ('<DOCUMENT-NAME ACODE="11011"/><COMPANY-NAME AREGCIK="00012345"/>'
               '사업연도 2023.01.01부터 2023.12.31까지'
               '<SECTION-2><TITLE>3. 연결재무제표 주석</TITLE>영업활동현금흐름(단위:백만원)'
               '<TABLE><TR><TH>구분</TH><TH>당기</TH><TH>전기</TH></TR>'
               '<TR><TD>감가상각비</TD><TD>13,121,135</TD><TD>13,371,861</TD></TR>'
               '<TR><TD>무형자산상각비</TD><TD>552,541</TD><TD>779,609</TD></TR>'
               '</TABLE></SECTION-2>')
        self.assertEqual(read_tables(doc, "00012345", "OFS")[1], [])
        self.assertEqual(read_tables(doc, "00012346", "CFS")[1], [])
        dates, tables = read_tables(doc, "00012345", "CFS")
        self.assertEqual(dates, [2023, 1, 1, 2023, 12, 31])
        self.assertEqual([r["da"] for _, _, r in candidates(tables, 2023)],
                         [13673676000000, 14151470000000])

    def test_do_not_mix_tables(self):
        rows = [["구분", "당기", "전기"], ["감가상각비", "12", "8"]]
        tables = [("판매비와관리비(단위:천원)", rows + [["무형자산상각비", "3", "1"]], ""),
                  ("영업활동현금흐름(단위:천원)", rows + [["대손상각비", "7", "-"]], ""),
                  ("비용의성격별분류(단위:천원)", [rows[0], ["무형자산상각비", "5", "-"]], "")]
        self.assertEqual(list(candidates(tables, 2024)),
                         [(0, "cf", {"dep": 12000}), (1, "cf", {"dep": 8000})])

    def test_prior_period_total(self):
        table = ("영업활동현금흐름전기(단위:천원)",
                 [["", "공시금액"], ["감가상각비및무형자산상각비", "5,219"]], "")
        self.assertEqual(list(candidates([table], 2025)), [(1, "cf", {"da": 5219000})])

    def test_preserve_existing_data_and_skip_superseded_receipts(self):
        issuer = dict(corp="123", basis="CFS", month=12)
        item = dict(issuer, annual={"2024": {"net": 7}, "2025": {"da": 100}})
        annual = {y: dict(receipt="111", year=2025, da=9) for y in item["annual"]}
        extra = dict(issuer, annual=annual)
        index = {"2025Q4": {"123": "111"}}
        apply_annual_da(item, extra, {"2025Q4": {"123": "222"}})
        apply_annual_da(item, dict(extra, basis="OFS"), index)
        self.assertNotIn("daReports", item)
        apply_annual_da(item, extra, index)
        self.assertEqual(item["annual"], {"2024": {"net": 7, "da": 9}, "2025": {"da": 100}})
        self.assertEqual(item["daReports"], {"2024": "111"})
