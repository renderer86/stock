"""Match segment inventory subtotals to YTD sales in DART periodic reports."""
from __future__ import annotations

import re
import zipfile

from market_history_notes import MONEY, UNIT, plain, number


def decode_report(raw):
    # Some older DART filings declare utf-8 but actually contain CP949.
    try:
        return raw.decode("utf8")
    except UnicodeDecodeError:
        return raw.decode("cp949", errors="replace")


def segment_name(label):
    label = re.sub(r"(?:사업부문|부문|사업부|사업)$", "", label.replace("&cr;", ""))
    if not label or len(label) > 32 or re.search(r"기타|소계|총계|합계|전체계|조정|내부거래|^계$|계$|[<>]", label):
        return ""
    return label


def segment_pairs(doc):
    sales, stock, profits = [], [], {}
    for table in re.finditer(r"<TABLE\b[^>]*>.*?</TABLE>", doc, re.S):
        raw = table[0]
        header = plain(raw[:2600])
        if "부문" not in header and "계정과목" not in header:
            continue
        if "계정과목" not in header and "매출액" not in header and "구분" not in header and "매출유형" not in header:
            continue
        before = plain(doc[max(0, table.start()-1400):table.start()])[-160:]
        units = MONEY.findall(before[-85:] + header[:35])
        if not units:
            continue
        scale = UNIT[units[-1]]
        rows = [[plain(c).replace("&cr;", "") for c in re.findall(r"<T[HDEU]\b[^>]*>(.*?)</T[HDEU]>", tr, re.S)]
                for tr in re.findall(r"<TR\b[^>]*>(.*?)</TR>", raw, re.S)]
        rows = [r for r in rows if any(r) and not MONEY.search("".join(r))]
        if not rows:
            continue
        fields = rows[0]
        result = {}
        total = None
        spans = [int(v) for v in re.findall(r'<TR\b[^>]*>\s*<T[DE]\b[^>]*ROWSPAN="(\d+)"', raw)]
        # Use disclosed totals only, never add exports to an already combined sales row.
        if "매출유형" in fields and "품목" in fields and "부문" in fields[0]:
            ncols = len(fields)-fields.index("품목")-1
            if (ncols >= 2 and "기" in fields[-1] and "구체적용도" not in fields
                    and all(span <= 3 for span in spans)):
                pending = None
                for r in rows[1:]:
                    if len(r) <= ncols:
                        continue
                    value = number(r[-ncols])
                    if value is None:
                        continue
                    if len(r) == ncols+1 and r[0] in ("합계", "계", "소계", "총계"):
                        if pending:
                            result[pending] = value * scale
                            pending = None
                        elif r[0] != "소계":
                            total = value * scale
                    elif len(r) == ncols+3 and r[2] not in ("수출", "내수", "국내", "해외"):
                        name = segment_name(r[0])
                        if name and name not in result:
                            result[name] = value * scale
                    elif len(r) == ncols+4 and r[3] in ("수출", "내수", "국내", "해외"):
                        pending = segment_name(r[0])
                if len(result) >= 2 and total and all(v > 0 for v in result.values()):
                    sales.append((result, total, scale))
                result, total = {}, None
        if "구분" in fields and re.search("영업이익|영업손익", plain(raw)):
            for i, r in enumerate(rows):
                for label in ("순매출액", "매출액"):
                    if label not in r:
                        continue
                    col = r.index(label) + 1
                    revenue = number(r[col]) if col < len(r) else None
                    if revenue and col == 2:
                        if r[0] in ("계", "합계", "총계", "전체"):
                            total = revenue * scale
                        elif segment_name(r[0]):
                            result[segment_name(r[0])] = revenue * scale
                    for following in rows[i+1:i+4]:
                        if len(following) < 2 or "매출액" in following:
                            break
                        if following[0] in ("영업이익", "영업손익", "영업이익(손실)"):
                            profit = number(following[1].replace("△", "-"))
                            if revenue and profit is not None:
                                profits[revenue * scale] = profit * scale
                            break
            if len(result) >= 2 and total:
                sales.insert(0, (result, total, scale))
        elif "계정과목" in fields and "재고자산" in before + header:
            current = ""
            for r in rows[1:]:
                if len(r) < 2:
                    continue
                if r[0] in ("소계", "계", "합계") and number(r[1]) is not None:
                    n = number(r[1])
                    if not current and r[0] == "합계":
                        total = n * scale
                    if current:
                        if current in ("총계", "합계", "전체"):
                            total = n * scale
                        elif current not in result:
                            result[current] = n * scale
                    current = ""
                elif len(r) >= 3 and number(r[1]) is None and r[1]:
                    name = r[1] if len(r) > 3 and r[1] in ("반도체사업", "반도체") else r[0]
                    current = name if name in ("총계", "합계", "전체") else segment_name(name)
            if len(result) >= 2:
                stock.append((result, total, scale))
        elif (("매출액" in fields or "순매출액" in fields) and ("비중" in fields or "비율" in fields)
              and (all(span == 1 for span in spans) or
                   # Earlier Samsung filings group separately reported semiconductor
                   # and display sales under a single DS label spanning several rows.
                   {"반도체사업", "DP사업"} <= {c for r in rows for c in r})):
            col = next(i for i, name in enumerate(fields) if name in ("매출액", "순매출액")) - len(fields)
            for r in rows[1:]:
                if len(r) <= -col:
                    continue
                n = number(r[col])
                if n is None or n <= 0:
                    continue
                if r[0] in ("총계", "전체계", "합계", "계"):
                    total = n * scale
                    continue
                name = segment_name(r[1] if r[1] == "반도체사업" else r[0])
                if name and name not in result:
                    result[name] = n * scale
            if len(result) >= 2:
                sales.append((result, total, scale))
    for rev, rev_total, rev_unit in sorted(sales, key=lambda x: len(x[0]), reverse=True):
        for inv, inv_total, inv_unit in stock:
            common = [name for name in rev if name in inv and inv[name] >= 0]
            if len(common) >= 2 and rev_total and inv_total:
                def profit(name):
                    hits = {value for amount, value in profits.items() if abs(amount - rev[name]) <= rev_unit}
                    return next(iter(hits)) if len(hits) == 1 else None
                return {"sales": rev_total, "inv": inv_total, "salesUnit": rev_unit, "invUnit": inv_unit,
                        "parts": {name: [rev[name], inv[name], profit(name)] for name in common}}
    return {}


def read_segments(job):
    receipt, doc = job
    try:
        with zipfile.ZipFile(doc) as z:
            raw = z.read(next(n for n in z.namelist() if n.lstrip("/") == receipt + ".xml"))
        return receipt, segment_pairs(decode_report(raw))
    except (KeyError, StopIteration, OSError, zipfile.BadZipFile):
        return receipt, None


def matched_segments(record, row):
    if not row or any(row.get(key) is None or abs(row[key] - record[key]) > record[key+"Unit"] * 2
                      for key in ("sales", "inv")):
        return {}
    return record["parts"]


def build_segments(records, rows, start):
    series = {}
    for index, record in sorted(records.items()):
        parts = matched_segments(record, rows.get(index))
        year, q = divmod(index-1, 4)
        q += 1
        previous = matched_segments(records[index-1], rows.get(index-1)) if q > 1 and index-1 in records else {}
        for name, (sales, inv, op) in parts.items():
            item = series.setdefault(name, {"annual": {}, "quarters": {}})
            if q == 4:
                item["annual"][str(year)] = {"sales": sales, "inv": inv}
                if op is not None:
                    item["annual"][str(year)]["op"] = op
            if year >= start:
                flow = sales if q == 1 else sales - previous[name][0] if name in previous else None
                cell = {"inv": inv, "salesYtd": sales}
                if flow is not None and flow >= 0:
                    cell["sales"] = flow
                if op is not None and (q == 1 or name in previous and previous[name][2] is not None):
                    cell["op"] = op if q == 1 else op - previous[name][2]
                item["quarters"][f"{year}Q{q}"] = cell
    return series
