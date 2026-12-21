"""Calculate report metrics from consolidated annual and cumulative interim rows in KRW."""
import argparse
import csv
import json
import re
from pathlib import Path
from statistics import mean


def load_rows(path):
    rows = {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        for raw in csv.DictReader(source):
            period = raw.pop("period")
            if not re.fullmatch(r"\d{4}Q[1-4]", period) or period in rows:
                raise ValueError(f"Invalid or duplicate period: {period}")
            raw.pop("receipt")
            rows[period] = {k: int(v) for k, v in raw.items() if v}
    return rows


def cycle(sales, cogs, balances):
    if sales <= 0 or cogs <= 0:
        raise ValueError("CCC requires positive sales and cost of sales")
    if any(row[key] < 0 for row in balances for key in ("ar", "inventory", "ap")):
        raise ValueError("Use nonnegative trade balances")
    dso = mean(row["ar"] for row in balances) * 365 / sales
    dio = mean(row["inventory"] for row in balances) * 365 / cogs
    dpo = mean(row["ap"] for row in balances) * 365 / cogs
    return dict(dso=dso, dio=dio, dpo=dpo, ccc=dso + dio - dpo)


def quarter(index):
    return f"{(index - 1) // 4}Q{(index - 1) % 4 + 1}"


def trailing(rows, index):
    # Use cumulative flows once. Only balance-sheet amounts are averaged.
    period = quarter(index)
    year = int(period[:4])
    flows = {}
    for key in ("sales", "cogs"):
        value = rows[period][key]
        if not period.endswith("Q4"):
            value += rows[f"{year - 1}Q4"][key] - rows[quarter(index - 4)][key]
        flows[key] = value
    balances = [rows[quarter(i)] for i in range(index - 3, index + 1)]
    return {**flows, **cycle(**flows, balances=balances)}


def analyze(rows):
    last = max(rows)
    end = int(last[:4]) * 4 + int(last[-1])
    year = end // 4 - 1
    annual = {}
    for y in range(year - 4, year + 1):
        row = rows[f"{y}Q4"]
        if row["assets"] != row["liabilities"] + row["equity"]:
            raise ValueError(f"{y}: assets must equal liabilities plus equity in KRW")
        days = cycle(row["sales"], row["cogs"], [rows[f"{y-1}Q4"], row])
        annual[y] = {
            **row, **days,
            "debt_pct": row["liabilities"] / row["equity"] * 100 if row["equity"] > 0 else None,
            "margin_pct": row["op"] / row["sales"] * 100,
            "capex": abs(row["tangible_spend"]) + abs(row["intangible_spend"]),
        }
    windows = {}
    for n in (3, 5):
        start, finish = annual[year - n + 1], annual[year]
        windows[n] = {
            "sales_cagr_pct": ((finish["sales"] / start["sales"]) ** (1 / (n - 1)) - 1) * 100,
            **{f"change_{key}": finish[key] - start[key]
               for key in ("assets", "equity", "liabilities", "ppe", "margin_pct", "ccc")},
        }
    ttm = {quarter(i): trailing(rows, i) for i in range(end - 4, end + 1)}
    current = ttm[last]
    return {
        "annual": annual, "windows": windows, "ttm": ttm,
        "extra_working_capital_10_days_krw": {
            "dso": current["sales"] * 10 / 365, "dio": current["cogs"] * 10 / 365,
            "dpo": -current["cogs"] * 10 / 365,
        },
    }


def report_tables(result):
    """Render the four numeric tables as static HTML for the report viewer."""
    def table(title, columns, labels, highlight):
        def display(key, value):
            if value is None:
                return "—"
            if key.endswith("_pct"):
                return f"{value:.1f}%"
            if key in ("dso", "dio", "dpo", "ccc"):
                return f"{value:.1f}"
            return f"{value / 1e8:,.0f}".replace("-", "−")

        header = "".join(f'<th scope="col">{col}</th>' for col in columns)
        lines = [
            f'    <div class="research-table-scroll" tabindex="0" role="region" aria-label="{title}">',
            f'      <table class="research-financials"><caption>{title}</caption>',
            f'        <thead><tr><th scope="col">항목</th>{header}</tr></thead>',
            '        <tbody>',
        ]
        for key, label in labels.items():
            attr = ' class="research-total"' if key == highlight else ""
            cells = "".join(f"<td>{display(key, row[key])}</td>" for row in columns.values())
            lines.append(f'          <tr{attr}><th scope="row">{label}</th>{cells}</tr>')
        return "\n".join(lines + ["        </tbody>", "      </table>", "    </div>"])

    annual = result["annual"]
    recent = dict(list(annual.items())[-3:])
    days = {"dso": "매출채권 회수일수", "dio": "재고 보유일수",
            "dpo": "매입채무 지급일수", "ccc": "현금전환주기"}
    return {
        "balance": table("최근 3년의 자산과 자금 조달 · 연결, 억원", recent, {
            "assets": "자산총계", "liabilities": "부채총계", "equity": "자본총계",
            "debt_pct": "부채비율", "cash": "현금및현금성자산", "ppe": "유형자산",
            "intangibles": "무형자산", "inventory": "재고자산",
        }, "assets"),
        "history": table("5개년 실적과 투자 · 연결, 억원", annual, {
            "sales": "매출액", "op": "영업이익", "margin_pct": "영업이익률",
            "cfo": "영업활동현금흐름", "capex": "유·무형자산 취득",
            "ppe": "기말 유형자산", "inventory": "기말 재고자산",
        }, "margin_pct"),
        "annual_cycle": table("연간 현금전환주기 · 연결, 일", annual, days, "ccc"),
        "rolling": table("각 분기 말 기준 최근 4개 분기 · 연결, 일", result["ttm"], days, "ccc"),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--html", type=Path, help="Write the four report tables as an HTML fragment")
    args = parser.parse_args()
    try:
        result = analyze(load_rows(args.csv))
        if args.html:
            args.html.write_text("\n\n".join(report_tables(result).values()) + "\n", encoding="utf-8")
        else:
            print(json.dumps(result, indent=2))
    except (KeyError, ValueError) as exc:
        parser.error(f"Check reporting periods and separate trade accounts: {exc}")
