"""Search IPO prospectus originals for pre-listing comparative statements."""
from concurrent.futures import ThreadPoolExecutor, as_completed
import argparse
import gzip
import json
import os
from pathlib import Path
import requests

from collector_common import atomic_write_json
from crawler_valuation_originals import BASE,write_gzip,today_kst,target_codes
from crawler_valuation_documents import document_evidence
from env_loader import load_env_file


def collect(ticker,corp,key,all_types=False,as_of=None,all_versions=False):
    as_of=as_of or today_kst()
    cache=Path('tmp/dart_original_sources');cache.mkdir(parents=True,exist_ok=True);listing_path=cache/f'{corp}_prospectuses_all_{as_of}.json'
    session=requests.Session()
    if listing_path.exists():listing=json.loads(listing_path.read_text(encoding='utf-8'))
    else:
        response=session.get(BASE+'list.json',params={'crtfc_key':key,'corp_code':corp,'bgn_de':f'{int(as_of[:4])-1}0101','end_de':as_of.replace('-',''),
            'pblntf_ty':'C','last_reprt_at':'N','page_count':100},timeout=40)
        response.raise_for_status();listing=response.json();atomic_write_json(listing_path,listing)
    filings=[f for f in listing.get('list',[]) if '증권신고서' in f['report_nm'] or '투자설명서' in f['report_nm']]
    # Keep the latest filing from each relevant month, plus the first and last.
    months={}
    for f in sorted(filings,key=lambda f:f['rcept_no']):
        if f'{int(as_of[:4])-1}0101'<=f['rcept_dt']<=as_of.replace('-',''):months[f['rcept_dt'][:6]]=f
    selected={f['rcept_no']:f for f in list(months.values())}
    if all_versions:selected={f['rcept_no']:f for f in filings}
    if filings:
        for f in [min(filings,key=lambda f:f['rcept_no']),max(filings,key=lambda f:f['rcept_no'])]:selected[f['rcept_no']]=f
    for f in list(selected.values()):
        if '[첨부정정]' not in f['report_nm']:continue
        earlier=[p for p in filings if p['rcept_no']<f['rcept_no'] and '[첨부정정]' not in p['report_nm']]
        if earlier:
            original=max(earlier,key=lambda p:p['rcept_no']);selected[original['rcept_no']]=original
    out={'ticker':ticker,'corp_code':corp,'listing':listing,'filings':[],'all_versions_checked':all_versions}
    previous_path=Path(f'data/valuation_original_prospectuses/{ticker}.json.gz')
    previous={f.get('receipt',f.get('rcept_no')):f for f in json.loads(gzip.decompress(previous_path.read_bytes()))['filings']} if previous_path.exists() else {}
    for receipt,f in selected.items():
        if receipt in previous and previous[receipt].get('status')=='000' and previous[receipt].get('table_schema_version')==5:
            out['filings'].append(previous[receipt]);continue
        source=cache/f'{receipt}_document.zip'
        if not source.exists():
            response=session.get(BASE+'document.xml',params={'crtfc_key':key,'rcept_no':receipt},timeout=60);response.raise_for_status()
            if response.content[:2]!=b'PK':out['filings'].append({**f,'status':'not_zip'});continue
            source.write_bytes(response.content)
        out['filings'].append({**f,'receipt':receipt,'dart_url':f'https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}',**document_evidence(source.read_bytes(),receipt)})
    write_gzip(Path(f'data/valuation_original_prospectuses/{ticker}.json.gz'),out)
    return ticker,len(filings),len(out['filings'])


def main():
    p=argparse.ArgumentParser();p.add_argument('--as-of',default=today_kst());p.add_argument('--env-file',default='.env');p.add_argument('--codes',default='');p.add_argument('--new-only',action='store_true');p.add_argument('--all-types',action='store_true');p.add_argument('--all-versions',action='store_true');args=p.parse_args()
    load_env_file(Path(args.env_file));key=os.environ['DART_API_KEY']
    codes=set(args.codes.split(',')) if args.codes else target_codes('data')
    if args.new_only:codes={t for t in codes if not Path(f'data/valuation_original_prospectuses/{t}.json.gz').exists()}
    mapping=json.loads(Path('data/dart_corp_codes.json').read_text(encoding='utf-8'))['companies']
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks={pool.submit(collect,t,mapping[t]['corp_code'],key,args.all_types,args.as_of,args.all_versions):t for t in codes if t in mapping}
        for i,task in enumerate(as_completed(tasks),1):
            try:print('[PROSPECTUS]',i,len(tasks),task.result(),flush=True)
            except Exception as exc:print('[PROSPECTUS]',tasks[task],type(exc).__name__,flush=True)


if __name__=='__main__':main()
