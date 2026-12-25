"""Project the published data into a quote list, valuation inputs and per-issuer detail shards."""
import hashlib
import json
from pathlib import Path


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def pick(row, fields):
    return {key: row[key] for key in fields.split() if key in row}


def table_metrics(row):
    values = pick(row, "eligible quality_reasons roe_pct roa_pct bps eps period_start period_end "
                       "basis corp_code method financial_ticker fiscal_month reporting_schedule "
                       "clean_roe_history reporting_period_issue")
    if "financials" in row:
        values["financials"] = pick(row["financials"] or {}, "assets liabilities revenue_yoy_pct operating_income_yoy_pct")
    for field, reason in (("capital_inputs", "missing_capital"), ("income_inputs", "missing_income")):
        if reason in row.get("quality_reasons", []):
            values[field] = row.get(field)
    return values


def build(data, output=None):
    output = output or data / "dashboard"
    output.mkdir(exist_ok=True)
    digest = hashlib.sha256(Path(__file__).read_bytes())

    def read(name):
        raw = (data / (name + ".json")).read_bytes()
        digest.update(raw)
        return json.loads(raw)

    market = read("market_sum")
    valuation = read("valuation_metrics")
    estimates = read("financial_n_estimates")
    holders = read("dart_major_holders")
    screens = read("investment_screens").get("results", {})
    history = read("valuation_history").get("companies", {})
    version = digest.hexdigest()[:16]
    directory = output / version
    directory.mkdir(exist_ok=True)
    shards = {}
    quotes = []
    columns = "code name market security_type current_price market_cap_krw_100m rank is_suspended listed_shares_exact trade_stop".split()
    watch = {}
    for stock in market["stocks"]:
        code = stock["code"]
        quotes.append([stock.get(field) for field in columns])
        metrics = valuation["metrics"].get(code, {})
        ticker = metrics.get("financial_ticker") or code
        # Keep preferred shares together with the financial issuer.
        shard = ticker[-3:-1]
        if not shard.isalnum() or len(shard) != 2:
            raise ValueError(f"Unexpected financial ticker: {ticker}")
        group = shards.setdefault(shard, {"metrics": {}, "companies": {}, "results": {}})
        group["metrics"][code] = metrics
        if ticker in history:
            group["companies"][ticker] = history[ticker]
        for key in (code, ticker):
            if key in screens:
                group["results"][key] = screens[key]
        financials = screens.get(code, {}).get("long_term_financials") or {}
        if financials:
            period = financials.get("period") or {}
            watch[code] = [period.get("start_year"), period.get("end_year"),
                           (financials.get("latest") or {}).get("roic_pct"),
                           (financials.get("cagr") or {}).get("revenue_pct")]
    for shard, group in shards.items():
        (directory / f"{shard}.json").write_bytes(encode(group))

    inputs = {
        "valuation": {"required_period_end": valuation.get("required_period_end"),
                      "metrics": {code: table_metrics(row) for code, row in valuation["metrics"].items()}},
        "financialN": {"source_panel": {"period": estimates.get("source_panel", {}).get("period")},
                       "estimates": {code: pick(row, "estimate confidence roe status")
                                     for code, row in estimates.get("estimates", {}).items()}},
        "holders": {"stocks": [
            {"code": row["code"], "holders": [
                {"holder_name": (holder.get("raw") or {}).get("repror") or holder.get("holder_name")}
                for holder in row.get("holders") or []]}
            for row in holders.get("stocks", [])]},
        "watch": watch,
    }
    (directory / "valuation.json").write_bytes(encode(inputs))
    (output / "quotes.json").write_bytes(encode({
        "version": version, "crawled_at_utc": market.get("crawled_at_utc"),
        "columns": columns, "rows": quotes,
    }))
    print(f"Dashboard {version}: {len(quotes)} quotes, {len(shards)} detail shards")


if __name__ == "__main__":
    build(Path("data"))
