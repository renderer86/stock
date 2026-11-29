"""Reproduce the deployed-baseline comparison and valuation input checks."""
import calendar
from collections import Counter
import csv
from datetime import date, timedelta
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
TECHNICAL = {"missing_capital", "missing_income", "missing_latest_report", "stale_report",
    "unverified_discontinued_operations", "non_annual_reporting_period", "unverified_reporting_period",
    "report_period_mismatch", "balance_period_mismatch", "unreconciled_financial_components",
    "conflicting_financial_sources"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    before = read(OUT / "before.json")
    after = read(ROOT / "data/valuation_metrics.json")
    metrics = after["metrics"]
    quotes = {s["code"]: s for s in read(ROOT / "data/market_sum.json")["stocks"]}
    period_metadata = read(ROOT / "data/valuation_report_periods.json")["reports"]

    def item(t):
        m = metrics[t]
        missing = {name + ":" + str(source.get("period_end")): [f for f in fields if source.get(f) is None]
            for inputs, fields in [("income_inputs", ["net_income", "owners_net_income", "continuing_net_income", "discontinued_net_income"]),
                                   ("capital_inputs", ["assets", "equity", "owners_equity"])]
            for name, source in m.get(inputs, {}).items()}
        return {"ticker": t, "name": quotes[t]["name"], "eligible": m["eligible"],
            "before_reasons": before["metrics"].get(t, {}).get("quality_reasons", []),
            "after_reasons": m["quality_reasons"], "basis": m.get("basis"),
            "required_period_end": m.get("required_period_end"), "latest_available_period_end": m.get("latest_available_period_end"),
            "missing_fields_by_period": {k:v for k,v in missing.items() if v},
            "period_issues": m.get("reporting_period_issues", []), "source_files": m.get("sources", [])}

    eligible_checks = period_suppression_checks = 0
    references = set()
    for t, m in metrics.items():
        references.update(m.get("sources", []))
        if m.get("reporting_period_issues"):
            assert not m["eligible"], t
            assert all(m.get(k) is None for k in ("roe_pct", "roa_pct", "eps", "net_income", "owners_net_income")), t
            assert m["clean_roe_history"] == [], t
            period_suppression_checks += 1
        if not m["eligible"]:
            continue
        assert not m["quality_reasons"] and not m.get("financial_integrity_issues"), t
        assert m["period_end"] >= m["required_period_end"], t
        for inp in m["capital_inputs"].values():
            assert inp["period_end"] == inp["expected_period_end"], t
            assert all(inp.get(k) is not None for k in ("assets", "equity", "owners_equity")), t
        end = date.fromisoformat(m["balance_end"])
        opening = date(end.year-1, end.month, min(end.day, calendar.monthrange(end.year-1, end.month)[1]))
        assert m["balance_start"] == opening.isoformat(), t
        assert m["period_start"] == (opening + timedelta(days=1)).isoformat(), t
        expected_roe = m["owners_net_income"] / ((m["start_owners_equity"] + m["owners_equity"]) / 2) * 100
        expected_roa = m["net_income"] / ((m["start_assets"] + m["financials"]["assets"]) / 2) * 100
        assert m["roe_pct"] == round(expected_roe, 4) and m["roa_pct"] == round(expected_roa, 4), t
        if m["method"] == "ttm":
            i = m["income_inputs"]
            for key in ("net_income", "owners_net_income", "continuing_net_income", "discontinued_net_income"):
                assert m[key] == i["annual"][key] + i["current_ytd"][key] - i["previous_ytd"][key], (t, key)
        key = f"{m.get('financial_ticker', t)}:{m['income_inputs']['annual']['period_end'][:4]}:11011:{m['basis']}"
        if quotes[t].get("security_type") == "RT" or m["fiscal_month"] != 12:
            p = period_metadata[key]
            pe = date.fromisoformat(p["period_end"])
            ps = date(pe.year-1, pe.month, min(pe.day, calendar.monthrange(pe.year-1, pe.month)[1])) + timedelta(days=1)
            assert p["period_start"] == ps.isoformat(), t
        eligible_checks += 1
    assert all((ROOT / "data" / ref).is_file() for ref in references)
    pharma = metrics["214450"]
    assert pharma["eligible"] and pharma["owners_net_income"] == 166670004807
    assert pharma["net_income"] == 174540853599 and pharma["roe_pct"] == 23.139 and pharma["roa_pct"] == 16.331
    assert not metrics["466100"]["eligible"] and not metrics["417860"]["eligible"]
    new = [item(t) for t in metrics if metrics[t]["eligible"] and not before["metrics"].get(t, {}).get("eligible")]
    withdrawn = [item(t) for t in metrics if before["metrics"].get(t, {}).get("eligible") and not metrics[t]["eligible"]]
    pending = [item(t) for t,m in metrics.items() if TECHNICAL.intersection(m["quality_reasons"])]
    cohorts = {}
    for reason in sorted(TECHNICAL):
        original = [t for t,m in before["metrics"].items() if reason in m["quality_reasons"]]
        if original:
            remaining = [t for t in original if reason in metrics[t]["quality_reasons"]]
            cohorts[reason] = {"before": len(original), "reason_resolved": len(original)-len(remaining),
                "remaining": len(remaining), "now_eligible": sum(metrics[t]["eligible"] for t in original),
                "remaining_tickers": remaining}
    initial = read(ROOT / "reports/valuation_repair_2026-11-29/remaining196_baseline.json")
    report = {"as_of": after["as_of"], "generated_at_utc": after["generated_at_utc"],
        "before_summary": before["summary"], "after_summary": after["summary"],
        "eligible_arithmetic_and_date_checks_passed": eligible_checks,
        "unverified_input_suppression_checks_passed": period_suppression_checks,
        "source_references_verified": len(references), "original_problem_cohorts": cohorts,
        "original196": {"count":len(initial), "income_gap_resolved":sum("missing_income" not in metrics[r["ticker"]]["quality_reasons"] for r in initial),
            "now_eligible":sum(metrics[r["ticker"]]["eligible"] for r in initial),
            "still_missing_income":[item(r["ticker"]) for r in initial if "missing_income" in metrics[r["ticker"]]["quality_reasons"]]},
        "pharmaresearch": pharma, "newly_eligible_count": len(new), "newly_eligible":new,
        "newly_excluded_count":len(withdrawn), "newly_excluded":withdrawn,
        "technical_or_method_pending_count":len(pending),
        "technical_or_method_pending_reasons":dict(Counter(r for m in metrics.values() for r in m["quality_reasons"] if r in TECHNICAL)),
        "reconciled_input_companies": [{"ticker":t,"name":quotes[t]["name"],"repairs":m["input_repairs"]} for t,m in metrics.items() if m.get("input_repairs")],
        "remaining_integrity_conflicts":[item(t) for t,m in metrics.items() if m.get("financial_integrity_issues")],
        "limitations": ["Semiannual / changed fiscal periods require reconstruction from actual nonoverlapping periods; that model is not implemented and their TTM valuation is withheld.",
            "OpenDART 013 / blank amounts / absent same-basis prior balance sheets remain unknown; OFS is not substituted for CFS.",
            "A resolved input gap does not imply eligibility: loss, impairment and other economic quality filters still apply."]}
    (OUT / "audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    for name, rows in [("technical_pending.csv",pending),("newly_eligible.csv",new),("newly_excluded.csv",withdrawn)]:
        with (OUT / name).open("w",encoding="utf-8-sig",newline="") as f:
            w=csv.DictWriter(f,fieldnames=list(item("214450")));w.writeheader()
            w.writerows({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict)) else v for k,v in row.items()} for row in rows)
    print(json.dumps({k:report[k] for k in ["after_summary","eligible_arithmetic_and_date_checks_passed","unverified_input_suppression_checks_passed","original_problem_cohorts","original196","newly_eligible_count","newly_excluded_count","technical_or_method_pending_count"]},ensure_ascii=True))


if __name__ == "__main__":
    main()
