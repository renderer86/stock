"""Independently recheck the fixed missing-balance cohort against live DART."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import gzip
import json
import os
from pathlib import Path

import requests

from collector_common import atomic_write_json, utc_now_iso
from crawler_valuation_originals import BASE, write_gzip
from env_loader import load_env_file


def fixed_cohort():
    report=json.loads(Path('reports/original_audit_2026-11-29/audit.json').read_text(encoding='utf-8'))
    return [c for c in report['companies'] if c['category']=='해당 기준일 과거 재무상태표 미확인']


def collect(target,key,as_of):
    ticker=target['financial_ticker']
    facts=json.loads(gzip.decompress(Path(f'data/valuation_original_facts/{ticker}.json.gz').read_bytes()))
    corp=facts['corp_code'];session=requests.Session()
    def get(endpoint,params):
        response=session.get(BASE+endpoint,params={'crtfc_key':key,**params},timeout=50)
        response.raise_for_status();payload=response.json()
        if payload.get('status') not in ['000','013']:raise RuntimeError('DART_'+str(payload.get('status')))
        return payload
    listing=[];pages=[];page=1
    while True:
        payload=get('list.json',{'corp_code':corp,'bgn_de':'20250101','end_de':as_of.replace('-',''),
            'last_reprt_at':'N','page_count':100,'page_no':page})
        pages.append({k:v for k,v in payload.items() if k!='list'});listing.extend(payload.get('list',[]))
        if page>=int(payload.get('total_page',0)):break
        page+=1
    responses={}
    for basis in ['CFS','OFS']:
        responses[basis]=get('fnlttSinglAcntAll.json',{'corp_code':corp,'bsns_year':'2025','reprt_code':'11014','fs_div':basis})
    data={'ticker':ticker,'name':target['name'],'corp_code':corp,'checked_at_utc':utc_now_iso(),'as_of':as_of,
        'list_request':{'begin':'2025-01-01','end':as_of,'last_reprt_at':'N','disclosure_type':'all'},
        'listing_pages':pages,'list':listing,'q3_2025_accounts':responses,
        'q3_2025_filings':[f for f in listing if '2025.09' in f['report_nm']]}
    write_gzip(Path(f'data/valuation_q3_rechecks/{ticker}.json.gz'),data)
    return {'ticker':ticker,'filing_count':len(listing),'q3_filings':len(data['q3_2025_filings']),
        'accounts':{b:r['status'] for b,r in responses.items()}}


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--as-of',default='2026-11-29')
    parser.add_argument('--env-file',default='.env');args=parser.parse_args()
    load_env_file(Path(args.env_file));key=os.environ['DART_API_KEY']
    targets=fixed_cohort();assert len(targets)==39
    output=Path('data/valuation_q3_recheck_progress.json');progress={'companies':{},'as_of':args.as_of}
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks={pool.submit(collect,t,key,args.as_of):t['financial_ticker'] for t in targets}
        for i,future in enumerate(as_completed(tasks),1):
            ticker=tasks[future]
            try:record=future.result()
            except Exception as exc:record={'ticker':ticker,'error':type(exc).__name__}
            progress['companies'][ticker]=record;atomic_write_json(output,progress,compact=True)
            print('[Q3 RECHECK]',i,len(tasks),record,flush=True)


if __name__=='__main__':main()
