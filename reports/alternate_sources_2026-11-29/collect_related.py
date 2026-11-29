from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
import json,gzip,os,re,hashlib
from concurrent.futures import ThreadPoolExecutor,as_completed
from zipfile import ZipFile
import requests
from crawler_valuation_documents import FinancialTables
from crawler_valuation_originals import BASE,write_gzip
from collector_common import utc_now_iso,atomic_write_json
from financial_engine.parent_balances import entity_name
from env_loader import load_env_file

load_env_file(Path('.env'));key=os.environ['DART_API_KEY']
graph=json.loads(Path('reports/alternate_sources_2026-11-29/relationship_candidates.json').read_text(encoding='utf-8'))
by_corp={}
for ticker,data in graph.items():
    for edge in data['candidates']:
        entry=by_corp.setdefault(edge['corp_code'],{'corp_name':edge['corp_name'],'subjects':[]})
        entry['subjects'].append((ticker,data['name']))
cache=Path('tmp/alternate_sources');progress={'companies':{}}
cache.mkdir(parents=True,exist_ok=True)
Path('tmp/dart_original_sources').mkdir(parents=True,exist_ok=True)

def collect(corp,entry):
    session=requests.Session();files=[];statuses={};listing=[]
    old_path=cache/f'related_{corp}.json.gz'
    previous={f['receipt']:f for f in json.loads(gzip.decompress(old_path.read_bytes()))['filings']} if old_path.exists() else {}
    for kind in ['A','F']:
        p=cache/f'{corp}_{kind}_list.json'
        if p.exists():payload=json.loads(p.read_text(encoding='utf-8'))
        else:
            r=session.get(BASE+'list.json',params={'crtfc_key':key,'corp_code':corp,'bgn_de':'20250101','end_de':'20261129','pblntf_ty':kind,'last_reprt_at':'Y','page_count':100},timeout=50);r.raise_for_status();payload=r.json();atomic_write_json(p,payload)
        statuses[kind]=payload.get('status');listing+=payload.get('list',[])
        assert payload.get('status') in ['000','013'],(corp,kind,'listing_failed')
        assert int(payload.get('total_count',0))==len(payload.get('list',[])),(corp,kind,'incomplete_listing')
    for f in listing:
        if not re.search(r'(?:2024\s*[.]\s*12|2025\s*[.]\s*(?:09|12)|2026\s*[.]\s*09)',f['report_nm']):continue
        if not any(w in f['report_nm'] for w in ['분기보고서','반기보고서','사업보고서','감사보고서','검토보고서']):continue
        rec=f['rcept_no']
        if rec in previous and previous[rec].get('name_scan_schema')==3:files.append(previous[rec]);continue
        path=Path(f'tmp/dart_original_sources/{rec}_document.zip')
        if not path.exists():
            r=session.get(BASE+'document.xml',params={'crtfc_key':key,'rcept_no':rec},timeout=90);r.raise_for_status()
            assert r.content[:2]==b'PK',(rec,'original_archive_missing')
            path.write_bytes(r.content)
        file={'receipt':rec,'report_nm':f['report_nm'],'rcept_no':rec,'reporting_corp_code':corp,'reporting_corp_name':entry['corp_name'],
            'dart_url':f'https://dart.fss.or.kr/dsaf001/main.do?rcpNo={rec}','archive_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'tables':[],'searched_subjects':entry['subjects'],'name_scan_schema':3}
        with ZipFile(path) as z:
            for member in z.namelist():
                if not member.endswith('.xml'):continue
                raw=z.read(member);body=raw.decode('utf-8',errors='replace')
                normalized=entity_name(re.sub('<[^>]*>',' ',body))
                matching=[(t,n) for t,n in entry['subjects'] if entity_name(n) in normalized]
                if not matching:continue
                parser=FinancialTables();parser.feed(body)
                for tb in parser.tables:
                    subjects=[t for t,n in matching if any(entity_name(c)==entity_name(n) for row in tb['rows'] for c in row)]
                    if not subjects:continue
                    file['tables'].append({**tb,'subject_tickers':subjects,'xml_member':member,'xml_sha256':hashlib.sha256(raw).hexdigest()})
        files.append(file)
    out={'corp_code':corp,'corp_name':entry['corp_name'],'statuses':statuses,'listing':listing,'filings':files,'checked_at_utc':utc_now_iso()}
    write_gzip(cache/f'related_{corp}.json.gz',out)
    return corp,entry['corp_name'],len(files),sum(len(f['tables']) for f in files)

with ThreadPoolExecutor(max_workers=3) as pool:
    tasks={pool.submit(collect,corp,data):corp for corp,data in by_corp.items()}
    for i,future in enumerate(as_completed(tasks),1):
        corp=tasks[future]
        try:result=future.result();progress['companies'][corp]={'status':'checked','result':result};print('[RELATED]',i,len(tasks),result,flush=True)
        except Exception as e:progress['companies'][corp]={'status':'error','error':type(e).__name__};print('[ERROR]',corp,type(e).__name__,flush=True)
        atomic_write_json(cache/'related_progress.json',progress,compact=True)
for ticker,data in graph.items():
    out={'ticker':ticker,'name':data['name'],'checked_at_utc':utc_now_iso(),'relationships':data['candidates'],'corporations':[]}
    for edge in data['candidates']:
        p=cache/f"related_{edge['corp_code']}.json.gz"
        if not p.exists():continue
        d=json.loads(gzip.decompress(p.read_bytes()))
        out['corporations'].append({**d,'filings':[{**f,'tables':[tb for tb in f['tables'] if ticker in tb['subject_tickers']]} for f in d['filings']]})
    write_gzip(Path(f'data/valuation_related_disclosures/{ticker}.json.gz'),out)
