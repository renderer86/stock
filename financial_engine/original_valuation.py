"""Reconstruct exact twelve-month returns from dated original filing facts."""
from collections import defaultdict, deque
from datetime import date, timedelta
import calendar
import gzip
import json
from pathlib import Path
import re

from financial_engine.valuation import evaluate_returns, component_identity_issues

INCOME=("net_income","owners_net_income","continuing_net_income","discontinued_net_income")
CAPITAL=("assets","equity","owners_equity")


def year_before(end):
    return date(end.year-1,end.month,min(end.day,calendar.monthrange(end.year-1,end.month)[1]))


def filing_end(filing):
    match=re.search(r"\((\d{4})\.(\d{2})\)",filing.get("report_nm",""))
    if not match:return None
    y,m=map(int,match.groups())
    return date(y,m,calendar.monthrange(y,m)[1]).isoformat()


def rank(fact):
    if fact.get('concept')=='document_reconciled_SCE':return 8
    if fact.get('match')=='audit_document':return 7
    if fact.get('concept')=='document_explicit_owner_profit':return 6
    if fact.get("match")=="document":return 5
    if fact.get("dimensions"):return 2
    concept=fact["concept"].lower()
    if fact.get("match")=="id":return 4
    if "attributable" in concept and fact["field"] in {"net_income","continuing_net_income","discontinued_net_income"}:return 0
    return 1


def statement_groups(filings,basis):
    groups={}
    conflicts=[]
    for filing in sorted(filings,key=lambda f:f["rcept_no"]):
        candidates=defaultdict(list)
        for fact in filing.get("facts",[]):
            if fact['period_end'].replace('-','')>filing.get('rcept_dt',filing['rcept_no'][:8]):continue
            if fact["basis"]==basis and fact["currency"]=="KRW" and fact.get("value") is not None and rank(fact):
                candidates[(fact["period_start"],fact["period_end"],fact["field"])].append(fact)
        per_period=defaultdict(dict)
        evidence=defaultdict(dict)
        for (start,end,field),facts in candidates.items():
            best=max(rank(f) for f in facts)
            preferred=[f for f in facts if rank(f)==best]
            precision=max(int(f.get('decimals','0')) if str(f.get('decimals','')).lstrip('-').isdigit() else 0 for f in preferred)
            preferred=[f for f in preferred if (int(f.get('decimals','0')) if str(f.get('decimals','')).lstrip('-').isdigit() else 0)==precision]
            amounts={f["value"] for f in preferred}
            if len(amounts)!=1:
                conflicts.append({"receipt":filing["rcept_no"],"start":start,"end":end,"field":field,"values":sorted(amounts)})
                continue
            per_period[(start,end)][field]=next(iter(amounts))
            evidence[(start,end)][field]={"receipt":filing["rcept_no"],"url":filing["dart_url"],
                "concepts":sorted({f["concept"] for f in preferred}),"contexts":sorted({f["context_id"] for f in preferred})}
            cells=[f['document_evidence'] for f in preferred if f.get('document_evidence')]
            if cells:evidence[(start,end)][field]['document_cells']=cells
        for (start,end),values in per_period.items():
            declared_disc=any(f['basis']==basis and f['field']=='discontinued_net_income'
                and f['period_start']==start and f['period_end']==end for f in filing.get('facts',[]))
            if start and all(k in values for k in ['net_income','owners_net_income']):
                documentary=all(evidence[(start,end)].get(k,{}).get('document_cells') for k in ['net_income','owners_net_income'])
                if documentary and values.get('noncontrolling_net_income') is not None and values['owners_net_income']+values['noncontrolling_net_income']!=values['net_income']:
                    values['noncontrolling_net_income']=values['net_income']-values['owners_net_income']
                    evidence[(start,end)]['noncontrolling_net_income']={'receipt':filing['rcept_no'],'url':filing['dart_url'],
                        'derivation':'documented_total_minus_documented_owner_profit'}
            # A unique explicit SCE allocation can correct an issuer's IS tag.
            for total,owner,minority in [("net_income","owners_net_income","noncontrolling_net_income"),("equity","owners_equity","noncontrolling_equity")]:
                if total not in values:continue
                if all(k in values for k in [owner,minority]) and values[owner]+values[minority]==values[total]:continue
                choices={k:{f["value"] for f in candidates.get((start,end,k),[]) if rank(f)==2} for k in [owner,minority]}
                for k in choices:
                    if k in values:choices[k].add(values[k])
                solutions={(o,n) for o in choices[owner] for n in choices[minority] if o+n==values[total]}
                if len(solutions)==1:
                    o,n=next(iter(solutions));values.update({owner:o,minority:n})
                    for k in [owner,minority]:evidence[(start,end)][k]={"receipt":filing["rcept_no"],"url":filing["dart_url"],"derivation":"unique_reconciled_SCE_allocation"}
            owner="owners_net_income" if start else "owners_equity"
            total="net_income" if start else "equity"
            minority="noncontrolling_net_income" if start else "noncontrolling_equity"
            kind="income" if start else "capital"
            components=[v for k,v in values.items() if k.startswith(f"_component_{kind}_")]
            unhandled=any(v for k,v in values.items() if k.startswith(f"_unhandled_{kind}_"))
            if total in values and components and not unhandled and (owner not in values
                    or values[owner]+values.get(minority,0)!=values[total]):
                tolerance=0
                for key in [total,minority,*[k for k in values if k.startswith(f"_component_{kind}_")]]:
                    facts=candidates.get((start,end,key),[])
                    if facts:
                        decimals=[int(f["decimals"]) for f in facts if str(f.get("decimals","")).lstrip("-").isdigit()]
                        tolerance+=10**(-min(decimals))/2 if decimals else 0
                if abs(sum(components)+values.get(minority,0)-values[total])<=tolerance:
                    values[owner]=sum(components)
                    evidence[(start,end)][owner]={"receipt":filing["rcept_no"],"url":filing["dart_url"],"derivation":"complete_SCE_components_reconciled_to_total","rounding_tolerance_krw":tolerance}
            if not start:
                if "owners_equity" not in values and all(k in values for k in ["equity","noncontrolling_equity"]):
                    values["owners_equity"]=values["equity"]-values["noncontrolling_equity"]
            else:
                for total,part in [('continuing_net_income','continuing_net_income'),('discontinued_net_income','discontinued_net_income')]:
                    owner='owners_'+part;minority='noncontrolling_'+part
                    if owner in values and minority in values:values[total]=values[owner]+values[minority]
                    elif basis=='OFS' and owner in values:values[total]=values[owner]
                if 'owners_net_income' not in values and 'owners_continuing_net_income' in values:
                    if 'owners_discontinued_net_income' in values:values['owners_net_income']=values['owners_continuing_net_income']+values['owners_discontinued_net_income']
                    elif values.get('discontinued_net_income')==0:values['owners_net_income']=values['owners_continuing_net_income']
                if "net_income" not in values and all(k in values for k in ["owners_net_income","noncontrolling_net_income"]):
                    values["net_income"]=values["owners_net_income"]+values["noncontrolling_net_income"]
                if "owners_net_income" not in values and all(k in values for k in ["net_income","noncontrolling_net_income"]):
                    values["owners_net_income"]=values["net_income"]-values["noncontrolling_net_income"]
                if "discontinued_net_income" not in values and "net_income" in values:
                    if not declared_disc:values["discontinued_net_income"]=0
                    elif "continuing_net_income" in values:values["discontinued_net_income"]=values["net_income"]-values["continuing_net_income"]
                if "continuing_net_income" not in values and all(k in values for k in ["net_income","discontinued_net_income"]):
                    values["continuing_net_income"]=values["net_income"]-values["discontinued_net_income"]
                if not declared_disc and all(k in values for k in ["net_income","pretax_income","income_tax_expense"]):
                    if values["pretax_income"]-values["income_tax_expense"]==values["net_income"]:
                        values["continuing_net_income"]=values["net_income"]
                if "net_income" not in values and all(k in values for k in ["continuing_net_income","discontinued_net_income"]):
                    values["net_income"]=values["continuing_net_income"]+values["discontinued_net_income"]
                if not declared_disc and 'net_income' in values:
                    values['discontinued_net_income']=0
                    values['continuing_net_income']=values['net_income']
            if basis=="OFS":
                for owner,total in [("owners_equity","equity"),("owners_net_income","net_income")]:
                    if total in values:values[owner]=values[total]
                values.pop("noncontrolling_net_income",None);values.pop("noncontrolling_equity",None)
            values["_reported_noncontrolling_net_income"]=values.get("noncontrolling_net_income")
            values["_reported_noncontrolling_equity"]=values.get("noncontrolling_equity")
            key=(start,end)
            old=groups.setdefault(key,{"accounts":{},"evidence":{}})
            if start and not declared_disc and old['accounts'].get('discontinued_net_income'):
                # A later summary repeats annual total profit without repeating
                # the annual discontinued-operation breakdown.
                if old['accounts'].get('net_income')==values.get('net_income'):
                    values['discontinued_net_income']=old['accounts']['discontinued_net_income']
                    values['continuing_net_income']=values['net_income']-values['discontinued_net_income']
                elif 'net_income' in values:
                    for field in ['continuing_net_income','discontinued_net_income']:
                        values.pop(field,None);old['accounts'].pop(field,None)
            old["accounts"].update(values);old["evidence"].update(evidence[(start,end)])
            old["latest_receipt"]=filing["rcept_no"]
    for group in groups.values():
        for field in ['noncontrolling_net_income','noncontrolling_equity']:
            group['accounts']['_reported_'+field]=group['accounts'].get(field)
    return groups,conflicts


def consolidation_transition(filings,documents):
    current=[]
    for f in filings:
        end=filing_end(f)
        if end and any(x['basis']=='CFS' and x['field']=='assets' and x['period_end']==end for x in f.get('facts',[])):
            current.append(end)
    if not current:return None
    first_year=int(min(current)[:4])
    docs={d['receipt']:d for d in (documents or {}).get('filings',[]) if d.get('receipt')}
    for f in filings:
        if '사업보고서' not in f.get('report_nm','') or filing_end(f)!=f'{first_year-1}-12-31':continue
        if any(x['basis']=='CFS' for x in f.get('facts',[])):continue
        for snippet in docs.get(f['rcept_no'],{}).get('consolidation_excerpts',[]):
            if re.search(r'2[.]연결재무제표.{0,40}해당사항(?:이)?없',re.sub(r'\s','',snippet)):
                return {'first_consolidated_fiscal_year':first_year,'prior_separate_receipt':f['rcept_no'],
                    'scope_evidence':snippet,'source':'https://dart.fss.or.kr/info/main.do?menu=410'}
    return None


def reporting_due(filings,as_of,is_reit=False,interim_days=45):
    regular=[f for f in filings if filing_end(f) and "제출기한" not in f["report_nm"]]
    annual=sorted({filing_end(f) for f in regular if "사업보고서" in f["report_nm"]})
    short_cycle=any((date.fromisoformat(b)-date.fromisoformat(a)).days<300 for a,b in zip(annual,annual[1:]))
    schedule={12:90,3:interim_days,6:interim_days,9:interim_days}
    if is_reit or short_cycle:
        schedule={}
        for f in regular:
            end=filing_end(f)
            schedule[int(end[5:7])]=90 if "사업보고서" in f["report_nm"] else interim_days
    due=[]
    for y in range(as_of.year-2,as_of.year+1):
        for month,days in schedule.items():
            end=date(y,month,calendar.monthrange(y,month)[1])
            deadline=date(y+1,3,31) if month==12 and days==90 else end+timedelta(days=days)
            while deadline.weekday()>=5:deadline+=timedelta(days=1)
            if deadline<=as_of:due.append(end.isoformat())
    return max(due,default=None),schedule


def reconstruct_income(groups,start,end):
    """A path of signed intervals has exact, non-overlapping net coverage."""
    graph=defaultdict(list)
    for (a,b),group in groups.items():
        values=group["accounts"]
        if not a or not all(k in values for k in INCOME) or component_identity_issues(values):continue
        b=(date.fromisoformat(b)+timedelta(days=1)).isoformat()
        graph[a].append((b,1,(a,b),group));graph[b].append((a,-1,(a,b),group))
    finish=(date.fromisoformat(end)+timedelta(days=1)).isoformat()
    queue=deque([(start,[]) ]);visited={start}
    while queue:
        node,path=queue.popleft()
        if node==finish:return path
        for target,sign,interval,group in sorted(graph[node],key=lambda e:(-int(e[3]["latest_receipt"]),e[0])):
            if target in visited:continue
            visited.add(target);queue.append((target,[*path,(sign,interval,group)]))
    return None


def bridge_preconsolidation(groups,filings,documents):
    receipts={f["rcept_no"]:f for f in filings}
    for doc in (documents or {}).get("filings",[]):
        receipt=doc.get("receipt");filing=receipts.get(receipt)
        if not filing:continue
        excerpts=doc.get("consolidation_excerpts",[])
        explicit=None;nonapplicable=False
        for snippet in excerpts:
            compact=re.sub(r'[\s()]','',snippet)
            direct=re.search(r'연결대상(?:인)?종속(?:기업|회사)(?:이|가|는|은)?없',compact)
            zero_summary=re.search(r'연결에포함된기업수[-0]+2[.]연결재무제표',compact)
            zero_companies=re.search(r'연결대상회사수.{0,90}상장[-0]+비상장[-0]+합계[-0]+',compact)
            no_company_detail=re.search(r'연결대상종속회사현황상세.{0,45}해당사항(?:이)?없',compact)
            empty_company_detail=re.search(r'연결대상종속회사현황상세.{0,150}[-]{7,}(?:.{0,45}해당사항(?:이)?없|2[.]계열회사현황)',compact)
            if direct or zero_summary or zero_companies or no_company_detail or empty_company_detail:explicit=snippet;break
            if re.search(r'2[.]연결재무제표(?:당사는(?:사업|분기|반기)보고서제출일현재|본보고서작성기준일현재|-)?해당사항(?:이)?없',compact):
                explicit=snippet;nonapplicable=True
        if not explicit:continue
        end=filing_end(filing)
        if end is None:
            end=max((x['period_end'] for x in filing.get('facts',[]) if x['period_start'] is None and x['field']=='assets'
                and x['period_end'].replace('-','')<=receipt[:8]),default=None)
        if not end:continue
        if any(f["basis"]=="CFS" and f["field"]=="assets" and f["period_end"]==end for f in filing.get("facts",[])):continue
        separate,_=statement_groups([filing],"OFS")
        balance=separate.get((None,end),{}).get('accounts',{})
        comparative=groups.get((None,end),{}).get('accounts',{})
        corroborated_balance=all(k in balance and k in comparative and balance[k]==comparative[k] for k in ['assets','equity'])
        disposed_scope=any('종속기업' in snippet and '처분' in snippet and '개별재무제표' in snippet for snippet in excerpts)
        for (start,period_end),g in separate.items():
            if period_end!=end:continue
            current=groups.get((start,period_end),{}).get("accounts",{})
            anchors=[k for k in ["equity","net_income","owners_net_income"] if k in current and k in g["accounts"]]
            if nonapplicable and not anchors and (not corroborated_balance or disposed_scope):continue
            if any(current[k]!=g["accounts"][k] for k in anchors):continue
            if current.get("noncontrolling_equity",0)!=0 or current.get("noncontrolling_net_income",0)!=0:continue
            entry=groups.setdefault((start,period_end),{"accounts":{},"evidence":{},"latest_receipt":receipt})
            for field,value in g["accounts"].items():
                if field.startswith("_") or field in entry["accounts"]:continue
                entry["accounts"][field]=value
                entry["evidence"][field]={**g["evidence"].get(field,{}),"receipt":receipt,"url":doc["dart_url"],
                    "derivation":"verified_preconsolidation_separate_statement","scope_evidence":explicit}
            entry["accounts"]["_reported_noncontrolling_net_income"]=0
            entry["accounts"]["_reported_noncontrolling_equity"]=0


def original_metric(payload,as_of,*,is_reit=False,preferred_basis=None,documents=None,supplements=None):
    filings=[f for f in payload["filings"] if f.get("xbrl_status")=="000" and f.get("rcept_dt","")<=as_of.strftime("%Y%m%d")]
    if not filings:
        filings=[f for f in (supplements or {}).get('filings',[]) if f.get('rcept_dt',f['rcept_no'][:8])<=as_of.strftime('%Y%m%d')]
    if not filings:return None
    dated=[(filing_end(f),f) for f in filings if filing_end(f)]
    if not dated:
        dated=[(x['period_end'],f) for f in filings for x in f.get('facts',[]) if x['field']=='assets' and x['period_start'] is None
            and x['period_end'].replace('-','')<=f.get('rcept_dt',f['rcept_no'][:8])]
    if not dated:return None
    latest_end=max(e for e,f in dated)
    latest_filings=[f for e,f in dated if e==latest_end]
    available={f["basis"] for filing in latest_filings for f in filing["facts"] if f["currency"]=="KRW" and f["period_end"]==latest_end}
    if not available:return {"unsupported_currency":True,"currencies":sorted({c for f in latest_filings for c in f.get("currencies",[])})}
    basis="CFS" if "CFS" in available else "OFS"
    combined={f['rcept_no']:{**f,'facts':list(f['facts'])} for f in filings}
    for f in (supplements or {}).get('filings',[]):
        if f.get('rcept_dt',f['rcept_no'][:8])>as_of.strftime('%Y%m%d'):continue
        if f['rcept_no'] in combined:combined[f['rcept_no']]['facts'].extend(f['facts'])
        else:combined[f['rcept_no']]=f
    groups,conflicts=statement_groups(list(combined.values()),basis)
    if basis=="CFS":bridge_preconsolidation(groups,list(combined.values()),documents)
    transition=consolidation_transition(filings,documents) if basis=='CFS' else None
    extension=bool(transition and as_of.year in [transition['first_consolidated_fiscal_year'],transition['first_consolidated_fiscal_year']+1])
    required,schedule=reporting_due(filings,as_of,is_reit,60 if extension else 45)
    end=date.fromisoformat(latest_end);opening=year_before(end);start=(opening+timedelta(days=1)).isoformat()
    capital_start=groups.get((None,opening.isoformat()),{}).get("accounts",{})
    capital_end=groups.get((None,latest_end),{}).get("accounts",{})
    path=reconstruct_income(groups,start,latest_end)
    income={k:sum(sign*g["accounts"][k] for sign,_,g in path) for k in INCOME} if path is not None else {}
    history_start=(date.fromisoformat(min(a for _,(a,_),_ in path))-timedelta(days=1)).isoformat() if path else opening.isoformat()
    history=[g["accounts"] for (a,b),g in groups.items() if a is None and history_start<=b<=latest_end]
    result=evaluate_returns(capital_start,capital_end,income,period_end=latest_end,basis=basis,method="ttm_reconstructed",capital_history=history)
    if required and latest_end<required:
        result["quality_reasons"].append("stale_report");result["eligible"]=False
    result.update(corp_code=payload["corp_code"],required_period_end=required,latest_available_period_end=latest_end,
        period_start=start,period_end=latest_end,balance_start=opening.isoformat(),balance_end=latest_end,
        start_assets=capital_start.get("assets"),start_owners_equity=capital_start.get("owners_equity"),
        clean_roe_history=[],report_code="original",fiscal_year=end.year,fiscal_month=12,
        reporting_schedule={str(k):v for k,v in schedule.items()},
        capital_inputs={label:{"period_end":p if accounts else None,"expected_period_end":p,**{k:accounts.get(k) for k in CAPITAL}}
            for label,p,accounts in [("start",opening.isoformat(),capital_start),("end",latest_end,capital_end)]},
        income_inputs={f"segment_{i+1}":{"coefficient":sign,"period_start":a,"period_end":(date.fromisoformat(b)-timedelta(days=1)).isoformat(),
            **{k:g["accounts"][k] for k in INCOME}} for i,(sign,(a,b),g) in enumerate(path or [])},
        financials={"source":"OpenDART original XBRL","basis":basis,"period_end":latest_end,
            "assets":capital_end.get("assets"),"liabilities":capital_end.get("liabilities")})
    # All TTM flows must cover the same reconstructed intervals as owner earnings.
    for field in ("revenue", "operating_income"):
        if path and all(g["accounts"].get(field) is not None for _, _, g in path):
            result["financials"][field + "_ttm"] = sum(sign * g["accounts"][field] for sign, _, g in path)
    result["original_evidence"]={"latest_filings":[{"receipt":f["rcept_no"],"url":f["dart_url"],"sha256":f["archive_sha256"]} for f in latest_filings],
        "capital":{label:groups.get((None,p),{}).get("evidence",{}) for label,p in [("start",opening.isoformat()),("end",latest_end)]},
        "income_segments":[{"coefficient":sign,"start":a,"end_exclusive":b,"fields":g["evidence"]} for sign,(a,b),g in path or []],
        "candidate_conflicts":conflicts}
    if extension:result['filing_deadline_extension']=transition
    issues=[{"scope":scope,**i} for scope,values in [("start_capital",capital_start),("end_capital",capital_end)] for i in component_identity_issues(values,capital_only=True)]
    for scope,values in [('start_capital',capital_start),('end_capital',capital_end)]:
        if all(k in values for k in ['assets','liabilities','equity']):
            difference=values['assets']-values['liabilities']-values['equity']
            if abs(difference)>max(1000000,abs(values['assets'])*0.01):
                issues.append({'scope':scope,'fields':['assets','liabilities','equity'],'difference':difference})
    if issues:
        result["financial_integrity_issues"]=issues;result["quality_reasons"].append("unreconciled_financial_components");result["eligible"]=False
        result["roe_pct"]=None;result["roa_pct"]=None
    if path is None:
        result["original_evidence"]["available_income_periods"]=[{"start":a,"end":b,"missing":[k for k in INCOME if k not in g["accounts"]]} for (a,b),g in groups.items() if a and b>=opening.isoformat()]
    latest_flows=[(a,g) for (a,b),g in groups.items() if a and b==latest_end]
    if latest_flows:
        reported_start,reported=min(latest_flows,key=lambda pair:pair[0])
        prior=groups.get((year_before(date.fromisoformat(reported_start)).isoformat(),opening.isoformat()),{}).get('accounts',{})
        for field in ['revenue','operating_income']:
            current=reported['accounts'].get(field);previous=prior.get(field)
            result['financials'][field+'_ytd']=current
            result['financials'][field+'_yoy_pct']=round((current/previous-1)*100,4) if current is not None and previous is not None and previous>0 else None
    return result


class OriginalReportStore:
    def __init__(self,data_dir):self.data_dir=Path(data_dir);self.cache={}

    def metric(self,ticker,corp,as_of,is_reit=False):
        key=(ticker,corp,as_of,is_reit)
        if key in self.cache:return self.cache[key]
        path=self.data_dir/'valuation_original_facts'/f'{ticker}.json.gz'
        if not path.exists():return None
        payload=json.loads(gzip.decompress(path.read_bytes()))
        if corp and payload.get('corp_code')!=corp:return None
        def load(folder):
            p=self.data_dir/folder/f'{ticker}.json.gz'
            return json.loads(gzip.decompress(p.read_bytes())) if p.exists() else None
        documents=load('valuation_original_documents') or {'filings':[]}
        documents={**documents,'filings':[*documents['filings'],*[f for folder in ['valuation_original_prospectuses','valuation_original_external_audits'] for f in (load(folder) or {}).get('filings',[])]]}
        result=original_metric(payload,as_of,is_reit=is_reit,documents=documents,supplements=load('valuation_original_supplements'))
        if result:
            result['sources']=[f'{folder}/{ticker}.json.gz' for folder in ['valuation_original_facts','valuation_original_documents',
                'valuation_original_supplements','valuation_original_prospectuses','valuation_original_external_audits','valuation_original_parent_balances',
                'valuation_original_basis_adjustments'] if (self.data_dir/folder/f'{ticker}.json.gz').exists()]
        self.cache[key]=result
        return result
