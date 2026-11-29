import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from zipfile import ZipFile
import gzip,json,re,unicodedata
from collections import Counter
from financial_engine.document_financials import dates

cohort=json.loads(Path('reports/q3_balance_recheck_2026-11-29/target39.json').read_text(encoding='utf-8'))
output={};totals=Counter()
for company in cohort:
    ticker=company['financial_ticker'];matches=[];archives=set();tables=0
    for folder in ['valuation_original_documents','valuation_original_prospectuses','valuation_original_external_audits']:
        path=Path(f'data/{folder}/{ticker}.json.gz')
        if not path.exists():continue
        for filing in json.loads(gzip.decompress(path.read_bytes()))['filings']:
            receipt=filing.get('receipt',filing.get('rcept_no'))
            if receipt in archives:continue
            source=Path(f'tmp/dart_original_sources/{receipt}_document.zip')
            if not source.exists():
                if filing.get('status')=='000':raise RuntimeError('Original ZIP cache required: '+receipt)
                continue
            archives.add(receipt)
            with ZipFile(source) as archive:
                for member in archive.namelist():
                    if not member.endswith('.xml'):continue
                    xml=archive.read(member).decode('utf-8',errors='replace')
                    for table in re.finditer(r'<TABLE\b[^>]*>.*?</TABLE>',xml,re.S|re.I):
                        tables+=1
                        text=unicodedata.normalize('NFKC',re.sub('<[^>]*>',' ',table[0]));compact=re.sub(r'\s','',text)
                        if not re.search(r'자산총계|자산합계|총자산',compact):continue
                        rows=list(re.finditer(r'<TR\b[^>]*>.*?</TR>',table[0],re.S|re.I))
                        header=' '.join(re.sub('<[^>]*>',' ',r[0]) for r in rows[:2])
                        prefix=unicodedata.normalize('NFKC',re.sub('<[^>]*>',' ',xml[max(0,table.start()-1800):table.start()]))
                        ctx=re.sub(r'\s','',prefix);bs=ctx.rfind('재무상태표');other=max(ctx.rfind('손익계산서'),ctx.rfind('자본변동표'),ctx.rfind('현금흐름표'))
                        q3header=('2025-09-30' in dates(header) or re.search(r'2025\s*년.{0,20}3\s*분기',header))
                        q3caption=bs>other and '2025-09-30' in dates(ctx[bs:])
                        if q3header or q3caption:
                            matches.append({'receipt':receipt,'member':member,'headers':' '.join(header.split())[:300],
                                'context':' '.join(prefix.split())[-450:],'table_text':' '.join(text.split())[:700]})
    output[ticker]={'archives_scanned':len(archives),'tables_scanned':tables,'q3_asset_table_candidates':matches}
    totals.update(archives=len(archives),tables=tables,candidates=len(matches))
Path('reports/q3_balance_recheck_2026-11-29/raw_table_scan.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf-8')
print(dict(totals))
print([(t,len(d['q3_asset_table_candidates'])) for t,d in output.items() if d['q3_asset_table_candidates']])
