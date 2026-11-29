import unittest
import json
import gzip
from pathlib import Path
from datetime import date
from io import BytesIO
from zipfile import ZipFile

from crawler_valuation_documents import FinancialTables,document_evidence
from financial_engine.document_financials import primary_table_facts,basis_of,column_dates
from financial_engine.original_valuation import reporting_due,reconstruct_income,bridge_preconsolidation,statement_groups,original_metric


def accounts(n):
    return dict(net_income=n,owners_net_income=n,continuing_net_income=n,discontinued_net_income=0)


class OriginalValuationTests(unittest.TestCase):
    def test_six_month_fiscal_reports_are_combined_with_the_two_actual_quarters(self):
        groups={}
        for a,b,n in [('2025-07-01','2025-09-30',3),('2025-07-01','2025-12-31',8),
                      ('2026-01-01','2026-06-30',10),('2026-07-01','2026-09-30',4)]:
            groups[(a,b)]={'accounts':accounts(n),'latest_receipt':'20261116000001'}
        path=reconstruct_income(groups,'2025-10-01','2026-09-30')
        self.assertEqual(sum(sign*g['accounts']['net_income'] for sign,_,g in path),19)
        self.assertIsNone(reconstruct_income({k:v for k,v in groups.items() if k[0]!='2026-01-01'},'2025-10-01','2026-09-30'))

    def test_quarterly_annual_filings_have_annual_submission_deadlines(self):
        filings=[{'report_nm':f'사업보고서 ({stamp})'} for stamp in ['2025.09','2025.12','2026.03','2026.06']]
        end,schedule=reporting_due(filings,date(2026,11,29),True)
        self.assertEqual(end,'2026-06-30')
        self.assertEqual(schedule[9],90)
        self.assertEqual(reporting_due(filings,date(2026,12,29),True)[0],'2026-09-30')

    def test_initial_consolidated_deadline_uses_sixty_days_and_weekends(self):
        filings=[{'report_nm':f'분기보고서 ({stamp})'} for stamp in ['2025.09','2026.03','2026.09']]
        self.assertEqual(reporting_due(filings,date(2026,11,29),interim_days=60)[0],'2026-06-30')
        self.assertEqual(reporting_due(filings,date(2026,11,30),interim_days=60)[0],'2026-09-30')

    def test_erroneous_zero_owner_aggregate_can_be_repaired_by_complete_components(self):
        def fact(field,value,dim=False):
            return {'basis':'CFS','currency':'KRW','period_start':'2025-01-01','period_end':'2025-12-31',
                'field':field,'value':value,'concept':'ifrs-full_ProfitLoss','match':'dimension' if dim else 'id',
                'dimensions':[['ComponentsOfEquityAxis','RetainedEarningsMember']] if dim else [],'context_id':field,'decimals':'0'}
        facts=[fact('net_income',-100000000),fact('owners_net_income',0,True),fact('noncontrolling_net_income',0,True),
            fact('_component_income_RetainedEarningsMember',-100000000,True),fact('_component_income_IssuedCapitalMember',0,True)]
        filing={'rcept_no':'20260301000001','dart_url':'source','facts':facts}
        groups,_=statement_groups([filing],'CFS')
        self.assertEqual(groups[('2025-01-01','2025-12-31')]['accounts']['owners_net_income'],-100000000)
        groups,_=statement_groups([{**filing,'facts':[*facts,fact('_unhandled_income_UnknownMember',5,True)]}],'CFS')
        self.assertEqual(groups[('2025-01-01','2025-12-31')]['accounts']['owners_net_income'],0)

    def test_preconsolidation_bridge_requires_an_explicit_original_statement(self):
        facts=[{'basis':'OFS','currency':'KRW','period_start':None,'period_end':'2025-09-30','field':k,'value':v,
            'concept':'ifrs-full_'+k,'match':'id','dimensions':[],'context_id':k} for k,v in [('assets',100),('equity',60),('liabilities',40)]]
        filing={'rcept_no':'20251113000001','report_nm':'분기보고서 (2025.09)','dart_url':'source','facts':facts}
        original={(None,'2025-09-30'):{'accounts':{'equity':60},'evidence':{},'latest_receipt':'20261113000001'}}
        bridge_preconsolidation(original,[filing],{'filings':[]})
        self.assertNotIn('assets',original[(None,'2025-09-30')]['accounts'])
        docs={'filings':[{'receipt':filing['rcept_no'],'dart_url':'source','consolidation_excerpts':['연결대상 종속기업이 없습니다. 2. 연결재무제표 - 해당사항 없음']}]}
        bridge_preconsolidation(original,[filing],docs)
        self.assertEqual(original[(None,'2025-09-30')]['accounts']['assets'],100)
        bad={(None,'2025-09-30'):{'accounts':{'equity':61},'evidence':{},'latest_receipt':'20261113000001'}}
        bridge_preconsolidation(bad,[filing],docs)
        self.assertNotIn('assets',bad[(None,'2025-09-30')]['accounts'])

    def test_separate_financial_heading_overrides_prior_consolidated_context(self):
        table={'titles':['2. 연결재무제표','3. 연결재무제표 주석','4. 재무제표'],
            'context':'앞 표는 연결재무제표. 4. 재무제표 (단위: 원)'}
        self.assertEqual(basis_of(table),'OFS')

    def test_audit_attachment_and_split_amount_columns_are_preserved(self):
        body='''<DOCUMENT><TITLE>(첨부)연 결 재 무 제 표</TITLE>
        <P>연 결 재 무 상 태 표</P><P>2025년 12월 31일 현재 2024년 12월 31일 현재 (단위: 원)</P>
        <TABLE><TR><TH>과목</TH><TH>주석</TH><TH COLSPAN="2">제 2 기말</TH><TH COLSPAN="2">제 1 기말</TH></TR>
        <TR><TD>자산총계</TD><TD></TD><TD></TD><TD>100</TD><TD></TD><TD>90</TD></TR>
        <TR><TD>부채총계</TD><TD></TD><TD></TD><TD>40</TD><TD></TD><TD>30</TD></TR>
        <TR><TD>자본총계</TD><TD></TD><TD></TD><TD>60</TD><TD></TD><TD>60</TD></TR></TABLE></DOCUMENT>'''
        archive=BytesIO()
        with ZipFile(archive,'w') as z:z.writestr('20260401000001_00761.xml',body)
        doc=document_evidence(archive.getvalue(),'20260401000001')
        self.assertEqual(doc['status'],'000')
        table=doc['tables'][0]
        self.assertEqual(table['rows'][0][2],table['rows'][0][3])
        facts=primary_table_facts(table,receipt='20260401000001',url='source',basis_hint='CFS')
        self.assertIn(('assets','2025-12-31',100),[(f['field'],f['period_end'],f['value']) for f in facts])

    def test_summary_header_years_take_precedence_over_unrelated_context_dates(self):
        table={'rows':[['과목','2025년','2024년']], 'context':'회사 설립 2020.01.01 이전 계약 2023.02.01'}
        self.assertEqual(column_dates(table,3),{1:'2025-12-31',2:'2024-12-31'})

    def test_month_end_headers_distinguish_two_fiscal_periods_in_the_same_year(self):
        table={'rows':[['구분','당기말(2026년 06월말)','제12기(2025년 12월말)','제11기(2025년 6월말)']], 'context':''}
        self.assertEqual(column_dates(table,4),{1:'2026-06-30',2:'2025-12-31',3:'2025-06-30'})

    def test_inconsistent_primary_balance_sheet_is_not_imported(self):
        table={'index':0,'titles':['1. 요약재무정보'],'context':'가. 요약연결재무정보 (단위: 천원)',
            'rows':[['과목','2025년','2024년'],['자산총계','100','90'],['부채총계','40','30'],['자본총계','80','80']]}
        self.assertEqual(primary_table_facts(table,receipt='20260301000001',url='source'),[])


    def test_typed_dart_cells_and_row_spans_preserve_physical_columns(self):
        parser=FinancialTables()
        parser.feed('<TABLE><TR><TH ROWSPAN="2">과목</TH><TH COLSPAN="2">당기</TH></TR><TR><TH>주석</TH><TH>금액</TH></TR><TR><TD>자산총계</TD><TU>1</TU><TE>100</TE></TR></TABLE>')
        self.assertEqual(parser.tables[0]['rows'],[['과목','당기','당기'],['과목','주석','금액'],['자산총계','1','100']])

    def test_separate_caption_in_paragraph_overrides_stale_title_tags(self):
        table={'titles':['2-3. 연결 자본변동표','3. 연결재무제표 주석'], 'context':'4-3. 자본변동표 제32기'}
        self.assertEqual(basis_of(table),'OFS')

    def test_declared_discontinued_fact_does_not_change_other_intervals(self):
        def f(field,start,end,value):
            return dict(basis='CFS',currency='KRW',period_start=start,period_end=end,field=field,value=value,
                concept='ifrs-full_'+field,match='id',dimensions=[],context_id=field)
        facts=[f('net_income','2026-01-01','2026-09-30',100), f('owners_net_income','2026-01-01','2026-09-30',100),
            f('discontinued_net_income','2025-01-01','2025-09-30',0)]
        groups,_=statement_groups([dict(rcept_no='20261116000001',dart_url='source',facts=facts)],'CFS')
        self.assertEqual(groups[('2026-01-01','2026-09-30')]['accounts']['discontinued_net_income'],0)

    def test_later_total_only_summary_preserves_the_actual_discontinued_breakdown(self):
        def f(field,value):
            return dict(basis='CFS',currency='KRW',period_start='2025-01-01',period_end='2025-12-31',field=field,
                value=value,concept='ifrs-full_'+field,match='id',dimensions=[],context_id=field)
        annual=dict(rcept_no='20260320000001',dart_url='annual',facts=[f('net_income',100),f('owners_net_income',100),f('discontinued_net_income',-20)])
        summary=dict(rcept_no='20261116000001',dart_url='quarterly',facts=[f('net_income',100)])
        groups,_=statement_groups([annual,summary],'CFS')
        values=groups[('2025-01-01','2025-12-31')]['accounts']
        self.assertEqual(values['discontinued_net_income'],-20)
        self.assertEqual(values['continuing_net_income'],120)

    def test_minority_profit_is_never_an_owner_eps_fact(self):
        from build_original_supplements import eps_owner_facts
        table=dict(index=0,basis_hint='CFS',context='(단위: 원)',rows=[['비지배지분 당기순손익','10'],['주당이익','1']])
        filing=dict(report_nm='사업보고서 (2025.12)',receipt='20260320000001',dart_url='source')
        self.assertEqual(eps_owner_facts(table,filing,{('2025-01-01','2025-12-31'):{}}),[])

    def test_unpublished_future_financial_forecasts_are_excluded(self):
        fact=dict(basis='OFS',currency='KRW',period_start='2026-01-01',period_end='2026-12-31',field='net_income',value=100,
                concept='ifrs-full_ProfitLoss',match='id',dimensions=[],context_id='forecast')
        groups,_=statement_groups([dict(rcept_no='20261001000001',dart_url='source',facts=[fact])],'OFS')
        self.assertEqual(groups,{})

    def test_real_originals_restore_profit_without_turning_losses_eligible(self):
        expected={'082740':(True,37.0502),'462870':(True,12.4838),'417860':(True,47.3303),
            '466100':(False,None),'487580':(True,20.9329),'096630':(True,16.3626),'234080':(True,12.7911),
            '0091W0':(True,2.0195),'0096B0':(True,2.7071)}
        for ticker,(eligible,roe) in expected.items():
            with self.subTest(ticker=ticker):
                def load(folder):return json.loads(gzip.decompress(Path(f'data/{folder}/{ticker}.json.gz').read_bytes()))
                metric=original_metric(load('valuation_original_facts'),date(2026,11,29),documents=load('valuation_original_documents'),supplements=load('valuation_original_supplements'))
                self.assertEqual(metric['eligible'],eligible)
                self.assertNotIn('missing_income',metric['quality_reasons'])
                if roe is not None:self.assertEqual(metric['roe_pct'],roe)
                if ticker=='466100':self.assertIn('owners_loss',metric['quality_reasons'])

    def test_balance_dates_are_not_replaced_by_dates_inside_balance_notes(self):
        table={'index':0,'titles':['2-1. 연결 재무상태표'],'statement_scope':'BS',
            'context':'연결 재무상태표 2025.09.30 현재 2024.12.31 현재 (단위: 원)',
            'rows':[['과목','제 2 기말','제 1 기말'],['자산총계','110','100'],['부채총계','40','40'],['자본총계','70','60'],
                ['참고','2025.09.30 ~ 2025.09.30','2024.12.31 ~ 2024.12.31']]}
        facts=primary_table_facts(table,receipt='20251114000001',url='source')
        self.assertIn(('assets','2024-12-31',100),[(f['field'],f['period_end'],f['value']) for f in facts])


if __name__=='__main__':unittest.main()
