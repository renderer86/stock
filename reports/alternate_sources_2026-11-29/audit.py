"""Reproduce the fixed 34-company alternate-source audit and financial checks."""
import csv
from collections import Counter,defaultdict
from datetime import date,timedelta
import gzip
import hashlib
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2];OUT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from crawler_dart_financial_details import parse_amount
from financial_engine.original_valuation import INCOME,CAPITAL,year_before,statement_groups
from financial_engine.basis_adjustments import checked_revaluation_balances
from financial_engine.document_financials import norm


def read(path):return json.loads(path.read_text(encoding='utf-8'))


def packed(folder,ticker):
    path=ROOT/'data'/folder/f'{ticker}.json.gz'
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else {'filings':[]}


def validate(metrics):
    eligible=intervals=cells=0;sources=set()
    for ticker,m in metrics.items():
        sources.update(m.get('sources',[]))
        if m.get('method')=='ttm_reconstructed' and m.get('income_inputs'):
            events=defaultdict(int)
            for item in m['income_inputs'].values():
                events[item['period_start']]+=item['coefficient']
                end=(date.fromisoformat(item['period_end'])+timedelta(days=1)).isoformat();events[end]-=item['coefficient']
            assert {d:n for d,n in events.items() if n}=={m['period_start']:1,(date.fromisoformat(m['period_end'])+timedelta(days=1)).isoformat():-1},ticker
            for field in INCOME:assert m[field]==sum(i['coefficient']*i[field] for i in m['income_inputs'].values()),(ticker,field)
            assert m['net_income']==m['continuing_net_income']+m['discontinued_net_income'],ticker
            intervals+=1
        if not m['eligible']:continue
        assert not m['quality_reasons'] and not m.get('financial_integrity_issues'),ticker
        assert m['period_end']>=m['required_period_end'],ticker
        opening=year_before(date.fromisoformat(m['balance_end']))
        assert m['balance_start']==opening.isoformat() and m['period_start']==(opening+timedelta(days=1)).isoformat(),ticker
        for point in m['capital_inputs'].values():
            assert point['period_end']==point['expected_period_end'] and all(point.get(f) is not None for f in CAPITAL),ticker
        assert m['roe_pct']==round(100*m['owners_net_income']/((m['start_owners_equity']+m['owners_equity'])/2),4),ticker
        assert m['roa_pct']==round(100*m['net_income']/((m['start_assets']+m['financials']['assets'])/2),4),ticker
        eligible+=1
    assert all((ROOT/'data'/s).is_file() for s in sources)
    for path in (ROOT/'data/valuation_original_supplements').glob('*.gz'):
        payload=json.loads(gzip.decompress(path.read_bytes()));loaded={}
        def verify(e,source,default_receipt):
            nonlocal cells
            for c in e.get('components',[]):verify(c,source,default_receipt)
            if e.get('column') is None:return
            if source not in loaded:loaded[source]=packed(source,payload['ticker'])['filings']
            receipt=e.get('receipt',default_receipt)
            doc=next(d for d in loaded[source] if d.get('receipt')==receipt)
            candidates=[t for t in doc['tables'] if t['index']==e['table_index'] and (not e.get('xml_member') or t.get('xml_member')==e['xml_member'])]
            assert any(any(r and r[0]==e['label'] and len(r)>e['column'] and r[e['column']]==e['cell'] for r in t['rows']) for t in candidates),e
            assert parse_amount(e['cell']) is not None or e['cell']=='-',e
            cells+=1
        for filing in payload['filings']:
            for fact in filing['facts']:
                verify(fact['document_evidence'],fact['source_ref'].split('/')[0],filing['rcept_no'])
                if fact['concept']=='verified_land_revaluation_basis_bridge':
                    assert fact['value']==sum(c['coefficient']*parse_amount(c['cell'])*c['scale'] for c in fact['document_evidence']['components'])
                    assert filing['rcept_no']==max(fact['document_evidence']['proof_receipts'])
    pharma=metrics['214450'];assert pharma['eligible'] and pharma['roe_pct']==23.139 and pharma['roa_pct']==16.331
    return {'eligible_arithmetic_date_checks':eligible,'exact_twelve_month_checks':intervals,
        'original_cells_checked':cells,'source_files_checked':len(sources),'pharmaresearch_roe':pharma['roe_pct'],'pharmaresearch_roa':pharma['roa_pct']}


def table_kind(table,report):
    headers=' '.join(' '.join(r) for r in table['rows'][:5]);context=norm(table['context'])
    if '최근사업연도재무현황' in norm(headers):return '최근 사업연도 총자산·손익: 2025-09-30 잔액 아님'
    if any(w in context for w in ['요약재무정보','요약재무현황']) and any('자산' in c for r in table['rows'] for c in r):
        return '연말 등 다른 기준일 요약 잔액' if '2025.09' not in report else '당분기 요약 잔액: 회계기준·자체 공시 대조 필요'
    if any(w in context+norm(headers) for w in ['공정가치','금융자산','투자주식','매도가능','지분법','순자산지분']):return '투자지분 장부·평가액 또는 지분법 내역'
    return '특수관계자 거래·지분·채권채무 등: 발행사 총자산 아님'


def main():
    after=read(ROOT/'data/valuation_metrics.json');before=read(OUT/'before.json');targets=read(OUT/'target34.json')
    rows=[];corps={};documents={};note_types=Counter()
    for target in targets:
        ticker=target['ticker'];m=after['metrics'][ticker];related=packed('valuation_related_disclosures',ticker)
        assert related['ticker']==ticker
        notes=[];checked=[]
        for corp in related['corporations']:
            corps[corp['corp_code']]=corp
            assert all(s in ['000','013'] for s in corp['statuses'].values()),corp['corp_code']
            for f in corp['filings']:
                documents[f['receipt']]=f
                assert f['name_scan_schema']==3
                archive=ROOT/'tmp/dart_original_sources'/f"{f['receipt']}_document.zip"
                if archive.exists():assert hashlib.sha256(archive.read_bytes()).hexdigest()==f['archive_sha256']
                checked.append({k:f[k] for k in ['receipt','report_nm','reporting_corp_name','dart_url']})
                for table in f['tables']:
                    assert ticker in table['subject_tickers']
                    kind=table_kind(table,f['report_nm']);note_types[kind]+=1
                    notes.append({'receipt':f['receipt'],'reporting_corp_name':f['reporting_corp_name'],'report_nm':f['report_nm'],
                        'table_index':table['index'],'xml_member':table['xml_member'],'classification':kind,
                        'context':table['context'],'headers':table['rows'][:3],
                        'subject_rows':[r for r in table['rows'] if any(target['name'] in c for c in r)],'url':f['dart_url']})
        remaining=[f for f in CAPITAL if m['capital_inputs']['start'].get(f) is None]
        category='회계기준 차이 검증·자산 및 부채 복구' if not remaining else '2025-09-30 동일 기준 총자산 원문 미확인'
        available=defaultdict(set)
        for f in packed('valuation_original_facts',ticker)['filings']+packed('valuation_original_supplements',ticker)['filings']:
            for fact in f.get('facts',[]):
                if fact['period_start'] is None and fact['field']=='assets':available[fact['basis']].add(fact['period_end'])
        rows.append({'ticker':ticker,'name':target['name'],'category':category,'required_balance_date':target['required_balance_date'],
            'remaining_fields':remaining,'eligible':m['eligible'],'quality_reasons':m['quality_reasons'],
            'opening_capital':m['capital_inputs']['start'],'available_asset_dates':{k:sorted(v) for k,v in available.items()},
            'related_candidates':[{'corp_code':c['corp_code'],'corp_name':c['corp_name']} for c in related['corporations']],
            'related_documents_checked':checked,'related_note_candidates':notes,
            'prior_issuer_original_scan':target['raw_table_scan'],'evidence':m['original_evidence']['capital']['start'],
            'evidence_file':f'data/valuation_related_disclosures/{ticker}.json.gz'})
    bridge=packed('valuation_original_basis_adjustments','488900')
    issuer=packed('valuation_original_facts','488900')
    facts,checks=checked_revaluation_balances(bridge,statement_groups(issuer['filings'],'OFS')[0])
    assert len(facts)==2 and checks[0]['status']=='verified'
    withdrawals=[t for t,m in before['metrics'].items() if m['eligible'] and not after['metrics'][t]['eligible']]
    assert not withdrawals,withdrawals
    assert len(rows)==34 and sum(bool(r['remaining_fields']) for r in rows)==33
    validation=validate(after['metrics'])
    output={'as_of':after['as_of'],'cohort_size':34,'related_corporations_checked':len(corps),'unique_related_documents_checked':len(documents),
        'related_table_classifications':dict(note_types),'capital_restored':sum(not r['remaining_fields'] for r in rows),
        'remaining_missing_capital':sum(bool(r['remaining_fields']) for r in rows),'before_summary':before['summary'],'after_summary':after['summary'],
        'newly_excluded':withdrawals,'vitzro_basis_reconciliation':checks,'validation':validation,'companies':rows}
    (OUT/'audit.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf-8')
    flat=[]
    for r in rows:
        flat.append({k:r[k] for k in ['ticker','name','category','required_balance_date','remaining_fields','eligible','quality_reasons','opening_capital','available_asset_dates','related_candidates','related_documents_checked','prior_issuer_original_scan','evidence_file']})
    with (OUT/'all34.csv').open('w',encoding='utf-8-sig',newline='') as handle:
        w=csv.DictWriter(handle,fieldnames=list(flat[0]));w.writeheader()
        for r in flat:w.writerow({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(dict,list)) else v for k,v in r.items()})
    print(json.dumps({k:v for k,v in output.items() if k!='companies'},ensure_ascii=False,indent=2))


if __name__=='__main__':main()
