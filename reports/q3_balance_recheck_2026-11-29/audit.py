"""Reproduce the fixed 39-company follow-up and source/date checks."""
import csv
from collections import Counter,defaultdict
from datetime import date,timedelta
import gzip
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2];OUT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from crawler_dart_financial_details import parse_amount
from financial_engine.original_valuation import INCOME,CAPITAL,statement_groups,year_before
from financial_engine.parent_balances import checked_parent_balances

FOLDERS=['valuation_original_documents','valuation_original_prospectuses','valuation_original_external_audits','valuation_original_parent_balances']


def read(path):return json.loads(path.read_text(encoding='utf-8'))


def packed(folder,ticker):
    path=ROOT/'data'/folder/f'{ticker}.json.gz'
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else {'filings':[]}


def validate(metrics):
    sources=set();eligible=intervals=cells=0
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
        payload=json.loads(gzip.decompress(path.read_bytes()));docs={folder:{f['receipt']:f for f in packed(folder,payload['ticker'])['filings'] if f.get('receipt')} for folder in FOLDERS}
        def verify(e,doc):
            nonlocal cells
            for component in e.get('components',[]):verify(component,doc)
            if e.get('column') is None:return
            table=next(t for t in doc['tables'] if t['index']==e['table_index'])
            assert any(r and r[0]==e['label'] and len(r)>e['column'] and r[e['column']]==e['cell'] for r in table['rows']),e
            assert parse_amount(e['cell']) is not None or e['cell']=='-',e
            cells+=1
        for filing in payload['filings']:
            for fact in filing['facts']:
                verify(fact['document_evidence'],docs[fact['source_ref'].split('/')[0]][filing['rcept_no']])
    pharma=metrics['214450']
    assert pharma['eligible'] and pharma['roe_pct']==23.139 and pharma['roa_pct']==16.331
    return {'eligible_arithmetic_date_checks':eligible,'exact_twelve_month_checks':intervals,
        'original_cells_checked':cells,'source_files_checked':len(sources),'pharmaresearch_roe':pharma['roe_pct'],'pharmaresearch_roa':pharma['roa_pct']}


def main():
    after=read(ROOT/'data/valuation_metrics.json');before=read(OUT/'before.json');targets=read(OUT/'target39.json')
    raw_scan=read(OUT/'raw_table_scan.json');rows=[];direct=Counter();statuses=Counter();doc_total=0
    for target in targets:
        ticker=target['financial_ticker'];m=after['metrics'][ticker]
        check=packed('valuation_q3_rechecks',ticker)
        assert check['ticker']==ticker and check['corp_code']==m['corp_code'],ticker
        assert not check['q3_2025_filings'],ticker
        assert sum(int(p.get('total_count',0)) for p in check['listing_pages'][:1])==len(check['list']),ticker
        direct.update(b+':'+r['status'] for b,r in check['q3_2025_accounts'].items())
        assert all(r['status']=='013' for r in check['q3_2025_accounts'].values()),ticker
        docs={folder:packed(folder,ticker) for folder in FOLDERS};prospectus=docs['valuation_original_prospectuses']
        assert prospectus['all_versions_checked'],ticker
        all_documents=[f for payload in docs.values() for f in payload['filings']]
        doc_total+=len(all_documents);statuses.update(f.get('status','parent_note') for f in all_documents)
        parent_checks=[]
        if docs['valuation_original_parent_balances']['filings']:
            known=statement_groups(packed('valuation_original_facts',ticker)['filings'],'OFS')[0]
            _,parent_checks=checked_parent_balances(docs['valuation_original_parent_balances'],known)
        if 'missing_capital' not in m['quality_reasons']:
            category='파서 날짜 머리글 수정' if ticker in ['0054V0','0098T0'] else '모회사 주석 수집·검증' if ticker=='0015M0' else '합병 공시 수집 필터 수정'
        elif parent_checks:
            category='모회사 공시와 자체 비교 자본 불일치'
        else:
            category='정기 3분기보고서 없음·동일 기준일 잔액 미확인'
        regular=[f for f in check['list'] if any(word+'보고서 (' in f['report_nm'] for word in ['분기','반기','사업'])]
        first=min(regular,key=lambda f:f['rcept_no']) if regular else None
        available={}
        for f in packed('valuation_original_facts',ticker)['filings']+packed('valuation_original_supplements',ticker)['filings']:
            for x in f.get('facts',[]):
                if x['period_start'] is None and x['field']=='assets':available.setdefault(x['basis'],set()).add(x['period_end'])
        row={'ticker':ticker,'name':target['name'],'category':category,'eligible':m['eligible'],'quality_reasons':m['quality_reasons'],
            'basis':m['basis'],'required_balance_date':m['balance_start'],'remaining_fields':[f for f in CAPITAL if m['capital_inputs']['start'].get(f) is None],
            'opening_capital':m['capital_inputs']['start'],'roe_pct':m.get('roe_pct'),'roa_pct':m.get('roa_pct'),
            'regular_q3_2025_filings':0,'q3_account_api':{b:r['status'] for b,r in check['q3_2025_accounts'].items()},
            'all_disclosures_searched':len(check['list']),'first_periodic_filing':first,
            'available_assets_dates':{b:sorted(ds) for b,ds in available.items()},'raw_table_scan':raw_scan[ticker],
            'parent_validation':parent_checks,'evidence':m.get('original_evidence',{}).get('capital',{}).get('start',{}),
            'document_urls':list(dict.fromkeys(f.get('dart_url','https://dart.fss.or.kr/dsaf001/main.do?rcpNo='+str(f.get('rcept_no'))) for f in all_documents)),
            'evidence_files':[f'valuation_q3_rechecks/{ticker}.json.gz',*m['sources']]}
        rows.append(row)
    assert len(rows)==39
    withdrawals=[t for t,m in before['metrics'].items() if m['eligible'] and not after['metrics'][t]['eligible']]
    assert not withdrawals,withdrawals
    validation=validate(after['metrics'])
    output={'as_of':after['as_of'],'cohort_size':39,'categories':dict(Counter(r['category'] for r in rows)),
        'capital_restored':sum(not r['remaining_fields'] for r in rows),'newly_eligible':sum(r['eligible'] for r in rows),
        'remaining_missing_capital':sum(bool(r['remaining_fields']) for r in rows),'direct_api_results':dict(direct),
        'documents_checked':doc_total,'document_statuses':dict(statuses),'before_summary':before['summary'],'after_summary':after['summary'],
        'newly_excluded':withdrawals,'validation':validation,'companies':rows}
    (OUT/'audit.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf-8')
    flat=[{k:v for k,v in r.items() if k not in ['evidence','raw_table_scan']} for r in rows]
    with (OUT/'all39.csv').open('w',encoding='utf-8-sig',newline='') as handle:
        w=csv.DictWriter(handle,fieldnames=list(flat[0]));w.writeheader()
        for r in flat:w.writerow({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(dict,list)) else v for k,v in r.items()})
    print(json.dumps({k:v for k,v in output.items() if k!='companies'},ensure_ascii=False,indent=2))


if __name__=='__main__':main()
