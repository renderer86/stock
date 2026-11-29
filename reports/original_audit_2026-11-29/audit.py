"""Reproduce the fixed 176-security cohort's original-filing audit."""
from collections import Counter, defaultdict
import csv
from datetime import date, timedelta
import gzip
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2]
OUT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from financial_engine.original_valuation import statement_groups,bridge_preconsolidation,INCOME,CAPITAL

TECHNICAL={'missing_capital','missing_income','missing_latest_report','stale_report','unverified_discontinued_operations',
    'non_annual_reporting_period','unverified_reporting_period','balance_period_mismatch','report_period_mismatch',
    'unreconciled_financial_components','conflicting_financial_sources'}
FOLDERS=['valuation_original_facts','valuation_original_documents','valuation_original_prospectuses',
         'valuation_original_external_audits','valuation_original_supplements']


def read(path):return json.loads(path.read_text(encoding='utf-8'))


def load(folder,ticker):
    path=ROOT/'data'/folder/f'{ticker}.json.gz'
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else {'filings':[]}


def checks(metrics):
    checked=intervals=cells=0
    sources=set()
    for ticker,m in metrics.items():
        sources.update(m.get('sources',[]))
        if m.get('method')=='ttm_reconstructed' and m.get('income_inputs'):
            coverage=defaultdict(int)
            for segment in m['income_inputs'].values():
                start=date.fromisoformat(segment['period_start']);end=date.fromisoformat(segment['period_end'])+timedelta(days=1)
                coverage[start]+=segment['coefficient'];coverage[end]-=segment['coefficient']
            coverage={d:n for d,n in coverage.items() if n}
            assert coverage=={date.fromisoformat(m['period_start']):1,date.fromisoformat(m['period_end'])+timedelta(days=1):-1},ticker
            for field in INCOME:
                assert m[field]==sum(s['coefficient']*s[field] for s in m['income_inputs'].values()),(ticker,field)
            assert m['net_income']==m['continuing_net_income']+m['discontinued_net_income'],ticker
            intervals+=1
        if not m['eligible']:continue
        assert not m['quality_reasons'] and not m.get('financial_integrity_issues'),ticker
        assert m['period_end']>=m['required_period_end'],ticker
        for capital in m['capital_inputs'].values():
            assert capital['period_end']==capital['expected_period_end'],ticker
            assert all(capital.get(f) is not None for f in CAPITAL),ticker
        assert m['roe_pct']==round(100*m['owners_net_income']/((m['start_owners_equity']+m['owners_equity'])/2),4),ticker
        assert m['roa_pct']==round(100*m['net_income']/((m['start_assets']+m['financials']['assets'])/2),4),ticker
        if m['method']=='ttm':
            for field in INCOME:
                inp=m['income_inputs'];assert m[field]==inp['annual'][field]+inp['current_ytd'][field]-inp['previous_ytd'][field],(ticker,field)
        checked+=1
    assert all((ROOT/'data'/s).is_file() for s in sources)
    # Check exported cell evidence against its exact original XML table grid.
    from crawler_dart_financial_details import parse_amount
    for path in (ROOT/'data/valuation_original_supplements').glob('*.gz'):
        payload=json.loads(gzip.decompress(path.read_bytes()))
        docs={folder:{f['receipt']:f for f in load(folder,payload['ticker'])['filings'] if f.get('receipt')} for folder in FOLDERS[1:4]}
        def verify(e,doc):
            nonlocal cells
            if 'components' in e:
                for component in e['components']:verify(component,doc)
            if e.get('column') is None:return
            table=next(t for t in doc['tables'] if t['index']==e['table_index'])
            assert any(r and r[0]==e['label'] and len(r)>e['column'] and r[e['column']]==e['cell'] for r in table['rows']),e
            assert parse_amount(e['cell']) is not None or e['cell']=='-',e
            cells+=1
        for filing in payload['filings']:
            assert filing['rcept_no'][:8]==filing['rcept_dt']
            for fact in filing['facts']:
                folder=fact['source_ref'].split('/')[0]
                verify(fact['document_evidence'],docs[folder][filing['rcept_no']])
    pharma=metrics['214450']
    assert pharma['eligible'] and pharma['roe_pct']==23.139 and pharma['roa_pct']==16.331
    assert pharma['owners_net_income']==166670004807 and pharma['net_income']==174540853599
    return dict(eligible_arithmetic_and_date_checks=checked,exact_twelve_month_interval_checks=intervals,
                original_document_cells_verified=cells,source_files_verified=len(sources),pharmaresearch=pharma)


def main():
    after=read(ROOT/'data/valuation_metrics.json');metrics=after['metrics'];before=read(OUT/'before.json')
    quotes={s['code']:s for s in read(ROOT/'data/market_sum.json')['stocks']}
    profiles=read(ROOT/'data/valuation_original_company_info.json')['companies']
    cohort=list(csv.DictReader((OUT/'target176.csv').open(encoding='utf-8-sig')))
    rows=[];details=[];source_totals=Counter();seen=set()
    for target in cohort:
        ticker=target['ticker'];m=metrics[ticker];code=m.get('financial_ticker',ticker)
        packages={folder:load(folder,code) for folder in FOLDERS}
        facts=packages[FOLDERS[0]];supplements=packages[FOLDERS[-1]]
        combined={f['rcept_no']:{**f,'facts':list(f.get('facts',[]))} for f in facts['filings']}
        for f in supplements['filings']:
            if f['rcept_no'] in combined:combined[f['rcept_no']]['facts']+=f['facts']
            else:combined[f['rcept_no']]=f
        groups={b:statement_groups(list(combined.values()),b)[0] for b in ['CFS','OFS']}
        documents={'filings':[f for folder in FOLDERS[1:4] for f in packages[folder]['filings']]}
        bridge_preconsolidation(groups['CFS'],list(combined.values()),documents)
        available={basis:{end:sorted(k for k in CAPITAL if k in group['accounts']) for (start,end),group in gs.items()
            if start is None and any(k in group['accounts'] for k in CAPITAL)} for basis,gs in groups.items()}
        missing={label:{'date':inp['expected_period_end'],'fields':[f for f in CAPITAL if inp.get(f) is None]}
            for label,inp in m.get('capital_inputs',{}).items() if any(inp.get(f) is None for f in CAPITAL)}
        links=[];source_counts={}
        for folder,payload in packages.items():
            for f in payload['filings']:
                url=f.get('dart_url')
                if url and url not in links:links.append(url)
            source_counts[folder]=len(payload['filings'])
            if code not in seen:source_totals[folder]+=len(payload['filings'])
            if payload.get('corp_code') and facts.get('corp_code'):assert payload['corp_code']==facts['corp_code'],ticker
        seen.add(code)
        profile=profiles.get(code,{})
        est=profile.get('est_dt','');est_iso=f'{est[:4]}-{est[4:6]}-{est[6:8]}' if len(est)==8 else None
        reasons=set(m['quality_reasons']);basis=m.get('basis');opening=m.get('balance_start','')
        other='OFS' if basis=='CFS' else 'CFS'
        opposite=available.get(other,{}).get(opening,[])
        if not {'assets','equity'}.issubset(opposite):opposite=[]
        if 'not_corporate_security' in reasons:
            category='비기업 증권';explanation=f"시장 종목 유형 {quotes[ticker].get('security_type')}: 기업 ROE 평가 대상이 아님"
        elif 'unsupported_currency' in reasons:
            category='외화 재무제표';explanation='원화 재무제표와 혼합하지 않음: '+','.join(m.get('currencies',[]))
        elif m['eligible']:
            category='수집·파서·기간 문제 해결';explanation='원문의 동일 기준 손익 12개월과 전년 동일일 자산·자본을 복원하여 평가 반영'
        elif not reasons.intersection(TECHNICAL):
            category='입력 복원 완료·재무조건 제외';explanation='수집 공백 해소; 실제 적자·자본잠식·중단영업 조건 등으로 제외'
        elif 'unreconciled_financial_components' in reasons:
            category='공시 재작성 전후 수치 불일치';explanation='당시 재무상태표와 이후 재작성 비교 자본이 불일치; 호환되는 과거 자산·부채 확인 불가'
        elif 'stale_report' in reasons:
            category='필요한 최신 정기공시 미확인';explanation=f"정기공시 원문 목록의 최신 기준일 {m.get('latest_available_period_end')}; 모델에 필요한 기준일 {m.get('required_period_end')}"
        elif est_iso and opening and est_iso>opening:
            category='신설·분할로 전년 기준일 없음';explanation=f'법인 설립 {est_iso}; 필요한 기초 기준일 {opening}은 설립 전이며 12개월 실적을 채우지 못함'
        elif 'missing_income' in reasons:
            if code=='474650':
                category='연결 범위 변경·연간 비교 손익 미검증';explanation='2025년 종속기업 처분 후 개별재무제표로 변경; 2026년 연결 비교와 동일 범위 연간 손익을 검증할 수 없음'
            else:
                category='공시된 비교 손익 기간 부족';explanation='필요한 12개월을 정확히 조합하는 이전 분기 손익 원문이 없으며 일부 연간은 설립일부터의 단기 실적'
        elif 'missing_capital' in reasons:
            category='해당 기준일 연결 범위 미검증' if opposite else '해당 기준일 과거 재무상태표 미확인'
            explanation=f"필요한 기초 기준일 {opening}의 {basis} 입력 부족"
            if opposite:explanation+=f'; 같은 날짜 {other}는 있으나 연결 범위의 동일성을 입증하지 못함'
        else:raise AssertionError((ticker,reasons))
        evidence={'ticker':ticker,'name':quotes[ticker]['name'],'financial_ticker':code,'category':category,'explanation':explanation,
            'eligible':m['eligible'],'before_reasons':before['metrics'][ticker]['quality_reasons'],'after_reasons':m['quality_reasons'],
            'basis':basis,'incorporation_date':est_iso,'required_period_end':m.get('required_period_end'),
            'latest_available_period_end':m.get('latest_available_period_end'),'required_balance_start':opening,
            'missing_capital':missing,'available_capital_dates_and_fields':available,
            'available_income_periods':m.get('original_evidence',{}).get('available_income_periods',[]),
            'income_inputs':m.get('income_inputs',{}),'financial_integrity_issues':m.get('financial_integrity_issues',[]),
            'original_evidence':m.get('original_evidence',{}),'filing_deadline_extension':m.get('filing_deadline_extension'),
            'source_counts':source_counts,'filing_urls':links,
            'source_files':m.get('sources',[]),'roe_pct':m.get('roe_pct'),'roa_pct':m.get('roa_pct')}
        details.append(evidence)
        rows.append({k:v for k,v in evidence.items() if k not in ['income_inputs','original_evidence']})
    assert len(rows)==176 and len({r['ticker'] for r in rows})==176
    validation=checks(metrics)
    withdrawn=[t for t,m in before['metrics'].items() if m['eligible'] and not metrics[t]['eligible']]
    assert not withdrawn,withdrawn
    result={'as_of':after['as_of'],'cohort_size':len(rows),'unique_financial_issuers':len(seen),
        'categories':dict(Counter(r['category'] for r in rows)),
        'technical_reasons_cleared':sum(not TECHNICAL.intersection(r['after_reasons']) for r in rows),
        'eligible_in_cohort':sum(r['eligible'] for r in rows),'source_filing_counts':dict(source_totals),
        'before_summary':before['summary'],'after_summary':after['summary'],'newly_excluded':withdrawn,
        'validation':validation,'companies':details}
    (OUT/'audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    with (OUT/'all176.csv').open('w',encoding='utf-8-sig',newline='') as handle:
        writer=csv.DictWriter(handle,fieldnames=list(rows[0]));writer.writeheader()
        for row in rows:writer.writerow({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(dict,list)) else v for k,v in row.items()})
    print(json.dumps({k:v for k,v in result.items() if k not in ['companies','validation']},ensure_ascii=False,indent=2))
    print('Validation:',{k:v for k,v in validation.items() if k!='pharmaresearch'})


if __name__=='__main__':main()
