import unittest

from build_market_history import merge_disclosure, split_quarter
from crawler_market_history_notes import needs_document, period_base
from market_history_notes import parse_document, parse_xbrl, validated, XBRL, XBRLDI, BASIS, REPORTED
from market_history_segments import build_segments, matched_segments, segment_pairs


def instance():
    def ctx(key, period, member="ConsolidatedMember", extra=""):
        return f"""<context id="{key}"><entity><identifier>00000001</identifier><segment>
          <d:explicitMember dimension="{BASIS[0]}">{member}</d:explicitMember>{extra}
          </segment></entity><period>{period}</period></context>"""
    def fact(tag, context, value):
        return f'<{tag} contextRef="{context}" unitRef="won">{value}</{tag}>'
    day = "<instant>2026-09-30</instant>"
    gross = f'<d:explicitMember dimension="{REPORTED[0]}">GrossCarryingAmountMember</d:explicitMember>'
    xml = [
        f'<xbrl xmlns="{XBRL}" xmlns:d="{XBRLDI}"><unit id="won"><measure>iso4217:KRW</measure></unit>',
        ctx("end", day), ctx("other", day, "SeparateMember"), ctx("gross", day, extra=gross),
        ctx("ytd", "<startDate>2026-01-01</startDate><endDate>2026-09-30</endDate>"),
        ctx("three", "<startDate>2026-07-01</startDate><endDate>2026-09-30</endDate>"),
        fact("CurrentTradeReceivables", "end", 73), fact("CurrentTradeReceivables", "gross", 95),
        fact("CurrentTradeReceivables", "other", 18),
        fact("ShortTermTradePayables", "end", 900),
        fact("TradeAndOtherCurrentPayablesToTradeSuppliers", "end", 24),
        fact("EmployeeBenefitsExpense", "ytd", 99), fact("EmployeeBenefitsExpense", "three", 29),
        fact("SalariesWages", "ytd", 12), "</xbrl>"]
    return "".join(xml)


class NoteTests(unittest.TestCase):
    def test_annual_history_and_document_fallback(self):
        annual = {"ar": 33, "ap": 23, "sales": 125}
        item = {"annual": {"2018": annual}, "quarters": {}}
        self.assertEqual(period_base(item, "2018Q4"), annual)
        self.assertIsNone(period_base(item, "2018Q3"))
        self.assertTrue(needs_document({"sga": {"wages": 12}}, annual))
        self.assertFalse(needs_document({"x": {"wages": 55}}, annual))

    def test_salary_component_and_sga_have_different_scope(self):
        xml = instance().replace("EmployeeBenefitsExpense", "WagesAndSalaries")
        row, _, sga = parse_xbrl(xml, "00000001", "CFS", "2026Q3")
        self.assertEqual((row["wages"], sga["wages"]), (99, 12))
        for tag, expected in [("EmployeeBenefitsExpense", 150), ("WagesAndSalaries", None),
                              ("EmployeeBenefits", 99)]:
            extra = f'<{tag} contextRef="ytd" unitRef="won">150</{tag}>'
            amended = xml.replace("</xbrl>", extra + "</xbrl>")
            row, _, _ = parse_xbrl(amended, "00000001", "CFS", "2026Q3")
            self.assertEqual(row.get("wages"), expected)

    def test_note_wages_use_cumulative_column_and_keep_scopes_separate(self):
        xml = """<SECTION-2><TITLE>3. 연결재무제표 주석</TITLE>
        <P>판매비와관리비 (단위:천원)</P>
        <TABLE><TR><TH>구분</TH><TH>당분기</TH><TH>전분기</TH></TR>
        <TR><TH>3개월</TH><TH>누적</TH></TR><TR><TD>급여</TD><TD>8</TD><TD>24</TD></TR></TABLE>
        <P>비용의 성격별 분류 (단위:천원)</P>
        <TABLE><TR><TH>구분</TH><TH>당분기</TH><TH>전분기</TH></TR>
        <TR><TH>3개월</TH><TH>누적</TH></TR><TR><TD>직원급여</TD><TD>18</TD><TD>60</TD></TR>
        <TR><TD>복리후생비</TD><TD>7</TD><TD>20</TD></TR></TABLE></SECTION-2>"""
        self.assertEqual(parse_document(xml, "CFS", "2026Q3", {}), ({"wages": 60000}, {"wages": 24000}))

    def test_xbrl_scope_and_dimensions(self):
        xml = instance()
        row, _, sga = parse_xbrl(xml, "00000001", "CFS", "2026Q3")
        self.assertEqual(row, {"ar": 73, "ap": 24, "wages": 99})
        self.assertEqual(sga, {"wages": 12})
        self.assertEqual(parse_xbrl(xml, "00000001", "OFS", "2026Q3")[0], {"ar": 18})
        self.assertFalse(parse_xbrl(xml, "00000002", "CFS", "2026Q3")[0])
        self.assertFalse(parse_xbrl(xml, "00000001", "CFS", "2026Q2")[0])
        self.assertFalse(validated({"ap": 10000000}, {"apOther": 2000000}))

    def test_original_notes(self):
        xml = """<SECTION-2><TITLE>3. 연결재무제표 주석</TITLE><P>(단위: 천원)</P>
        <TABLE><TR><TH>구 분</TH><TH>당분기말</TH><TH>전기말</TH></TR>
        <TR><TD>매출채권</TD><TD>100</TD><TD>80</TD></TR>
        <TR><TD>대손충당금</TD><TD>(9)</TD><TD>(8)</TD></TR>
        <TR><TD>미수금</TD><TD>7</TD><TD>6</TD></TR></TABLE>
        <P>당기 (단위 : 백만원)</P><TABLE><TR><TH>구분</TH><TH>공시금액</TH></TR>
        <TR><TD>매입채무</TD><TD>3</TD></TR><TR><TD>미지급금</TD><TD>45</TD></TR></TABLE>
        </SECTION-2>"""
        self.assertEqual(parse_document(xml, "CFS", "2026Q3", {})[0], {"ar": 91000, "ap": 3000000})
        self.assertEqual(parse_document(xml, "OFS", "2026Q3", {})[0], {})
        self.assertNotIn("ap", parse_document(xml.replace("당기 ", "전기 "), "CFS", "2026Q3", {})[0])
        self.assertNotIn("ar", parse_document(xml.replace("대손충당금", "미수금"), "CFS", "2026Q3", {})[0])

    def test_merge_and_flow(self):
        row = {"ar": 5, "sales": 500}
        meta = {"corp":"00000001", "basis":"CFS", "month":12, "rows":{8107:row}}
        r = {"receipt":"20261110000000", "corp":"00000001", "basis":"OFS",
             "x":{"ar":100, "fee":90}, "sga":{"fee":43}, "doc":{"ap":12}}
        merge_disclosure(meta, "2026Q3", r)
        self.assertNotIn("ap", row)
        merge_disclosure(meta, "2026Q3", {**r, "basis":"CFS"})
        self.assertEqual(row["ar"], 5)
        self.assertEqual(row["ap"], 12)
        self.assertEqual(split_quarter(row, {"fee":55}, 3), {"ar":5,"ap":12,"fee":35})

    def test_do_not_substitute_a_disputed_trade_balance(self):
        row = {"apOther":900000000, "sales":3000000000}
        meta = {"corp":"00000001", "basis":"CFS", "month":12, "rows":{8107:row}}
        merge_disclosure(meta, "2026Q3", {"receipt":"20261110000000", "corp":"00000001",
                         "basis":"CFS", "x":{"ap":30000000}, "doc":{"ap":70000000}})
        self.assertNotIn("ap",row)

    def test_segments_skip_missing_periods_and_reconcile(self):
        item = {"sales":100, "inv":42, "salesUnit":1, "invUnit":1, "parts":{"부품":[75,20,9]}}
        self.assertFalse(matched_segments(item, {"sales":105,"inv":42}))
        result = build_segments({8107:item}, {8107:{"sales":100,"inv":42}}, 2022)
        self.assertEqual(result["부품"]["quarters"]["2026Q3"], {"inv":20, "salesYtd":75})

    def test_multi_product_segment_uses_the_full_division(self):
        def table(rows):
            return "<P>단위:백만원</P><TABLE>" + "".join(
                "<TR>" + "".join(f"<TD>{cell}</TD>" for cell in row) + "</TR>" for row in rows
            ) + "</TABLE>"
        inventory = "<P>사업부문별 재고자산</P>" + table([
            ["사업부문","계정과목","당기","전기"], ["정유부문","제품","9","1"], ["소계","9","1"],
            ["윤활부문","상품","4","3"], ["소계","4","3"], ["합계","상품","13","4"], ["합계","13","4"]])
        products = table([
            ["사업부문","매출유형","품목","제3기","제2기"], ["정유부문","제품","LPG","수출","3","2"],
            ["합계","3","2"], ["윤활부문","제품","윤활유","수출","12","9"],
            ["합계","12","9"], ["합계","100","90"]]).replace("<TD>정유부문", '<TD ROWSPAN="9">정유부문')
        summary = table([
            ["부문","구분","제3기","제2기"], ["정유부문","매출액","88","81"],
            ["부문간내부매출액","10","8"], ["영업손익","8","7"], ["윤활부문","매출액","12","9"],
            ["영업손익","2","1"], ["총계","매출액","100","90"]])
        self.assertFalse(segment_pairs(products + inventory))
        self.assertEqual(segment_pairs(products + summary + inventory)["parts"]["정유"],
                         [88000000, 9000000, 8000000])


if __name__ == "__main__":
    unittest.main()
