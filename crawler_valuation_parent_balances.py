"""Collect dated parent notes for independently identified listed shareholders."""
import argparse
import gzip
import json
import os
from pathlib import Path
import re
from zipfile import ZipFile
import requests

from collector_common import utc_now_iso
from crawler_valuation_originals import BASE,write_gzip
from crawler_valuation_documents import FinancialTables
from financial_engine.parent_balances import entity_name
from env_loader import load_env_file


def parent_candidates(cohort):
    stocks=json.loads(Path('data/market_sum.json').read_text(encoding='utf-8'))['stocks']
    names={entity_name(s['name']):s['code'] for s in stocks}
    found={}
    for c in cohort:
        ticker=c['financial_ticker'];path=Path(f'data/valuation_original_prospectuses/{ticker}.json.gz')
        if not path.exists():continue
        docs=json.loads(gzip.decompress(path.read_bytes()))
        filing=next((f for f in docs['filings'] if f.get('status')=='000'),None)
        if not filing:continue
        archive=Path(f"tmp/dart_original_sources/{filing['receipt']}_document.zip")
        if not archive.exists():continue
        with ZipFile(archive) as z:raw=z.read(filing['primary_member']).decode('utf-8',errors='replace')
        for heading in re.finditer(r'<TITLE\b[^>]*>(.*?)</TITLE>',raw,re.S):
            if '주주에관한사항' not in re.sub(r'\s+','',re.sub('<[^>]*>','',heading[1])):continue
            end=raw.find('</SECTION-1>',heading.end());parser=FinancialTables();parser.feed(raw[heading.start():end])
            for table in parser.tables[:3]:
                for row in table['rows'][:7]:
                    for cell in row:
                        name=entity_name(cell)
                        if name in names and names[name]!=ticker:
                            found[ticker]={'parent_ticker':names[name],'relationship_receipt':filing['receipt']}
            break
    return found


def collect(target,relation,key,as_of):
    ticker=target['financial_ticker'];parent=relation['parent_ticker']
    mapping=json.loads(Path('data/dart_corp_codes.json').read_text(encoding='utf-8'))['companies']
    subject=json.loads(gzip.decompress(Path(f'data/valuation_original_facts/{ticker}.json.gz').read_bytes()))
    corp=mapping[parent]['corp_code'];session=requests.Session();end=target['required_balance_start']
    r=session.get(BASE+'list.json',params={'crtfc_key':key,'corp_code':corp,'bgn_de':end.replace('-',''),
        'end_de':as_of.replace('-',''),'pblntf_ty':'A','last_reprt_at':'Y','page_count':100},timeout=45)
    r.raise_for_status();listing=r.json();filings=[]
    for f in listing.get('list',[]):
        if end[:7].replace('-','.') not in f['report_nm']:continue
        receipt=f['rcept_no'];path=Path(f'tmp/dart_original_sources/{receipt}_document.zip')
        if not path.exists():
            r=session.get(BASE+'document.xml',params={'crtfc_key':key,'rcept_no':receipt},timeout=60);r.raise_for_status()
            if r.content[:2]!=b'PK':continue
            path.write_bytes(r.content)
        with ZipFile(path) as z:
            member=next(n for n in z.namelist() if Path(n).name==receipt+'.xml');raw=z.read(member)
        parser=FinancialTables();parser.feed(raw.decode('utf-8',errors='replace'))
        tables=[{**t,'xml_member':member} for t in parser.tables
            if any(entity_name(cell)==entity_name(target['name']) for row in t['rows'] for cell in row)
            and any('자산' in cell and len(cell)<15 for row in t['rows'] for cell in row)]
        import hashlib
        filings.append({**f,'receipt':receipt,'dart_url':f'https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}',
            'archive_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'xml_sha256':hashlib.sha256(raw).hexdigest(),'tables':tables})
    payload={'ticker':ticker,'corp_code':subject['corp_code'],'subject_name':target['name'],'subject_basis':target['basis'],
        'required_period_end':end,'parent_corp_code':corp,**relation,'checked_at_utc':utc_now_iso(),'filings':filings}
    write_gzip(Path(f'data/valuation_original_parent_balances/{ticker}.json.gz'),payload)
    return ticker,parent,len(filings)


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--env-file',default='.env');p.add_argument('--as-of',default='2026-11-29')
    args=p.parse_args();load_env_file(Path(args.env_file));key=os.environ['DART_API_KEY']
    cohort=json.loads(Path('reports/q3_balance_recheck_2026-11-29/target39.json').read_text(encoding='utf-8'))
    relations=parent_candidates(cohort)
    for target in cohort:
        if target['financial_ticker'] in relations:
            print('[PARENT BALANCE]',collect(target,relations[target['financial_ticker']],key,args.as_of),flush=True)


if __name__=='__main__':main()
