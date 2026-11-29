"""Retrieve pre-IPO annual audit/review originals absent from periodic APIs."""
import argparse
from concurrent.futures import ThreadPoolExecutor,as_completed
import gzip
import json
import os
from pathlib import Path
import requests
from crawler_valuation_originals import BASE,write_gzip,today_kst,target_codes
from crawler_valuation_documents import document_evidence
from collector_common import atomic_write_json
from env_loader import load_env_file


def collect(ticker,corp,key,as_of):
    cache=Path('tmp/dart_original_sources');cache.mkdir(parents=True,exist_ok=True);p=cache/f'{corp}_external_audits_{as_of}.json';session=requests.Session()
    if p.exists():listing=json.loads(p.read_text(encoding='utf-8'))
    else:
        r=session.get(BASE+'list.json',params={'crtfc_key':key,'corp_code':corp,'bgn_de':f'{int(as_of[:4])-1}0101','end_de':as_of.replace('-',''),
            'pblntf_ty':'F','last_reprt_at':'Y','page_count':100},timeout=45);r.raise_for_status();listing=r.json();atomic_write_json(p,listing)
    out={'ticker':ticker,'corp_code':corp,'listing':listing,'filings':[]}
    for f in listing.get('list',[]):
        if not any(term in f['report_nm'] for term in ['감사보고서','검토보고서']):continue
        receipt=f['rcept_no'];source=cache/f'{receipt}_document.zip'
        if not source.exists():
            r=session.get(BASE+'document.xml',params={'crtfc_key':key,'rcept_no':receipt},timeout=60);r.raise_for_status()
            if r.content[:2]!=b'PK':continue
            source.write_bytes(r.content)
        out['filings'].append({**f,'receipt':receipt,'dart_url':f'https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}',**document_evidence(source.read_bytes(),receipt)})
    write_gzip(Path(f'data/valuation_original_external_audits/{ticker}.json.gz'),out)
    return ticker,len(out['filings'])


def main():
    p=argparse.ArgumentParser();p.add_argument('--as-of',default=today_kst());p.add_argument('--env-file',default='.env');p.add_argument('--codes',default='');p.add_argument('--new-only',action='store_true');args=p.parse_args();load_env_file(Path(args.env_file));key=os.environ['DART_API_KEY']
    codes=target_codes('data')
    if args.codes:codes=set(args.codes.split(','))
    if args.new_only:codes={t for t in codes if not Path(f'data/valuation_original_external_audits/{t}.json.gz').exists()}
    mapping=json.loads(Path('data/dart_corp_codes.json').read_text(encoding='utf-8'))['companies']
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks={pool.submit(collect,t,mapping[t]['corp_code'],key,args.as_of):t for t in codes if t in mapping}
        for i,task in enumerate(as_completed(tasks),1):
            try:print('[EXTERNAL]',i,len(tasks),task.result(),flush=True)
            except Exception as exc:print('[EXTERNAL]',tasks[task],type(exc).__name__,flush=True)


if __name__=='__main__':main()
