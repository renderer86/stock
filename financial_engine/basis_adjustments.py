"""Reconcile a documented accounting-basis difference; never infer a balance.

Accepted only for unchanged land uplift, with matching issuer income/equity,
explicit parent policy, two bracketing reference balances, original monetary
cells and zero land movements. Later proof retains its actual disclosure date.
"""
from crawler_dart_financial_details import parse_amount
from financial_engine.document_financials import norm,scale_of,column_dates
from financial_engine.original_valuation import filing_end
from financial_engine.parent_balances import entity_name


def checked_revaluation_balances(payload,known):
    try:
        def require(condition,reason):
            if not condition:raise ValueError(reason)
        require(payload['subject_basis']=='OFS','unsupported_subject_basis')
        recipe=payload['recipe'];end=payload['required_period_end'];year=end[:4]
        require(recipe['kind']=='unchanged_land_revaluation','unsupported_bridge')
        docs={f['receipt']:f for f in payload['filings']}
        def amount(e):
            doc=docs[e['receipt']]
            t=next(t for t in doc['tables'] if t['index']==e['table_index'] and t['xml_member']==e['xml_member'])
            row=t['rows'][e['row']]
            require(row[0]==e['label'] and row[e['column']]==e['cell'],'source_cell_changed')
            require(scale_of(t)==e['scale'] and e['scale']>0,'source_scale_changed')
            v=parse_amount(e['cell'])
            if e['cell'].strip()=='-':v=0
            require(v is not None,'missing_amount')
            return v*e['scale']
        def snapshot(s,parent=False):
            cells=s['cells'];values={k:amount(v) for k,v in cells.items()}
            for e in cells.values():
                require(docs[e['receipt']]['reporting_corp_code']==(payload['parent_corp_code'] if parent else payload['corp_code']),'wrong_reporting_entity')
                if parent:
                    t=next(t for t in docs[e['receipt']]['tables'] if t['index']==e['table_index'])
                    require(entity_name(t['rows'][0][e['column']])==entity_name(payload['subject_name']),'wrong_subject_column')
                    require(filing_end(docs[e['receipt']])==s['period_end'],'wrong_parent_period')
                    context=norm(t['context'])
                    require('요약재무' in context and ('당기' in context or '당분기' in context),'wrong_parent_note_scope')
                else:
                    t=next(t for t in docs[e['receipt']]['tables'] if t['index']==e['table_index'])
                    require(column_dates(t,len(t['rows'][0])).get(e['column'])==s['period_end'],'wrong_issuer_reference_column_date')
            return values
        policy=docs[recipe['policy_receipt']]
        require(policy['reporting_corp_code']==payload['parent_corp_code'],'wrong_policy_entity')
        require(any(entity_name(payload['subject_name']) in entity_name(s) and all(w in norm(s) for w in ['토지재평가','자산총액','제외']) for s in policy['policy_excerpts']),'missing_explicit_exclusion_policy')
        current=recipe['parent'];require(current['period_end']==end,'wrong_current_date')
        parent=snapshot(current,True);unit=max(e['scale'] for e in current['cells'].values())
        require(unit<=1000,'insufficient_precision')
        require(abs(parent['assets']-parent['liabilities']-parent['equity'])<=2*unit,'parent_balance_identity_failed')
        refs=recipe['references']
        require([r['issuer']['period_end'] for r in refs]==[str(int(year)-1)+'-12-31',year+'-12-31'],'references_do_not_bracket_quarter')
        uplifts=[];reference_checks=[]
        for ref in refs:
            require(ref['parent']['period_end']==ref['issuer']['period_end'],'reference_date_mismatch')
            own=snapshot(ref['issuer']);other=snapshot(ref['parent'],True)
            require(own['assets']-own['liabilities']==own['equity'],'issuer_balance_identity_failed')
            gross=own['reserve']+own['deferred_tax'];uplifts.append(gross)
            diffs={k:own[k]-other[k]-delta for k,delta in [('assets',gross),('liabilities',own['deferred_tax']),('equity',own['reserve'])]}
            require(all(abs(v)<=unit for v in diffs.values()),'reference_basis_difference_unexplained')
            reference_checks.append({'period_end':ref['issuer']['period_end'],'differences_krw':diffs})
        require(uplifts[0]==uplifts[1] and uplifts[0]>0,'gross_uplift_changed')
        gross=uplifts[0]
        require(abs(amount(recipe['reported_gross_revaluation'])-gross)<=recipe['reported_gross_revaluation']['scale'],'gross_revaluation_not_corroborated')
        land_end=None
        for key,expected in [('quarter_land',end),('annual_land',year+'-12-31')]:
            land=recipe[key];require(land['period_start']==year+'-01-01' and land['period_end']==expected,'land_date_mismatch')
            cs=land['cells'];vs=[amount(e) for e in cs]
            t=next(t for t in docs[cs[0]['receipt']]['tables'] if t['index']==cs[0]['table_index'])
            require(all(norm(e['label'])=='토지' for e in cs) and '기초' in t['rows'][0][1] and '기말' in t['rows'][0][-1],'wrong_land_rollforward')
            require([e['column'] for e in cs]==list(range(1,len(t['rows'][cs[0]['row']]))),'incomplete_land_movements')
            require(vs[0]==vs[-1] and all(v==0 for v in vs[1:-1]),'land_movements_prevent_bridge')
            require(land_end is None or land_end==vs[-1],'land_rollforwards_disagree')
            land_end=vs[-1]
        reserve=amount(recipe['closing_reserve'])
        require(end.replace('-','.') in recipe['closing_reserve']['label'] and year+'.01.01' in recipe['opening_reserve']['label'],'reserve_date_mismatch')
        require(amount(recipe['opening_reserve'])==reserve==amount(refs[0]['issuer']['cells']['reserve']),'reserve_changed_in_quarter')
        capital=known.get((None,end),{}).get('accounts',{})
        income=known.get((year+'-01-01',end),{}).get('accounts',{})
        require(capital.get('equity') is not None and income.get('net_income') is not None,'missing_issuer_anchors')
        require(abs(parent['equity']+reserve-capital['equity'])<=unit,'adjusted_equity_mismatch')
        require(abs(parent['net_income']-income['net_income'])<=unit,'issuer_income_mismatch')
        values={'assets':parent['assets']+gross,'liabilities':parent['liabilities']+gross-reserve}
        require(abs(values['assets']-values['liabilities']-capital['equity'])<=2*unit,'adjusted_balance_identity_failed')
        receipt=max(docs)
        check={'status':'verified','period_end':end,'gross_revaluation_krw':gross,'net_revaluation_krw':reserve,
            'deferred_tax_krw':gross-reserve,'parent_reported':parent,'adjusted':values,'issuer_equity':capital['equity'],
            'equity_difference_krw':parent['equity']+reserve-capital['equity'],'rounding_unit_krw':unit,
            'reference_checks':reference_checks,'available_receipt':receipt}
        facts=[]
        for field,value in values.items():
            # Show all operands, with their own receipt and sign, in the audit trail.
            components=[{**current['cells'][field],'coefficient':1}]
            components.extend({**refs[0]['issuer']['cells'][k],'coefficient':1} for k in ['reserve','deferred_tax'])
            if field=='liabilities':components.append({**recipe['closing_reserve'],'coefficient':-1})
            facts.append({'basis':'OFS','period_start':None,'period_end':end,'field':field,'value':value,
                'currency':'KRW','concept':'verified_land_revaluation_basis_bridge','dimensions':[],'match':'document',
                'decimals':str(1-len(str(unit))),'context_id':'verified_land_basis_'+end,'receipt':receipt,
                'document_evidence':{'derivation':'verified_land_revaluation_basis_bridge','components':components,
                    'validation':check,'proof_receipts':sorted(docs)},'anchor_validation':check})
        return facts,[check]
    except (KeyError,ValueError,StopIteration,IndexError,TypeError) as error:
        return [],[{'status':'rejected','reason':str(error) or type(error).__name__}]
