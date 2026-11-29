"""Keep exact financial-table cells and consolidation statements from DART XML."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import gzip
from html.parser import HTMLParser
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import re
import unicodedata
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import requests

from collector_common import atomic_write_json, utc_now_iso
from crawler_valuation_originals import write_gzip, BASE
from env_loader import load_env_file


class FinancialTables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables=[];self.stack=[];self.recent="";self.titles=[];self.title=None;self.all_text=[]
        self.statement_scope='unknown'

    def handle_starttag(self,tag,attrs):
        if tag=="title":self.title=[]
        if tag=="table":
            self.stack.append({"index":len(self.tables),"context":self.recent[-1000:],"titles":self.titles[-5:],"statement_scope":self.statement_scope,"rows":[],"row":None,"cell":None,"cell_tag":None,"spans":{},"cursor":0,"cell_options":{}})
        if not self.stack:return
        tab=self.stack[-1]
        if tag=="tr":
            tab['row']={};tab['cursor']=0
            for col,(remaining,text) in list(tab['spans'].items()):
                tab['row'][col]=text
                if remaining<=1:del tab['spans'][col]
                else:tab['spans'][col]=(remaining-1,text)
        if tag in {"td","th","te","tu"} and tab['cell'] is None:
            tab["cell"]=[];tab['cell_options']=dict(attrs);tab['cell_tag']=tag

    def handle_data(self,text):
        text=" ".join(text.split())
        if not text:return
        heading=re.sub(r'\s+','',unicodedata.normalize('NFKC',text))
        if len(heading)<70:
            if '요약' in heading and '재무정보' in heading:self.statement_scope='summary'
            elif re.search(r'(?:연결)?재무제표에대한주석|^주석$',heading):self.statement_scope='notes'
            else:
                for word,scope in [('재무상태표','BS'),('포괄손익계산서','IS'),('손익계산서','IS'),('자본변동표','SCE'),('현금흐름표','CF')]:
                    if heading.endswith(word):self.statement_scope=scope;break
        self.all_text.append(text)
        if self.title is not None:self.title.append(text)
        self.recent=(self.recent+" "+text)[-1600:]
        if self.stack and self.stack[-1]["cell"] is not None:self.stack[-1]["cell"].append(text)

    def handle_endtag(self,tag):
        if tag=="title" and self.title is not None:
            self.titles.append(" ".join(self.title));self.title=None
        if not self.stack:return
        tab=self.stack[-1]
        if tag==tab['cell_tag'] and tab["cell"] is not None:
            if tab["row"] is not None:
                while tab['cursor'] in tab['row']:tab['cursor']+=1
                text=' '.join(tab['cell'])
                colspan=min(40,max(1,int(tab['cell_options'].get('colspan') or 1)))
                rowspan=min(40,max(1,int(tab['cell_options'].get('rowspan') or 1)))
                for col in range(tab['cursor'],tab['cursor']+colspan):
                    tab['row'][col]=text
                    if rowspan>1:tab['spans'][col]=(rowspan-1,text)
                tab['cursor']+=colspan
            tab["cell"]=None
            tab['cell_tag']=None
        if tag=="tr" and tab["row"] is not None:
            tab["rows"].append([tab['row'].get(i,'') for i in range(max(tab['row'],default=-1)+1)]);tab["row"]=None
        if tag=="table":
            self.stack.pop()
            for key in ['row','cell','cell_tag','spans','cursor','cell_options']:tab.pop(key)
            tab["index"]=len(self.tables);self.tables.append(tab)


def document_evidence(content,receipt,existing=None):
    with ZipFile(BytesIO(content)) as archive:
        main=next((n for n in archive.namelist() if Path(n).name==receipt+".xml"),None)
        if main is None:
            xmls=[n for n in archive.namelist() if n.endswith('.xml')]
            if len(xmls)==1:main=xmls[0]
        if main is None:return {"status":"missing_main_xml"}
        if existing and existing.get('table_schema_version')==5:return existing
        members=[main,*[n for n in archive.namelist() if n!=main and n.endswith(('_00760.xml','_00761.xml'))]]
        tables=[];scopes=[];member_hashes={}
        for name in members:
            raw=archive.read(name);digest=hashlib.sha256(raw).hexdigest();member_hashes[name]=digest
            hint='CFS' if name.endswith('_00761.xml') else 'OFS' if name.endswith('_00760.xml') else None
            if name==main and existing and existing.get('xml_sha256')==digest and existing.get('table_schema_version')==5:
                found=existing.get('tables',[]);scopes.extend(existing.get('consolidation_excerpts',[]))
            else:
                text_xml=raw.decode('utf-8',errors='replace')
                fragment=text_xml
                for title in re.finditer(r'<TITLE\b[^>]*>(.*?)</TITLE>',text_xml,re.DOTALL):
                    clean=re.sub(r'\s+','',re.sub(r'<[^>]*>','',title[1]))
                    if '재무에관한사항' in clean:
                        end=text_xml.find('</SECTION-1>',title.end())
                        fragment=text_xml[title.start():end if end>=0 else len(text_xml)];break
                parser=FinancialTables();parser.feed(fragment)
                text=' '.join(re.sub(r'<[^>]*>',' ',text_xml).split())
                for match in re.finditer(r'연결재무제표|연결대상|종속기업|종속회사',text):
                    excerpt=text[max(0,match.start()-100):match.start()+320]
                    if any(term in excerpt for term in ['없','작성하지','작성대상','최초','편입','편출']):scopes.append(excerpt)
                found=[t for t in parser.tables if any(term in re.sub(r'\s+','',' '.join(' '.join(r) for r in t['rows']))
                    for term in ['자산총계','자본총계','순이익','순손실','중단영업'])]
            offset=max((t['index'] for t in tables),default=-1)+1
            for tab in found:
                tab={**tab,'index':tab['index']+offset,'member_index':tab['index'],'xml_member':name,'basis_hint':hint}
                tables.append(tab)
        return {'status':'000','table_schema_version':5,'primary_member':main,'members':member_hashes,
            'archive_sha256':hashlib.sha256(content).hexdigest(),'xml_sha256':member_hashes[main],
            'tables':tables,'consolidation_excerpts':list(dict.fromkeys(scopes))}


def collect(path,key,cache,dest):
    data=json.loads(gzip.decompress(path.read_bytes()));ticker=data["ticker"];out={"ticker":ticker,"corp_code":data["corp_code"],"filings":[]}
    saved=dest/f"{ticker}.json.gz"
    prior={f["receipt"]:f for f in json.loads(gzip.decompress(saved.read_bytes())).get("filings",[])} if saved.exists() else {}
    session=requests.Session()
    filings=data["filings"]
    latest_period=re.search(r"\((\d{4})\.(\d{2})\)",filings[0]["report_nm"]) if filings else None
    previous_period=f"{int(latest_period[1])-1}.{latest_period[2]}" if latest_period else "2025.09"
    for i,f in enumerate(filings):
        # Current filing, prior September, annual periods, and missing XBRL.
        if i and previous_period not in f["report_nm"] and "사업보고서 (" not in f["report_nm"] and f.get("xbrl_status")=="000":continue
        receipt=f["rcept_no"];source=cache/f"{receipt}_document.zip"
        if receipt in prior and prior[receipt].get("status")=="000" and prior[receipt].get('table_schema_version')==5:out["filings"].append(prior[receipt]);continue
        if not source.exists():
            response=session.get(BASE+"document.xml",params={"crtfc_key":key,"rcept_no":receipt},timeout=60)
            response.raise_for_status()
            if response.content[:2]!=b"PK":
                try:status=ET.fromstring(response.content).findtext("status")
                except ET.ParseError:status="invalid_response"
                out["filings"].append({"receipt":receipt,"status":status});continue
            source.write_bytes(response.content)
        out["filings"].append({"receipt":receipt,"report_nm":f["report_nm"],"dart_url":f["dart_url"],**document_evidence(source.read_bytes(),receipt,prior.get(receipt))})
    write_gzip(dest/f"{ticker}.json.gz",out)
    return ticker,len(out["filings"]),sum(len(f.get("tables",[])) for f in out["filings"])


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--env-file",default=".env");p.add_argument("--codes",default="")
    args=p.parse_args();load_env_file(Path(args.env_file));key=os.environ["DART_API_KEY"]
    cache=Path("tmp/dart_original_sources");cache.mkdir(parents=True,exist_ok=True)
    dest=Path("data/valuation_original_documents");codes=set(args.codes.split(",")) if args.codes else None
    paths=[p for p in Path("data/valuation_original_facts").glob("*.gz") if not codes or p.name[:6] in codes]
    progress_path=Path('data/valuation_original_document_progress.json')
    progress=json.loads(progress_path.read_text(encoding='utf-8')) if progress_path.exists() else {'companies':{}}
    progress['checked_at_utc']=utc_now_iso()
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks={pool.submit(collect,path,key,cache,dest):path.name[:6] for path in paths}
        for i,task in enumerate(as_completed(tasks),1):
            t=tasks[task]
            try:
                ticker,filings,tables=task.result();progress["companies"][ticker]={"status":"000","filings":filings,"tables":tables}
            except Exception as exc:progress["companies"][t]={"status":"error","error":type(exc).__name__}
            atomic_write_json(Path("data/valuation_original_document_progress.json"),progress,compact=True)
            if i%10==0 or i==len(tasks):print(f"[DOCUMENTS] {i}/{len(tasks)}",flush=True)


if __name__=="__main__":main()
