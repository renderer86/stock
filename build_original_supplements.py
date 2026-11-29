"""Extract independently checked financial table cells missing from XBRL tags."""
from collections import defaultdict
from datetime import date
import gzip
import json
from pathlib import Path
import re

from financial_engine.document_financials import primary_table_facts,sce_table_facts,basis_of,scale_of,norm
from financial_engine.original_valuation import statement_groups,filing_end
from crawler_dart_financial_details import parse_amount
from crawler_valuation_originals import write_gzip


def eps_owner_facts(table,filing,groups):
    basis=table.get('basis_hint') or basis_of(table);scale=scale_of(table)
    if not basis or not scale or '사업보고서' not in filing.get('report_nm',''):return []
    end=filing_end(filing)
    candidates=[a for a,b in groups if a and b==end]
    if not candidates:return []
    start=min(candidates);values={};evidence={}
    earnings_table=any(any(term in cell for term in ['가중평균','주당이익','주당손실','주당순']) for row in table['rows'] for cell in row)
    for row in table['rows']:
        if len(row)<2:continue
        label=norm(row[0]);owner=any(s in label for s in ['지배기업','지배주주','지배지분'])
        if '비지배' in label:continue
        if not owner or any(s in label for s in ['주당','포괄','자본']):continue
        if '순' not in label and (not earnings_table or label not in ['지배기업소유주지분','지배기업의소유주지분']):continue
        key='owners_continuing' if '계속영업' in label else 'owners_discontinued' if '중단영업' in label else 'owners_net_income'
        amount=parse_amount(row[1])
        if amount is None and row[1].strip()=='-' and key=='owners_discontinued':amount=0
        if amount is None:continue
        values[key]=amount*scale;evidence[key]={'receipt':filing.get('receipt',filing.get('rcept_no')),'url':filing['dart_url'],
            'table_index':table['index'],'column':1,'label':row[0],'cell':row[1],'scale':scale}
    if all(k in values for k in ['owners_continuing','owners_discontinued']):
        values['owners_net_income']=values['owners_continuing']+values['owners_discontinued']
        evidence['owners_net_income']={'components':[evidence['owners_continuing'],evidence['owners_discontinued']]}
    if 'owners_net_income' not in values:return []
    return [{'basis':basis,'period_start':start,'period_end':end,'field':'owners_net_income','value':values['owners_net_income'],
        'currency':'KRW','concept':'document_explicit_owner_profit','dimensions':[],'match':'document','decimals':str(-len(str(scale))+1),
        'context_id':f'table_{table["index"]}_owner','document_evidence':evidence['owners_net_income']}]


def main():
    counts=defaultdict(int)
    for path in Path('data/valuation_original_facts').glob('*.gz'):
        payload=json.loads(gzip.decompress(path.read_bytes()));ticker=payload['ticker']
        known={basis:statement_groups(payload['filings'],basis)[0] for basis in ['CFS','OFS']}
        supplements={}
        for folder in ['valuation_original_documents','valuation_original_prospectuses','valuation_original_external_audits']:
            docpath=Path('data')/folder/f'{ticker}.json.gz'
            if not docpath.exists():continue
            docs=json.loads(gzip.decompress(docpath.read_bytes()))
            for doc in docs['filings']:
                if doc.get('status')!='000':continue
                receipt=doc['receipt'];filing=supplements.setdefault(receipt,{'rcept_no':receipt,'receipt':receipt,'report_nm':doc['report_nm'],
                    'dart_url':doc['dart_url'],'rcept_dt':receipt[:8],'xbrl_status':'000','archive_sha256':doc['archive_sha256'],'facts':[]})
                for table in doc.get('tables',[]):
                    hint=table.get('basis_hint') or (('CFS' if '연결' in doc['report_nm'] else 'OFS') if folder=='valuation_original_external_audits' else None)
                    if not hint and not basis_of(table) and any(re.search(r'2[.]연결재무제표.{0,50}해당사항(?:이)?없',re.sub(r'\s','',text)) for text in doc.get('consolidation_excerpts',[])):
                        hint='OFS'
                    basis=hint or basis_of(table)
                    facts=primary_table_facts(table,receipt=receipt,url=doc['dart_url'],known_groups=known.get(basis),basis_hint=hint)
                    facts+=eps_owner_facts(table,doc,known.get(basis,{}))
                    for fact in facts:
                        if table.get('basis_hint'):
                            fact['match']='audit_document'
                            fact['document_evidence']['xml_member']=table['xml_member']
                        k=(fact['period_start'],fact['period_end']);old=known.get(basis,{}).get(k,{}).get('accounts',{}).get(fact['field'])
                        scale=10**(-int(fact['decimals']))
                        if old is not None and abs(old-fact['value'])<scale:
                            if fact['field'] not in ['net_income','owners_net_income','continuing_net_income','discontinued_net_income']:continue
                            fact['value']=old
                            fact['document_evidence']['corroborates_original_amount']=old
                        fact['source_ref']=f'{folder}/{ticker}.json.gz';filing['facts'].append(fact)
                for basis in ['CFS','OFS']:
                    original=next((f for f in payload['filings'] if f['rcept_no']==receipt),{})
                    stage=statement_groups([{**filing,'facts':[*original.get('facts',[]),*filing['facts']]}],basis)[0]
                    for table in doc.get('tables',[]):
                        extra=sce_table_facts(table,receipt=receipt,url=doc['dart_url'],known_groups=stage,
                            basis_hint=('CFS' if '연결' in doc['report_nm'] else 'OFS') if folder=='valuation_original_external_audits' else None)
                        for fact in extra:
                            fact['source_ref']=f'{folder}/{ticker}.json.gz';filing['facts'].append(fact)
                if filing['facts']:counts[folder]+=1
        parent_path=Path(f'data/valuation_original_parent_balances/{ticker}.json.gz')
        if parent_path.exists():
            from financial_engine.parent_balances import checked_parent_balances
            parents=json.loads(gzip.decompress(parent_path.read_bytes()))
            if parents['corp_code']==payload['corp_code']:
                extra,checks=checked_parent_balances(parents,known['OFS'])
                for fact in extra:
                    receipt=fact.pop('receipt');doc=next(f for f in parents['filings'] if f['receipt']==receipt)
                    filing=supplements.setdefault(receipt,{'rcept_no':receipt,'receipt':receipt,'report_nm':doc['report_nm'],
                        'dart_url':doc['dart_url'],'rcept_dt':receipt[:8],'xbrl_status':'000','archive_sha256':doc['archive_sha256'],
                        'reporting_corp_code':parents['parent_corp_code'],'facts':[]})
                    fact['source_ref']=f'valuation_original_parent_balances/{ticker}.json.gz';filing['facts'].append(fact)
                counts['verified_parent_facts']+=len(extra)
        bridge_path=Path(f'data/valuation_original_basis_adjustments/{ticker}.json.gz')
        if bridge_path.exists():
            from financial_engine.basis_adjustments import checked_revaluation_balances
            bridge=json.loads(gzip.decompress(bridge_path.read_bytes()))
            if bridge['corp_code']==payload['corp_code']:
                extra,checks=checked_revaluation_balances(bridge,known['OFS'])
                for fact in extra:
                    receipt=fact.pop('receipt');doc=next(f for f in bridge['filings'] if f['receipt']==receipt)
                    filing=supplements.setdefault(receipt,{'rcept_no':receipt,'receipt':receipt,'report_nm':doc['report_nm'],
                        'dart_url':doc['dart_url'],'rcept_dt':receipt[:8],'xbrl_status':'000','archive_sha256':doc['archive_sha256'],'facts':[]})
                    fact['source_ref']=f'valuation_original_basis_adjustments/{ticker}.json.gz';filing['facts'].append(fact)
                counts['verified_basis_adjustment_facts']+=len(extra)
        write_gzip(Path('data/valuation_original_supplements')/f'{ticker}.json.gz',{'ticker':ticker,'corp_code':payload['corp_code'],
            'filings':[v for v in supplements.values() if v['facts']]})
    print(dict(counts))


if __name__=='__main__':main()
