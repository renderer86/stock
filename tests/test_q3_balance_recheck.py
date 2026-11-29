import gzip
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch,Mock
import os

from crawler_valuation_prospectuses import collect
from financial_engine.document_financials import column_dates,primary_table_facts
from financial_engine.original_valuation import statement_groups
from financial_engine.parent_balances import checked_parent_balances


class Q3BalanceRecheckTests(unittest.TestCase):
    def test_partial_date_header_keeps_current_quarter_and_incorporation_distinct(self):
        table={'index':0,'titles':['4. 재무제표'],'statement_scope':'BS',
            'context':'분 기 재 무 상 태 표 제1(당)기 3분기말 2025년 9월 30일 현재 (단위: 원)',
            'rows':[['과목','주석','제1(당)기 3분기말','제1(당)기 3분기말','설립일(2025년 5월 9일)','설립일(2025년 5월 9일)'],
                ['자산총계','','','100','','50'],['부채총계','','','40','','10'],['자본총계','','','60','','40']]}
        self.assertEqual(column_dates(table,6),{2:'2025-09-30',3:'2025-09-30',4:'2025-05-09',5:'2025-05-09'})
        facts=primary_table_facts(table,receipt='20251027000001',url='source')
        self.assertIn(('assets','2025-09-30',100),[(f['field'],f['period_end'],f['value']) for f in facts])

    def test_merger_prospectuses_are_searched_and_every_version_can_be_checked(self):
        listing={'status':'000','list':[{'rcept_no':r,'rcept_dt':r[:8],'report_nm':n} for r,n in [
            ('20260331000001','[기재정정]증권신고서(합병)'),('20260312000001','증권신고서(합병)'),
            ('20260303000001','투자설명서')]]}
        response=Mock();response.json.return_value=listing;response.content=b'PKdummy'
        session=Mock();session.get.return_value=response
        previous=Path.cwd()
        with tempfile.TemporaryDirectory() as temp,patch('crawler_valuation_prospectuses.requests.Session',return_value=session),\
                patch('crawler_valuation_prospectuses.document_evidence',return_value={'status':'000','tables':[]}):
            try:
                os.chdir(temp);result=collect('000001','corp','test-key',as_of='2026-11-29',all_versions=True)
                self.assertEqual(result[2],3)
                params=session.get.call_args_list[0].kwargs['params']
                self.assertEqual(params['pblntf_ty'],'C')
                self.assertNotIn('pblntf_detail_ty',params)
            finally:os.chdir(previous)

    def load(self,folder,ticker):
        return json.loads(gzip.decompress(Path(f'data/{folder}/{ticker}.json.gz').read_bytes()))

    def test_parent_note_restores_only_a_subsidiary_with_two_matching_issuer_anchors(self):
        issuer=self.load('valuation_original_facts','0015M0')
        known=statement_groups(issuer['filings'],'OFS')[0]
        parent=self.load('valuation_original_parent_balances','0015M0')
        facts,checks=checked_parent_balances(parent,known)
        self.assertEqual({f['field']:f['value'] for f in facts},{'assets':169411309000,'liabilities':72771529000})
        self.assertEqual(checks[0]['status'],'verified')
        self.assertLess(abs(checks[0]['differences_krw']['equity']),1000)
        self.assertLess(abs(checks[0]['differences_krw']['net_income']),1000)
        bad={k:{**v,'accounts':dict(v['accounts'])} for k,v in known.items()}
        bad[(None,'2025-09-30')]['accounts']['equity']+=1000000
        self.assertFalse(checked_parent_balances(parent,bad)[0])

    def test_parent_note_with_incompatible_equity_is_rejected(self):
        issuer=self.load('valuation_original_facts','488900')
        known=statement_groups(issuer['filings'],'OFS')[0]
        facts,checks=checked_parent_balances(self.load('valuation_original_parent_balances','488900'),known)
        self.assertEqual(facts,[])
        self.assertTrue(any(c['status']=='issuer_anchors_disagree_or_missing' for c in checks))


if __name__=='__main__':unittest.main()
