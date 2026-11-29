import copy
import gzip
import json
from datetime import date
from pathlib import Path
import unittest

from financial_engine.basis_adjustments import checked_revaluation_balances
from financial_engine.original_valuation import original_metric,statement_groups


def load(folder):
    return json.loads(gzip.decompress(Path(f'data/{folder}/488900.json.gz').read_bytes()))


class BasisAdjustmentTests(unittest.TestCase):
    def setUp(self):
        self.issuer=load('valuation_original_facts')
        self.proof=load('valuation_original_basis_adjustments')
        self.known=statement_groups(self.issuer['filings'],'OFS')[0]

    def test_original_cells_reconcile_both_references_and_the_quarter(self):
        facts,checks=checked_revaluation_balances(self.proof,self.known)
        self.assertEqual({f['field']:f['value'] for f in facts},{'assets':91177132960,'liabilities':63343085109})
        self.assertEqual(checks[0]['status'],'verified')
        self.assertEqual(checks[0]['gross_revaluation_krw'],20497177960)
        self.assertEqual(checks[0]['net_revaluation_krw'],15762329851)
        self.assertEqual(checks[0]['deferred_tax_krw'],4734848109)
        self.assertTrue(all(f['receipt']=='20261113000559' for f in facts))
        for f in facts:
            self.assertEqual(f['value'],sum(c['coefficient']*(int(c['cell'].replace(',','').replace('(','-').replace(')','')))*c['scale'] for c in f['document_evidence']['components']))

    def test_unexplained_equity_or_income_and_missing_policy_are_rejected(self):
        for key,field in [((None,'2025-09-30'),'equity'),(('2025-01-01','2025-09-30'),'net_income')]:
            known=copy.deepcopy(self.known);known[key]['accounts'][field]+=1000000
            self.assertFalse(checked_revaluation_balances(self.proof,known)[0])
        proof=copy.deepcopy(self.proof)
        for f in proof['filings']:f['policy_excerpts']=[]
        self.assertEqual(checked_revaluation_balances(proof,self.known)[1][0]['reason'],'missing_explicit_exclusion_policy')

    def test_nonzero_land_movement_and_incomplete_movement_columns_are_rejected(self):
        proof=copy.deepcopy(self.proof);e=proof['recipe']['quarter_land']['cells'][1]
        doc=next(d for d in proof['filings'] if d['receipt']==e['receipt'])
        table=next(t for t in doc['tables'] if t['index']==e['table_index'])
        table['rows'][e['row']][e['column']]='1';e['cell']='1'
        self.assertEqual(checked_revaluation_balances(proof,self.known)[1][0]['reason'],'land_movements_prevent_bridge')
        proof=copy.deepcopy(self.proof);proof['recipe']['annual_land']['cells'].pop(1)
        self.assertEqual(checked_revaluation_balances(proof,self.known)[1][0]['reason'],'incomplete_land_movements')

    def test_changed_source_cell_or_reference_date_is_rejected(self):
        proof=copy.deepcopy(self.proof);proof['recipe']['parent']['cells']['assets']['cell']='1'
        self.assertEqual(checked_revaluation_balances(proof,self.known)[1][0]['reason'],'source_cell_changed')
        proof=copy.deepcopy(self.proof);proof['recipe']['references'][1]['issuer']['period_end']='2025-06-30'
        self.assertEqual(checked_revaluation_balances(proof,self.known)[1][0]['reason'],'references_do_not_bracket_quarter')

    def test_supplement_is_unavailable_before_all_supporting_disclosures(self):
        facts,_=checked_revaluation_balances(self.proof,self.known)
        supplement={'filings':[{'rcept_no':'20261201000001','rcept_dt':'20261201','report_nm':'분기보고서 (2026.09)',
            'dart_url':'proof','archive_sha256':'proof','facts':facts,'xbrl_status':'000'}]}
        result=original_metric(self.issuer,date(2026,11,29),supplements=supplement)
        self.assertIsNone(result['start_assets'])
        supplement['filings'][0]['rcept_dt']='20261129'
        result=original_metric(self.issuer,date(2026,11,29),supplements=supplement)
        self.assertEqual(result['start_assets'],91177132960)


if __name__=='__main__':unittest.main()
