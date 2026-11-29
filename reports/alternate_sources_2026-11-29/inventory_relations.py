from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
import json,gzip,re,os
from zipfile import ZipFile
from collections import defaultdict
from crawler_valuation_documents import FinancialTables
from financial_engine.parent_balances import entity_name
from crawler_valuation_originals import BASE
from env_loader import load_env_file
from xml.etree import ElementTree as ET
import requests

cache=Path('tmp/alternate_sources');cache.mkdir(parents=True,exist_ok=True)
registry_path=cache/'all_corporations.json'
if not registry_path.exists():
    load_env_file(Path('.env'))
    response=requests.get(BASE+'corpCode.xml',params={'crtfc_key':os.environ['DART_API_KEY']},timeout=90)
    if response.status_code!=200 or response.content[:2]!=b'PK':raise RuntimeError('DART corporation registry download failed')
    archive=cache/'corpCode.zip';archive.write_bytes(response.content)
    with ZipFile(archive) as z:root=ET.fromstring(z.read(z.namelist()[0]))
    registry_path.write_text(json.dumps([{c.tag:c.text for c in n} for n in root.findall('list')],ensure_ascii=False),encoding='utf-8')
registry=json.loads(registry_path.read_text(encoding='utf-8'))
names=defaultdict(list)
for c in registry:names[entity_name(c['corp_name']).casefold()].append(c)
cohort=json.loads(Path('reports/alternate_sources_2026-11-29/target34.json').read_text(encoding='utf-8'))
all_edges={}
for target in cohort:
    ticker=target['ticker'];p=Path(f'data/valuation_original_prospectuses/{ticker}.json.gz')
    ds=json.loads(gzip.decompress(p.read_bytes()));files=[f for f in ds['filings'] if f.get('status')=='000']
    selected={f['receipt']:f for f in [min(files,key=lambda f:f['receipt']),max(files,key=lambda f:f['receipt'])]}
    edges={}
    for receipt,filing in selected.items():
        path=Path(f'tmp/dart_original_sources/{receipt}_document.zip')
        with ZipFile(path) as z:raw=z.read(filing['primary_member']).decode('utf-8',errors='replace')
        for heading in re.finditer(r'<TITLE\b[^>]*>(.*?)</TITLE>',raw,re.S):
            title=re.sub(r'\s+','',re.sub('<[^>]*>','',heading[1]))
            if '주주에관한사항' not in title and '재무에관한사항' not in title:continue
            end=raw.find('</SECTION-1>',heading.end());parser=FinancialTables();parser.feed(raw[heading.start():end])
            for table in parser.tables:
                text=' '.join(' '.join(r) for r in table['rows']);headers=' '.join(' '.join(r) for r in table['rows'][:3])
                relation='shareholder' if '주주에관한사항' in title else 'related_party'
                if relation=='shareholder':
                    if not any(w in headers for w in ['성명','주주명','주식수','주식 수','소유주식','지분율','보통주']):continue
                elif not any(w in table['context'] for w in ['특수관계자','관계기업','지배기업']):continue
                for row in table['rows']:
                    for cell in row[:3]:
                        n=entity_name(cell).casefold()
                        if len(n)<4 or n not in names:continue
                        for corp in names[n]:
                            if corp['corp_code']==json.loads(gzip.decompress(Path(f'data/valuation_original_facts/{ticker}.json.gz').read_bytes()))['corp_code']:continue
                            key=corp['corp_code']
                            if key not in edges:edges[key]={'corp_code':key,'corp_name':corp['corp_name'],'stock_code':corp.get('stock_code',''),'references':[]}
                            ref={'receipt':receipt,'relation':relation,'row':row,'context':table['context'][-300:]}
                            if ref not in edges[key]['references']:edges[key]['references'].append(ref)
    all_edges[ticker]={'ticker':ticker,'name':target['name'],'candidates':list(edges.values())}
    print(ticker,target['name'],[(e['corp_name'],e['stock_code']) for e in edges.values()],flush=True)
Path('reports/alternate_sources_2026-11-29/relationship_candidates.json').write_text(json.dumps(all_edges,ensure_ascii=False,indent=2),encoding='utf-8')
print('Unique candidates',len({e['corp_code'] for d in all_edges.values() for e in d['candidates']}))
