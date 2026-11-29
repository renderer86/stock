"""Use a named subsidiary's dated note only after two issuer cross-checks."""
import re
import unicodedata

from crawler_dart_financial_details import parse_amount
from financial_engine.document_financials import norm,scale_of
from financial_engine.original_valuation import filing_end


def entity_name(value):
    value=unicodedata.normalize('NFKC',value)
    value=re.sub(r'주식회사|\(주\)|\(\*\d+\)','',value)
    return norm(value)


def checked_parent_balances(payload,known):
    facts=[];checks=[]
    if payload.get('subject_basis')!='OFS':return facts,[{'status':'unsupported_subject_basis'}]
    labels={'자산':'assets','자산총계':'assets','부채':'liabilities','부채총계':'liabilities','자본':'equity','자본총계':'equity',
        '분기순손익':'net_income','분기순이익':'net_income','당기순손익':'net_income','당기순이익':'net_income'}
    for filing in payload['filings']:
        end=filing_end(filing)
        if end!=payload['required_period_end']:continue
        for table in filing['tables']:
            scale=scale_of(table)
            if not scale:continue
            captions=re.findall(r'[<(]\s*(당분기|당반기|당기|전기|전분기|전반기)\s*[>)]',table.get('context',''))
            if not captions or not captions[-1].startswith('당'):continue
            if not any(word in table.get('context','') for word in ['요약재무정보','요약 재무정보','요약재무현황']):continue
            rows=table['rows'];subject=entity_name(payload['subject_name']);values={};cells={}
            def add(field,row,col):
                if len(rows[row])<=col:return
                value=parse_amount(rows[row][col])
                if value is None:return
                values[field]=value*scale
                cells[field]={'receipt':filing['receipt'],'url':filing['dart_url'],'xml_member':table['xml_member'],
                    'table_index':table['index'],'row':row,'column':col,'label':rows[row][0],'cell':rows[row][col],
                    'scale':scale,'subject_name':payload['subject_name'],'subject_corp_code':payload['corp_code'],
                    'reporting_corp_code':payload['parent_corp_code']}
            # Subsidiaries can be rows or columns. Match the complete entity name.
            for ri,row in enumerate(rows):
                if row and entity_name(row[0])==subject:
                    for ci,header in enumerate(rows[0]):
                        if norm(header) in labels:add(labels[norm(header)],ri,ci)
            for header in rows[:2]:
                for ci,name in enumerate(header):
                    if entity_name(name)!=subject:continue
                    for ri,row in enumerate(rows[1:],1):
                        for label in row[:2]:
                            if norm(label) in labels:add(labels[norm(label)],ri,ci)
            if not all(k in values for k in ['assets','liabilities','equity','net_income']):continue
            capital=known.get((None,end),{}).get('accounts',{})
            flows=known.get((end[:4]+'-01-01',end),{}).get('accounts',{})
            comparisons={'equity':capital.get('equity'),'net_income':flows.get('net_income')}
            differences={k:values[k]-v for k,v in comparisons.items() if v is not None}
            issue={'receipt':filing['receipt'],'table_index':table['index'],'period_end':end,'subject':payload['subject_name'],
                'reported_values':values,'issuer_values':comparisons,'differences_krw':differences,'rounding_unit_krw':scale}
            if len(differences)!=2 or any(abs(v)>scale for v in differences.values()):
                checks.append({**issue,'status':'issuer_anchors_disagree_or_missing'});continue
            if abs(values['assets']-values['liabilities']-values['equity'])>2*scale:
                checks.append({**issue,'status':'balance_identity_failed'});continue
            checks.append({**issue,'status':'verified'})
            for field in ['assets','liabilities']:
                facts.append({'basis':'OFS','period_start':None,'period_end':end,'field':field,'value':values[field],
                    'currency':'KRW','concept':'verified_parent_subsidiary_note','dimensions':[],'match':'document',
                    'decimals':str(-len(str(scale))+1),'context_id':f'parent_table_{table["index"]}',
                    'document_evidence':cells[field],'receipt':filing['receipt'],'anchor_validation':issue})
    return facts,checks
