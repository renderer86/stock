"""Read dated primary financial tables, preserving accounting basis and units."""
import calendar
from datetime import date
import re
import unicodedata

from crawler_dart_financial_details import parse_amount


def norm(value):
    return re.sub(r"[\s\[\]()ㆍ·,.ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]","",unicodedata.normalize("NFKC",str(value)))


def dates(value):
    out=[]
    for y,m,d in re.findall(r"(20\d{2})\s*[.년/\-]\s*(\d{1,2})\s*[.월/\-]\s*(\d{1,2})",value):
        try:out.append(date(int(y),int(m),int(d)).isoformat())
        except ValueError:pass
    return out


def basis_of(table):
    # DART also puts section captions in P cells, outside TITLE tags.
    captions=list(re.finditer(r'(?<!\d)([2345])(?:-\d)?[.]\s*(연결\s*)?(?:재무제표(?!\s*주석)|재무상태표|포괄손익계산서|자본변동표|현금흐름표)',table.get('context','')))
    if captions:
        caption=captions[-1]
        if caption[1] in ['4','5'] and not caption[2]:return 'OFS'
        if caption[1] in ['2','3'] and caption[2]:return 'CFS'
    summaries=list(re.finditer(r'(연결|별도|개별)\s*요약\s*재무(?:제표|정보|상태표)',table.get('context','')))
    if summaries:return 'CFS' if summaries[-1][1]=='연결' else 'OFS'
    titles=table.get('titles',[])
    if titles:
        latest=titles[-1]
        if re.match(r'\s*[45](?:-\d)?\.',latest) and any(w in latest for w in ['재무','손익계산서','자본변동표','현금흐름표']) and '연결' not in latest:return 'OFS'
        if re.match(r'\s*[23](?:-\d)?\.',latest) and '연결' in latest and '재무' in latest:return 'CFS'
    context=table.get('context','')
    hits=list(re.finditer(r"(?:[가나다][.]\s*)?요약\s*(?:연결|별도|개별)?\s*재무(?:정보|제표|상태표)|(?<!연결)별도\s*재무|연결\s*재무(?:제표|상태표|정보|에)|(?:분기\s*)?연결\s*포괄",context))
    if hits:
        text=hits[-1].group()
        if '연결' in text:return 'CFS'
        if any(w in text for w in ['별도','개별','나.','다.']):return 'OFS'
    for title in reversed(table.get('titles',[])):
        if '연결' in title and '재무' in title:return 'CFS'
        if re.match(r'\s*[45](?:-\d)?\.',title) and '재무' in title:return 'OFS'
    return None


def scale_of(table):
    text=table.get('context','')+' '+' '.join(' '.join(r) for r in table['rows'][:2])
    matches=list(re.finditer(r'\(\s*단\s*위\s*[:：]\s*([^)]*)\)',text))
    if not matches:return None
    unit=re.sub(r'\s+','',matches[-1][1])
    if any(x in unit for x in ['USD','달러','EUR','GBP','위안','엔']):return None
    for word,value in [('억원',100000000),('백만원',1000000),('천원',1000),('원',1)]:
        if word in unit:return value
    return None


def column_dates(table,ncols):
    out={}
    for row in table['rows'][:8]:
        matches=[dates(cell) for cell in row]
        if sum(bool(v) for v in matches)>=2:
            shift=1 if len(row)==ncols-1 and matches[0] else 0
            out={i+shift:v[-1] for i,v in enumerate(matches) if v}
            break
    for row in table['rows'][:3]:
        for i,cell in enumerate(row[1:],1):
            year=re.search(r'(20\d{2})\s*년',cell)
            if year:
                quarter=re.search(r'([1-4])\s*분기',cell)
                explicit_month=re.search(r'20\d{2}\s*년\s*(\d{1,2})\s*월',cell)
                month=int(explicit_month[1]) if explicit_month else int(quarter[1])*3 if quarter else 6 if '반기' in cell else 12
                y=int(year[1]);out.setdefault(i,date(y,month,calendar.monthrange(y,month)[1]).isoformat())
    # Primary statement date lines precede the table rather than its cells.
    context=table.get('context','')
    headings=list(re.finditer(r'재\s*무\s*상\s*태\s*표',context))
    if headings:
        context_dates=dates(context[headings[-1].end():])
        columns=period_columns(table)
        labels=list(dict.fromkeys(columns.values()))
        if labels and len(context_dates)==len(labels):
            for col,label in columns.items():out.setdefault(col,context_dates[labels.index(label)])
        elif not out and len(context_dates)>=ncols-1:
            out=dict(enumerate(context_dates[-(ncols-1):],1))
    return out


def period_columns(table):
    for row in table['rows'][:4]:
        cols={i:cell for i,cell in enumerate(row) if i>0 and (re.search(r'제\s*\d+.*기',cell) or re.fullmatch(r'(?:당|전)(?:분기|반기|기)(?:말)?',norm(cell)))}
        if cols:return cols
    return {}


def income_ranges(table,ncols):
    for row in table['rows'][:2]:
        incorporated=next((dates(c)[0] for c in row if '설립일' in c and dates(c)),None)
        first_period={i:(incorporated,dates(c)[-1]) for i,c in enumerate(row) if i and incorporated
            and re.search(r'제\s*1\s*(?:\(당\))?\s*기',c) and dates(c) and '설립일' not in c}
        if first_period:return first_period
    for row in table['rows']:
        found=[dates(c) for c in row]
        if sum(len(v)==2 for v in found)>=2:
            shift=1 if len(row)==ncols-1 and len(found[0])==2 else 0
            return {i+shift:tuple(v) for i,v in enumerate(found) if len(v)==2 and v[0]<=v[1]}
    context=table.get('context','')
    headings=list(re.finditer(r'손\s*익\s*계\s*산\s*서',context))
    if not headings:return {}
    ds=dates(context[headings[-1].end():])
    pairs=[tuple(ds[i:i+2]) for i in range(0,len(ds)-1,2) if ds[i]<=ds[i+1]]
    columns=period_columns(table);labels=list(dict.fromkeys(columns.values()))
    if labels and len(pairs)==len(labels):return {col:pairs[labels.index(label)] for col,label in columns.items()}
    if len(pairs)==ncols-1:return dict(enumerate(pairs,1))
    if len(pairs)*2==ncols-1:return {2*(i+1):period for i,period in enumerate(pairs)}
    return {}


def field_for(label,income=False):
    label=re.sub(r'\(\s*주(?:석)?\s*\d+[\d,\s]*\)', '', label)
    text=norm(label)
    text=re.sub(r'^(?:[IVXLCDM]+|\d+)[.:]?','',text,flags=re.IGNORECASE)
    capital={'자산총계':'assets','자산합계':'assets','부채및자본총계':None,'부채총계':'liabilities',
        '자본총계':'equity','자본합계':'equity','자본금':'capital_stock',
        '지배기업의소유주에게귀속되는자본':'owners_equity','지배기업의소유주에게귀속되는지분':'owners_equity',
        '지배기업의소유주에게귀속되는자본총계':'owners_equity','지배기업의소유주지분':'owners_equity',
        '지배기업소유주지분':'owners_equity','지배주주지분':'owners_equity','비지배지분':'noncontrolling_equity','비지배주주지분':'noncontrolling_equity'}
    income_names={'매출액':'revenue','매출':'revenue','수익매출액':'revenue','영업수익':'revenue',
        '영업이익':'operating_income','영업이익손실':'operating_income','영업손실':'operating_income',
        '당기순이익':'net_income','당기순이익손실':'net_income','당기순손실':'net_income','당기순손익':'net_income',
        '분기순손실':'net_income','분기순이익':'net_income','분기순손익':'net_income','분기순이익손실':'net_income',
        '반기순손실':'net_income','반기순이익':'net_income','반기순손익':'net_income',
        '연결당기순이익손실':'net_income','연결당기순이익':'net_income','반기순이익손실':'net_income',
        '계속영업이익손실':'continuing_net_income','계속영업당기순이익손실':'continuing_net_income',
        '계속영업순이익손실':'continuing_net_income','계속영업순손실':'continuing_net_income','계속영업순이익':'continuing_net_income',
        '중단영업이익손실':'discontinued_net_income','중단영업당기순이익손실':'discontinued_net_income',
        '중단영업순이익손실':'discontinued_net_income','중단영업순손실':'discontinued_net_income','중단영업순이익':'discontinued_net_income',
        '법인세비용차감전순이익손실':'pretax_income','법인세비용차감전순이익':'pretax_income',
        '법인세비용차감전순손실':'pretax_income','법인세비용차감전계속영업손실':'pretax_income',
        '법인세차감전순이익':'pretax_income','법인세차감전순손실':'pretax_income','법인세차감전순이익손실':'pretax_income',
        '법인세차감전손실':'pretax_income','법인세차감전순손익':'pretax_income',
        '법인세비용차감전이익손실':'pretax_income','법인세비용차감전순손익':'pretax_income',
        '법인세비용수익':'income_tax_expense','법인세비용이익':'income_tax_expense','법인세비용':'income_tax_expense','법인세수익':'income_tax_expense',
        '지배기업의소유주':'owners_net_income','지배기업소유주지분':'owners_net_income','지배기업의소유주지분':'owners_net_income',
        '지배기업의소유주에게귀속되는당기순이익손실':'owners_net_income','지배기업소유주에게귀속되는당기순이익손실':'owners_net_income',
        '지배기업의소유주에게귀속되는당기순손실':'owners_net_income','지배기업의소유주에게귀속되는당기순이익':'owners_net_income',
        '지배주주지분':'owners_net_income','지배지분당기순손실':'owners_net_income','비지배지분':'noncontrolling_net_income','비지배주주지분':'noncontrolling_net_income'}
    matched=income_names.get(text) if income else capital.get(text)
    if matched or not income:return matched
    if any(s in text for s in ['포괄','주당']):return None
    if not any(s in text for s in ['법인세','세전']):
        if text.startswith('계속영업') and any(s in text for s in ['이익','손실','손익']):return 'continuing_net_income'
        if text.startswith('중단영업') and any(s in text for s in ['이익','손실','손익']):return 'discontinued_net_income'
    if any(s in text for s in ['순이익','순손실','순손익']):
        if '비지배' in text:
            if '계속영업' in text:return 'noncontrolling_continuing_net_income'
            if '중단영업' in text:return 'noncontrolling_discontinued_net_income'
            return 'noncontrolling_net_income'
        if any(s in text for s in ['지배기업','지배주주','지배지분']):
            if '계속영업' in text:return 'owners_continuing_net_income'
            if '중단영업' in text:return 'owners_discontinued_net_income'
            return 'owners_net_income'
    return None


def primary_table_facts(table,*,receipt,url,known_groups=None,basis_hint=None):
    titles=[re.sub(r'\s+','',t) for t in table.get('titles',[])]
    if not titles or not any('재무' in t for t in titles):return []
    if '주석' in titles[-1]:return []
    if table.get('statement_scope') in ['notes','CF','SCE']:return []
    basis=table.get('basis_hint') or basis_of(table) or basis_hint;scale=scale_of(table)
    if not basis or not scale:return []
    rows=table['rows'];ncols=max((len(r) for r in rows),default=0)
    if ncols<2:return []
    ranges=income_ranges(table,ncols) if table.get('statement_scope')!='BS' else {}
    col_dates=column_dates(table,ncols)
    income_dates={**col_dates,**{column:end for column,(_,end) in ranges.items()}}
    if not income_dates:return []
    last_title=titles[-1]
    by_column={};phase=table.get('statement_scope')=='IS' or '손익' in last_title and '계산서' in last_title;income_header=None;allocation=None
    for row in rows:
        if not row:continue
        label=row[0];normalized=norm(label)
        if any(x in normalized for x in ['매출액','영업수익','기간','계속영업']) and not '비용' in normalized:phase=True
        if '포괄' in normalized:income_header='comprehensive';allocation=None
        if any(prefix+suffix in normalized for prefix in ['당기','분기','반기'] for suffix in ['순이익손실의귀속','순이익의귀속','순손실의귀속','순손익의귀속','손익의귀속']):income_header='profit';allocation=None
        if any(dates(c) for c in row[1:]) and (normalized in ['기간','구분'] or '부터' in ' '.join(row)):
            # A summary table can report BS dates and separate income ranges.
            pass
        field=field_for(label,phase)
        if field in ['owners_net_income','noncontrolling_net_income']:
            allocation='owners' if field=='owners_net_income' else 'noncontrolling'
        if phase and income_header=='profit' and normalized in ['지배기업의소유주','지배기업소유주','지배기업지분','지배기업소유주지분','지배기업의소유주지분','비지배지분','비지배주주지분']:
            allocation='noncontrolling' if '비지배' in normalized else 'owners'
        if allocation and field in ['continuing_net_income','discontinued_net_income']:field=allocation+'_'+field
        if not field:continue
        if field in ['owners_net_income','noncontrolling_net_income'] and income_header=='comprehensive':continue
        for column,cell in enumerate(row[1:],1):
            active_dates=income_dates if phase else col_dates
            if column not in active_dates:continue
            value=parse_amount(cell)
            if value is None and cell.strip()=='-' and field in ['income_tax_expense','discontinued_net_income','owners_discontinued_net_income','noncontrolling_discontinued_net_income','noncontrolling_net_income','noncontrolling_equity']:value=0
            if value is None:continue
            end=active_dates[column]
            if any(any(s in r[column] for s in ['K-GAAP','KGAAP','일반기업회계기준']) for r in rows[:6] if len(r)>column):continue
            entry=by_column.setdefault(end,{'capital':{},'income':{},'evidence':{},'columns':set()})
            entry['columns'].add(column)
            kind='income' if phase else 'capital'
            amount=value*scale
            if field=='income_tax_expense' and normalized.endswith('법인세수익'):amount=-abs(amount)
            entry[kind][field]=amount
            entry['evidence'][field]={'receipt':receipt,'url':url,'table_index':table['index'],'column':column,'label':label,'cell':cell,'scale':scale}
    output=[]
    for end,entry in by_column.items():
        capital=entry['capital'];flows=entry['income']
        if all(k in capital for k in ['assets','liabilities','equity']):
            tolerance=2*scale
            if abs(capital['assets']-capital['liabilities']-capital['equity'])<=tolerance:
                for field,value in capital.items():
                    output.append({'basis':basis,'period_start':None,'period_end':end,'field':field,'value':value,'currency':'KRW',
                        'concept':'document_primary_table','dimensions':[],'match':'document','decimals':str(-len(str(scale))+1),
                        'context_id':f'table_{table["index"]}_column_{entry["evidence"][field]["column"]}','document_evidence':entry['evidence'][field]})
        if flows:
            groups=[(a,g) for (a,b),g in (known_groups or {}).items() if a and b==end]
            start,group=min(groups,key=lambda x:x[0]) if groups else (None,{'accounts':{}})
            matching_ranges=[ranges[c] for c in entry['columns'] if c in ranges]
            if matching_ranges:start,end=min(matching_ranges)
            if not start:continue
            accounts=group['accounts']
            anchors=sum(abs(value-accounts[field])<scale for field,value in {**capital,**flows}.items() if field in accounts)
            valid_bs=all(k in capital for k in ['assets','liabilities','equity']) and abs(capital['assets']-capital['liabilities']-capital['equity'])<=2*scale
            # Pretax profit belongs to continuing operations when a discontinued
            # operation is presented separately in the complete statement.
            after_tax=flows.get('continuing_net_income',flows.get('net_income'))
            valid_net=after_tax is not None and all(k in flows for k in ['pretax_income','income_tax_expense']) and abs(after_tax-flows['pretax_income']+flows['income_tax_expense'])<=2*scale
            if not valid_net and all(k in flows for k in ['net_income','continuing_net_income','discontinued_net_income']):
                valid_net=abs(flows['net_income']-flows['continuing_net_income']-flows['discontinued_net_income'])<=2*scale
            if not (valid_bs or valid_net or anchors>=2):continue
            if table.get('statement_scope')=='IS' and any('중단영업' in norm(r[0]) for r in rows if r) and all(k in flows for k in ['net_income','pretax_income','income_tax_expense']):
                if 'discontinued_net_income' not in flows and abs(flows['net_income']-flows['pretax_income']+flows['income_tax_expense'])<=2*scale:
                    flows['continuing_net_income']=flows['net_income'];flows['discontinued_net_income']=0
                    for field in ['continuing_net_income','discontinued_net_income']:
                        entry['evidence'][field]={'receipt':receipt,'url':url,'table_index':table['index'],'column':None,
                            'scale':scale,'derivation':'net_profit_equals_continuing_pretax_profit_less_tax'}
            if table.get('basis_hint') and table.get('statement_scope')=='IS' and 'net_income' in flows:
                has_disc=any('중단영업' in norm(r[0]) for r in rows if r)
                if not has_disc:
                    flows['continuing_net_income']=flows['net_income'];flows['discontinued_net_income']=0
                    for field in ['continuing_net_income','discontinued_net_income']:
                        entry['evidence'][field]={'receipt':receipt,'url':url,'table_index':table['index'],'column':None,
                            'scale':scale,'derivation':'no_discontinued_operation_in_complete_audited_income_statement'}
            for field,value in flows.items():
                output.append({'basis':basis,'period_start':start,'period_end':end,'field':field,'value':value,'currency':'KRW',
                    'concept':'document_primary_table','dimensions':[],'match':'document','decimals':str(-len(str(scale))+1),
                        'context_id':f'table_{table["index"]}_column_{entry["evidence"][field]["column"]}','document_evidence':entry['evidence'][field]})
    return output


def sce_table_facts(table,*,receipt,url,known_groups,basis_hint=None):
    from datetime import timedelta
    if table.get('statement_scope')!='SCE':return []
    basis=table.get('basis_hint') or basis_of(table) or basis_hint;scale=scale_of(table)
    if basis!='CFS' or not scale:return []
    rows=table['rows'];headers=[]
    for row in rows:
        if row and dates(row[0]):break
        headers.append(row)
    width=max((len(r) for r in headers),default=0)
    columns={}
    components={'자본금','자본잉여금','주식발행초과금','이익잉여금','이익잉여금결손금','미처리결손금','결손금',
        '기타자본','기타자본항목','기타자본구성요소','기타포괄손익누계액','기타포괄손익','자기주식','기타포괄손익누계액'}
    for col in range(1,width):
        names=[norm(r[col]) for r in headers if len(r)>col and r[col].strip()]
        if not names:continue
        leaf=names[-1];parent=any('지배' in n and '비지배' not in n for n in names)
        if any('비지배' in n for n in names):columns[col]='minority'
        elif parent and (leaf in ['합계','소계'] or '소유주' in leaf or '지배주주' in leaf):columns[col]='owner'
        elif leaf in components:columns[col]='component'
        elif any(x in leaf for x in ['총계','자본합계']) or leaf=='합계' and not parent:columns[col]='total'
    out=[];active=None
    for row in rows[len(headers):]:
        if not row:continue
        stamp=dates(row[0]);label=norm(row[0])
        income=any(s in label for s in ['당기순이익','당기순손실','분기순이익','반기순이익']) and '포괄' not in label
        if stamp:
            active=stamp[0]
            balance_end=(date.fromisoformat(active)-timedelta(days=1)).isoformat() if '기초' in label else active
            start,end=None,balance_end;total_field,owner_field,minority_field='equity','owners_equity','noncontrolling_equity'
        elif income and active:
            possible=[(a,b) for a,b in known_groups if a and (a==active or a==(date.fromisoformat(active)+timedelta(days=1)).isoformat())]
            if not possible:continue
            start,end=max(possible,key=lambda p:p[1]);total_field,owner_field,minority_field='net_income','owners_net_income','noncontrolling_net_income'
        else:continue
        expected=known_groups.get((start,end),{}).get('accounts',{}).get(total_field)
        amounts={};parts=[];cells={}
        for col,kind in columns.items():
            if len(row)<=col:continue
            value=parse_amount(row[col])
            if value is None and row[col].strip()=='-':value=0
            if value is None:continue
            value*=scale
            evidence={'receipt':receipt,'url':url,'table_index':table['index'],'column':col,'label':row[0],'cell':row[col],'scale':scale}
            if kind=='component':parts.append((value,evidence))
            else:amounts[kind]=value;cells[kind]=evidence
        whole=amounts.get('total',expected);owner=amounts.get('owner')
        if whole is None:continue
        if expected is not None and abs(expected-whole)>2*scale:continue
        if parts and (owner is None or abs(owner+amounts.get('minority',0)-whole)>2*scale):
            component_owner=sum(v for v,_ in parts)
            if abs(component_owner+amounts.get('minority',0)-whole)<=2*scale:
                owner=component_owner;cells['owner']={'components':[e for _,e in parts]}
        if owner is None or abs(owner+amounts.get('minority',0)-whole)>2*scale:continue
        for field,value,cell in [(total_field,whole,cells.get('total')), (owner_field,owner,cells.get('owner')),
                                 (minority_field,amounts.get('minority'),cells.get('minority'))]:
            if value is None or cell is None:continue
            out.append({'basis':basis,'period_start':start,'period_end':end,'field':field,'value':value,'currency':'KRW',
                'concept':'document_reconciled_SCE','dimensions':[],'match':'document','decimals':str(-len(str(scale))+1),
                'context_id':f'table_{table["index"]}_sce','document_evidence':cell})
    return out
