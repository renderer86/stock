"""Audit deficient valuations against original DART XBRL filing packages."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta
from decimal import Decimal, InvalidOperation
import gzip
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import requests

from build_valuation_metrics import SPECS, read_json, valuation_account_id, valuation_account_name
from collector_common import atomic_write_json, utc_now_iso
from crawler_dart_financial_details import normalize_account_id, normalize_text
from env_loader import load_env_file

X = "{http://www.xbrl.org/2003/instance}"
D = "{http://xbrl.org/2006/xbrldi}"
LINK = "{http://www.xbrl.org/2003/linkbase}"
XLINK = "{http://www.w3.org/1999/xlink}"
BASIS_AXIS = "ConsolidatedAndSeparateFinancialStatementsAxis"
EQUITY_AXIS = "ComponentsOfEquityAxis"
BASE = "https://opendart.fss.or.kr/api/"


def today_kst():
    return datetime.now(timezone(timedelta(hours=9))).date().isoformat()


def target_codes(data_dir):
    """Keep audited issuers refreshed and discover newly deficient valuations."""
    data_dir=Path(data_dir)
    codes={p.name[:6] for p in (data_dir/'valuation_original_facts').glob('*.json.gz')}
    for ticker,metric in read_json(data_dir/'valuation_metrics.json').get('metrics',{}).items():
        if set(metric.get('quality_reasons',[])) & {'missing_capital','missing_income','stale_report','unverified_reporting_period','non_annual_reporting_period','balance_period_mismatch','unreconciled_financial_components'}:
            codes.add(metric.get('financial_ticker',ticker))
    return codes


def local(name):
    return name.rsplit("}", 1)[-1].rsplit(":", 1)[-1]


def label_map(archive):
    labels = {}
    for name in archive.namelist():
        if not name.endswith("_lab-ko.xml"):
            continue
        root = ET.fromstring(archive.read(name))
        for link in root.iter(LINK + "labelLink"):
            locs = {e.get(XLINK+"label"): e.get(XLINK+"href", "").split("#")[-1] for e in link.findall(LINK+"loc")}
            resources = {e.get(XLINK+"label"): e.text for e in link.findall(LINK+"label") if e.text}
            for arc in link.findall(LINK+"labelArc"):
                concept, text = locs.get(arc.get(XLINK+"from")), resources.get(arc.get(XLINK+"to"))
                if concept and text:
                    labels.setdefault(concept, set()).add(text)
    return labels


def extract_facts(content, corp_code):
    """Keep explicit periods, basis and dimensions; never flatten components."""
    output, currencies = [], set()
    spec_ids={field:{normalize_account_id(i) for i in spec["ids"]} for field,spec in SPECS.items()}
    spec_aliases={field:{normalize_text(a) for a in spec["aliases"]} for field,spec in SPECS.items()}
    with ZipFile(BytesIO(content)) as archive:
        labels = label_map(archive)
        instances = [n for n in archive.namelist() if n.endswith(".xbrl") and f"entity{corp_code}_" in Path(n).name]
        if not instances:
            raise ValueError("No instance matching filing corporation")
        for name in instances:
            root = ET.fromstring(archive.read(name))
            namespace_map = dict(re.findall(rb'xmlns:([^=\s]+)="([^"]+)"', archive.read(name)[:18000]))
            prefixes = {v.decode(): k.decode() for k,v in namespace_map.items()}
            units = {}
            for unit in root.findall(X+"unit"):
                measure = unit.findtext(X+"measure")
                if measure:
                    units[unit.get("id")] = local(measure)
            contexts = {}
            has_consolidated = any(local(m.text or "") == "ConsolidatedMember" for m in root.iter(D+"explicitMember"))
            for context in root.findall(X+"context"):
                if context.find(".//"+D+"typedMember") is not None:
                    continue
                dims = [(local(m.get("dimension", "")), local(m.text or "")) for m in context.iter(D+"explicitMember")]
                basis_member = next((v for k,v in dims if k == BASIS_AXIS), None)
                basis = {"ConsolidatedMember":"CFS", "SeparateMember":"OFS"}.get(basis_member)
                if basis is None and basis_member is None and not has_consolidated:
                    basis = "OFS"
                if basis is None:
                    continue
                dims = [(k,v) for k,v in dims if k != BASIS_AXIS]
                if any(k != EQUITY_AXIS for k,v in dims):
                    continue
                period = context.find(X+"period")
                end = period.findtext(X+"instant") or period.findtext(X+"endDate") if period is not None else None
                start = period.findtext(X+"startDate") if period is not None else None
                if not end:
                    continue
                contexts[context.get("id")] = {"basis":basis,"period_start":start,"period_end":end,"dimensions":dims}
            for fact in root:
                ctx = contexts.get(fact.get("contextRef"))
                if ctx is None:
                    continue
                currency = units.get(fact.get("unitRef"))
                if currency not in {"KRW","USD","EUR","GBP","CNY","JPY"}:
                    continue
                currencies.add(currency)
                tag = local(fact.tag)
                ns = fact.tag[1:].split("}",1)[0] if fact.tag.startswith("{") else ""
                prefix = prefixes.get(ns, "")
                concept = f"{prefix}_{tag}"
                names = labels.get(concept, set())
                normalized_names={normalize_text(valuation_account_name(n)) for n in names}
                fields = set()
                matches={}
                for field,spec in SPECS.items():
                    if valuation_account_id(concept) in spec_ids[field]:fields.add(field);matches[field]="id"
                    elif normalized_names & spec_aliases[field]:
                        if "comprehensive" in concept.lower() and field in {"net_income","owners_net_income","continuing_net_income","discontinued_net_income"}:continue
                        fields.add(field);matches[field]="label"
                if tag in {"ProfitLoss", "Equity"} and ctx["dimensions"]:
                    member = ctx["dimensions"][-1][1]
                    allocation = {"EquityAttributableToOwnersOfParentMember":"owners", "NoncontrollingInterestsMember":"noncontrolling"}.get(member)
                    fields = {("owners_net_income" if allocation=="owners" else "noncontrolling_net_income") if tag=="ProfitLoss"
                              else ("owners_equity" if allocation=="owners" else "noncontrolling_equity")} if allocation else set()
                    if not allocation:
                        components={"IssuedCapitalMember","SharePremiumMember","RetainedEarningsMember","CapitalSurplusMember",
                            "OtherComponentsOfEquityMember","ElementsOfOtherStockholdersEquityMember","TreasurySharesMember",
                            "AccumulatedOtherComprehensiveIncomeMember","OtherReservesMember",
                            "OtherComprehensiveIncomeLossAccumulatedAmountMember","CapitalAdjustmentsMember"}
                        kind="capital" if tag=="Equity" else "income"
                        fields={f"_component_{kind}_{member}"} if member in components else {f"_unhandled_{kind}_{member}"}
                elif ctx["dimensions"]:
                    fields = set()
                if not fields:
                    continue
                try:
                    amount = Decimal((fact.text or "").strip())
                    value = int(amount) if amount.is_finite() and amount==int(amount) else None
                except (InvalidOperation, ValueError):
                    value = None
                for field in fields:
                    # An instant label cannot be an income item or vice versa.
                    capital = field in {"assets","liabilities","equity","owners_equity","noncontrolling_equity","capital_stock"} or field.startswith(("_component_capital_","_unhandled_capital_"))
                    if capital == bool(ctx["period_start"]):
                        continue
                    output.append({**ctx,"field":field,"value":value,"currency":currency,
                        "concept":concept,"labels":sorted(names),"match":matches.get(field,"dimension"),"decimals":fact.get("decimals"),"context_id":fact.get("contextRef"),"instance":name})
    return {"facts":output,"currencies":sorted(currencies)}


def write_gzip(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(gzip.compress(json.dumps(value,ensure_ascii=False,separators=(",",":")).encode(),mtime=0))


def collect_company(ticker, corp, key, data_dir, cache_dir, as_of, *, documents=False):
    session=requests.Session()
    result={"ticker":ticker,"corp_code":corp,"checked_at_utc":utc_now_iso(),"filings":[]}
    list_path=cache_dir/f"{corp}_filings_{as_of}.json"
    if list_path.exists():
        listing=read_json(list_path)
    else:
        response=session.get(BASE+"list.json",params={"crtfc_key":key,"corp_code":corp,"bgn_de":f"{int(as_of[:4])-1}0101",
            "end_de":as_of.replace("-",""),"pblntf_ty":"A","last_reprt_at":"Y","page_count":100},timeout=45)
        response.raise_for_status();listing=response.json();atomic_write_json(list_path,listing)
    result["listing_status"]=listing.get("status")
    previous_path=data_dir/'valuation_original_facts'/f'{ticker}.json.gz'
    previous=json.loads(gzip.decompress(previous_path.read_bytes())) if previous_path.exists() else {}
    previous_filings={f['rcept_no']:f for f in previous.get('filings',[])} if previous.get('corp_code')==corp else {}
    def report_key(title):
        match=re.search(r'(사업|분기|반기)보고서\s*\((\d{4}\.\d{2})\)',title)
        return match.groups() if match else None
    missing={report_key(f['report_nm']) for f in previous.get('filings',[]) if f.get('xbrl_status')=='014'}-{None}
    if missing:
        all_path=cache_dir/f'{corp}_filings_all_{as_of}.json'
        if all_path.exists():all_listing=read_json(all_path)
        else:
            response=session.get(BASE+'list.json',params={'crtfc_key':key,'corp_code':corp,'bgn_de':'20250101',
                'end_de':as_of.replace('-',''),'pblntf_ty':'A','last_reprt_at':'N','page_count':100},timeout=45)
            response.raise_for_status();all_listing=response.json();atomic_write_json(all_path,all_listing)
        seen={f['rcept_no'] for f in listing.get('list',[])}
        listing={**listing,'list':[*listing.get('list',[]),*[f for f in all_listing.get('list',[]) if report_key(f['report_nm']) in missing and f['rcept_no'] not in seen]]}
    listing={**listing,'list':list({f['rcept_no']:f for f in [*previous_filings.values(),*listing.get('list',[])]}.values())}
    for filing in sorted(listing.get("list",[]),key=lambda f:f['rcept_no'],reverse=True):
        title=filing["report_nm"]
        if not report_key(title):
            continue
        receipt=filing["rcept_no"]
        code="11011" if "사업보고서" in title else "11012" if "반기보고서" in title else "11013" if report_key(title)[1].endswith('.03') else "11014"
        record={**filing,"xbrl_requested_report_code":code,"dart_url":f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}"}
        prior=previous_filings.get(receipt)
        if prior and prior.get('xbrl_status')=='000' and 'facts' in prior:
            result['filings'].append({**record,**prior});continue
        path=cache_dir/f"{receipt}_xbrl.zip"
        error_path=cache_dir/f"{receipt}_xbrl_error.json"
        if not path.exists() and not error_path.exists():
            response=session.get(BASE+"fnlttXbrl.xml",params={"crtfc_key":key,"rcept_no":receipt,"reprt_code":code},timeout=60)
            response.raise_for_status()
            if response.content[:2]==b"PK":path.write_bytes(response.content)
            else:
                try:
                    err=ET.fromstring(response.content)
                    atomic_write_json(error_path,{"status":err.findtext("status"),"message":err.findtext("message")})
                except ET.ParseError:atomic_write_json(error_path,{"status":"invalid_response"})
        if path.exists():
            content=path.read_bytes()
            try:
                record.update(xbrl_status="000",archive_sha256=hashlib.sha256(content).hexdigest(),**extract_facts(content,corp))
            except (ValueError,ET.ParseError,KeyError) as exc:
                record.update(xbrl_status="parse_error",error=type(exc).__name__)
        else:record.update(xbrl_status=read_json(error_path).get("status"))
        result["filings"].append(record)
    write_gzip(data_dir/"valuation_original_facts"/f"{ticker}.json.gz",result)
    return {"ticker":ticker,"corp_code":corp,"listing_status":result["listing_status"],"filing_count":len(result["filings"]),
        "xbrl_ok":sum(f.get("xbrl_status")=="000" for f in result["filings"]),
        "source_ref":f"valuation_original_facts/{ticker}.json.gz"}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data-dir",default="data");p.add_argument("--as-of",default=today_kst())
    p.add_argument("--env-file",default=".env");p.add_argument("--codes",default="")
    p.add_argument("--target-csv",help="Optional fixed audit cohort; defaults to current deficiencies and audited issuers")
    p.add_argument("--cache-dir",default="tmp/dart_original_sources");p.add_argument("--workers",type=int,default=3)
    args=p.parse_args();load_env_file(Path(args.env_file));key=os.environ["DART_API_KEY"]
    import csv
    targets=list(csv.DictReader(Path(args.target_csv).open(encoding="utf-8-sig"))) if args.target_csv else [{'ticker':t} for t in sorted(target_codes(args.data_dir))]
    mapping=read_json(Path(args.data_dir)/"dart_corp_codes.json")["companies"]
    cache=Path(args.cache_dir);cache.mkdir(parents=True,exist_ok=True)
    output=Path(args.data_dir)/"valuation_original_audit_progress.json";progress=read_json(output)
    records=progress.setdefault("companies",{})
    codes=set(args.codes.split(",")) if args.codes else None
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        tasks={}
        for row in targets:
            ticker=row["ticker"]
            if codes and ticker not in codes:continue
            corp=mapping.get(ticker,{}).get("corp_code")
            if not corp:
                records[ticker]={"ticker":ticker,"status":"unmapped_corporation"};continue
            tasks[pool.submit(collect_company,ticker,corp,key,Path(args.data_dir),cache,args.as_of)]=ticker
        for i,task in enumerate(as_completed(tasks),1):
            ticker=tasks[task]
            try:records[ticker]=task.result()
            except Exception as exc:records[ticker]={"ticker":ticker,"status":"collection_error","error":type(exc).__name__}
            progress.update(as_of=args.as_of,updated_at_utc=utc_now_iso())
            atomic_write_json(output,progress,compact=True)
            print(f"[ORIGINALS] {i}/{len(tasks)} {ticker} {records[ticker]}",flush=True)


if __name__=="__main__":main()
