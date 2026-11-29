"""Archive the original cells supporting a reviewed cost/revaluation bridge.

No financial amounts are configured here. Table selections refer to the main
XML in five immutable DART receipts; the validator checks every selected cell.
"""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json
import gzip
import argparse
import os

import requests

from crawler_valuation_documents import FinancialTables
from crawler_valuation_originals import write_gzip,BASE
from env_loader import load_env_file
from financial_engine.document_financials import norm,scale_of,column_dates
from financial_engine.parent_balances import entity_name


def collect(cache=Path('tmp/dart_original_sources'),download=False):
    issuer=json.loads(gzip.decompress(Path('data/valuation_original_facts/488900.json.gz').read_bytes()))['corp_code']
    specs=[('20251114001881','분기보고서 (2025.09)','00103644',[77]),
           ('20250321001569','사업보고서 (2024.12)','00103644',[92]),
           ('20260323000806','사업보고서 (2025.12)','00103644',[145]),
           ('20260714000375','[기재정정]사업보고서 (2025.12)',issuer,[281,314,316]),
           ('20261113000559','분기보고서 (2026.09)',issuer,[112,141])]
    filings=[]
    for receipt,name,corp,indices in specs:
        path=cache/f'{receipt}_document.zip'
        if not path.exists() and download:
            load_env_file(Path('.env'));key=os.environ['DART_API_KEY']
            response=requests.get(BASE+'document.xml',params={'crtfc_key':key,'rcept_no':receipt},timeout=90)
            if response.status_code!=200 or response.content[:2]!=b'PK':raise RuntimeError(f'Original download failed: {receipt}')
            cache.mkdir(parents=True,exist_ok=True);path.write_bytes(response.content)
        archive=path.read_bytes()
        with ZipFile(path) as z:
            member=receipt+'.xml';raw=z.read(member)
        parser=FinancialTables();parser.feed(raw.decode('utf-8'))
        tables=[{**t,'xml_member':member} for t in parser.tables if t['index'] in indices]
        assert len(tables)==len(indices)
        filings.append({'receipt':receipt,'rcept_no':receipt,'rcept_dt':receipt[:8],
            'report_nm':name,'reporting_corp_code':corp,'dart_url':f'https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}',
            'archive_sha256':hashlib.sha256(archive).hexdigest(),'xml_sha256':hashlib.sha256(raw).hexdigest(),
            'tables':tables,'policy_excerpts':[s for s in parser.all_text if '토지재평가' in s and '제외' in s and '비츠로넥스텍' in s]})
    docs={f['receipt']:f for f in filings}
    def table(receipt,index):return next(t for t in docs[receipt]['tables'] if t['index']==index)
    def cell(receipt,index,row,col):
        t=table(receipt,index);r=t['rows'][row]
        return {'receipt':receipt,'url':docs[receipt]['dart_url'],'xml_member':t['xml_member'],
            'table_index':index,'row':row,'column':col,'label':r[0],'cell':r[col],'scale':scale_of(t)}
    def parent(receipt,index,end):
        t=table(receipt,index);col=next(i for i,c in enumerate(t['rows'][0]) if entity_name(c)=='비츠로넥스텍')
        labels={'자산':'assets','부채':'liabilities','자본':'equity','분기순이익':'net_income','당기순이익':'net_income'}
        out={}
        for ri,row in enumerate(t['rows']):
            for label in row[:2]:
                if norm(label) in labels:out[labels[norm(label)]]=cell(receipt,index,ri,col)
        return {'period_end':end,'cells':out}
    bs=table('20260714000375',281)
    dates=column_dates(bs,len(bs['rows'][0]))
    labels={'자산총계':'assets','부채총계':'liabilities','자본총계':'equity',
            '이연법인세부채':'deferred_tax','기타포괄손익누계액':'reserve'}
    refs=[]
    for end,receipt,index in [('2024-12-31','20250321001569',92),('2025-12-31','20260323000806',145)]:
        col=next(c for c,d in dates.items() if d==end)
        own={labels[norm(r[0])]:cell('20260714000375',281,ri,col) for ri,r in enumerate(bs['rows']) if r and norm(r[0]) in labels}
        refs.append({'parent':parent(receipt,index,end),'issuer':{'period_end':end,'cells':own}})
    sce=table('20261113000559',112)
    col=next(i for i,c in enumerate(sce['rows'][1]) if norm(c)=='기타포괄손익누계액')
    reserves={end:cell('20261113000559',112,next(i for i,r in enumerate(sce['rows']) if r and end in r[0]),col)
              for end in ['2025.01.01','2025.09.30']}
    def land(index,start,end):
        t=table('20261113000559' if index==141 else '20260714000375',index)
        ri=next(i for i,r in enumerate(t['rows']) if r and norm(r[0])=='토지')
        return {'period_start':start,'period_end':end,'cells':[cell('20261113000559' if index==141 else '20260714000375',index,ri,c) for c in range(1,len(t['rows'][ri]))]}
    prior=table('20260714000375',316);ri=next(i for i,r in enumerate(prior['rows']) if r and norm(r[0])=='토지')
    col=next(i for i,c in enumerate(prior['rows'][0]) if norm(c)=='평가')
    payload={'schema_version':1,'ticker':'488900','corp_code':issuer,'subject_name':'비츠로넥스텍',
        'parent_corp_code':'00103644','subject_basis':'OFS','required_period_end':'2025-09-30','filings':filings,
        'recipe':{'kind':'unchanged_land_revaluation','parent':parent('20251114001881',77,'2025-09-30'),
            'references':refs,'opening_reserve':reserves['2025.01.01'],'closing_reserve':reserves['2025.09.30'],
            'quarter_land':land(141,'2025-01-01','2025-09-30'),
            'annual_land':land(314,'2025-01-01','2025-12-31'),'reported_gross_revaluation':cell('20260714000375',316,ri,col),
            'policy_receipt':'20260323000806'}}
    write_gzip(Path('data/valuation_original_basis_adjustments/488900.json.gz'),payload)
    return payload


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download',action='store_true',help='Download missing original ZIPs using DART_API_KEY')
    p=collect(download=parser.parse_args().download)
    print('Archived',len(p['filings']),'original filings for',p['ticker'])
