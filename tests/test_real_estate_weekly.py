import unittest
from datetime import date, timedelta
from io import BytesIO

from crawler_real_estate_weekly import read_sheet, region_labels, year_change


class WeeklyHousingTest(unittest.TestCase):
    def test_compare_exact_52_weeks_even_when_survey_skips_holiday(self):
        today = date(2026, 12, 21)
        previous = today - timedelta(weeks=52)
        history = {previous: {"M": 100}, today: {"M": 108.86}}
        self.assertEqual(year_change(history, today, "M"), 8.86)
        self.assertIsNone(year_change(history, previous, "M"))
        self.assertIsNone(year_change(history, today, "B"))

    def test_districts_with_same_name_and_merged_headers(self):
        headers = {
            2: dict(B="전국", M="서울", Q="중", BH="경기", BN="성남", DP="인천", DQ="중"),
            3: dict(BQ="분당"),
            4: dict(B="Country", M="Seoul", Q="Jung-gu", BH="Gyeonggi",
                    BN="Seongnam-si", BQ="Bundang-gu", DP="Incheon", DQ="Jung-gu"),
        }
        labels = region_labels(headers)
        self.assertEqual(labels["Q"], "서울 중구")
        self.assertEqual(labels["DQ"], "인천 중구")
        self.assertEqual(labels["BQ"], "경기 성남 분당구")

    def test_zero_index_is_missing_but_zero_change_is_valid(self):
        xml = b"""<worksheet xmlns="urn:test"><sheetData>
          <row r="1"><c r="A1" t="s"><v>0</v></c></row>
          <row r="2"><c r="B2" t="s"><v>1</v></c><c r="M2" t="s"><v>2</v></c></row>
          <row r="3"/>
          <row r="4"><c r="B4"><v>Country</v></c><c r="M4"><v>Seoul</v></c></row>
          <row r="6"><c r="A6"><v>46377</v></c><c r="B6"><v>0</v></c>
            <c r="M6" t="s"><v>3</v></c></row>
        </sheetData></worksheet>"""
        for title, expected in [("매매지수", {}), ("매매변동률", {"B": 0})]:
            _, _, rows = read_sheet(BytesIO(xml), [title, "전국", "서울", ""])
            self.assertEqual(rows[date(2026, 12, 21)], expected)
