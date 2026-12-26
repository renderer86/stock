"""Recover annual depreciation and amortisation from cached DART business reports.

Use the document.xml archives written by crawler_market_history_notes.fetch_document:
python owner_earnings_notes.py --output data/market_history_notes/annual_da.json
Run build_market_history.py to apply the supplement after the quarterly split.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from pathlib import Path
import re
import zipfile

from market_history_notes import number, plain, UNIT

HISTORY = Path("data/market_history")
INDEX = Path("data/market_history_receipts.json")
OUTPUT = Path("data/market_history_notes/annual_da.json")
TABLE_CACHE = "owner-tables-v3"
TITLE = re.compile(r"<SECTION-2\b[^>]*>\s*<TITLE\b[^>]*>(.*?)</TITLE>", re.S)
NOTE = re.compile(r"(?:\d+\.?)?(연결|별도|개별)?재무제표(?:에대한)?주석")
DATE = r"(\d{4})[년./-](\d{1,2})[월./-](\d{1,2})[일.]?"
PERIOD = re.compile(r"사업[연년]도" + DATE + "부터" + DATE + "까지")
CELL = re.compile(r"<T[HDEU]\b[^>]*>(.*?)</T[HDEU]>", re.S)
ROW = re.compile(r"<TR\b[^>]*>(.*?)</TR>", re.S)
TABLE = re.compile(r"<TABLE\b[^>]*>.*?</TABLE>", re.S)


def clean(s):
    return plain(s).replace("&cr;", "").replace("&amp;", "&").replace("\u200b", "")


def read_tables(xml, corp, basis):
    """Only the issuer's own notes under the matching consolidation basis."""
    if not re.search(r'AREGCIK="' + re.escape(corp) + '"', xml[:6000]) or not re.search(
            r'<DOCUMENT-NAME\b[^>]*ACODE="11011"', xml[:6000]):
        return None, []
    start = xml.find("사업연도")
    if start < 0:
        start = xml.find("사업년도")
    cover = clean(xml[max(0, start-400):max(0, start)+6000])
    period = PERIOD.search(cover)
    if not period:
        # Corrected filings can have a long amendment before the cover page.
        for m in re.finditer(r"사업\s*[연년]\s*도", xml):
            period = PERIOD.search(clean(xml[m.start():m.start()+4200]))
            if period:
                break
    dates = list(map(int, period.groups())) if period else None
    tables = []
    for m in TITLE.finditer(xml):
        title = NOTE.fullmatch(clean(m[1]))
        if not title or (title[1] == "연결") != (basis == "CFS"):
            continue
        end = xml.find("</SECTION-2>", m.end())
        if end < 0:
            continue
        for table in TABLE.finditer(xml, m.end(), end):
            raw = table[0]
            if "상각" not in raw and not re.search(r"상\s+각", raw):
                continue
            before = clean(xml[max(m.end(), table.start()-2200):table.start()])[-210:]
            rows = [[clean(c) for c in CELL.findall(tr)] for tr in ROW.findall(raw)]
            rows = [r for r in rows if any(r)]
            if rows and any(re.search(r"감가|무형.*상각|상각비", "".join(r[:3])) for r in rows):
                after = clean(xml[table.end():min(end, table.end()+950)])[:140]
                tables.append((before, rows, after))
    return dates, tables


def cache_report(job):
    archive, target, receipt, corp, basis = job
    try:
        with zipfile.ZipFile(archive) as z:
            raw = z.read(receipt + ".xml")
        try:
            doc = raw.decode("utf8")
        except UnicodeDecodeError:
            doc = raw.decode("cp949", errors="replace")
        dates, tables = read_tables(doc, corp, basis)
        with gzip.open(target.with_suffix(".part"), "wt", encoding="utf8", compresslevel=2) as out:
            json.dump([dates, tables], out, ensure_ascii=False, separators=(",", ":"))
        target.with_suffix(".part").replace(target)
        return "ok" if tables and dates else "no_period" if tables else "no_tables"
    except (zipfile.BadZipFile, KeyError, OSError):
        return "unreadable"


def missing(row):
    return row is not None and row.get("da") is None and (
        row.get("dep") is None or row.get("amort") is None)


def history():
    return {t: v for f in HISTORY.glob("*.json") for t, v in json.loads(f.read_bytes()).items()}


def reports(companies, index):
    for period, receipts in sorted(index.items(), reverse=True):
        if not period.endswith("Q4"):
            continue
        year = int(period[:4])
        for ticker, item in companies.items():
            receipt = receipts.get(item["corp"])
            if receipt and any(missing(item["annual"].get(str(y))) for y in (year, year-1)):
                yield ticker, item, year, receipt


def table_path(folder, receipt, item):
    return folder / (receipt + "-" + item["corp"] + "-" + item["basis"] + ".json.gz")


def extract_tables(cache, workers):
    folder = cache.parent / TABLE_CACHE
    folder.mkdir(exist_ok=True)
    jobs = set()
    for ticker, item, year, receipt in reports(history(), json.loads(INDEX.read_bytes())):
        archive = cache / (receipt + ".doc.zip")
        target = table_path(folder, receipt, item)
        if archive.is_file() and not target.exists():
            jobs.add((archive, target, receipt, item["corp"], item["basis"]))
    print("Extract", len(jobs), flush=True)
    counts = Counter()
    with ProcessPoolExecutor(workers) as pool:
        for i, state in enumerate(pool.map(cache_report, sorted(jobs, reverse=True), chunksize=4), 1):
            counts[state] += 1
            if i % 300 == 0 or i == len(jobs):
                print(i, counts, flush=True)


MONEY = re.compile(r"단위[:：]?(?:KRW)?(백만원|천원|억원|원)")
CASH = re.compile(r"유형자산(?:처분|폐기)(?:손실|이익|손익)|외화환산(?:이익|손실)|영업(?:활동|에서|으로부터).*?현금|당기순[손이]익.*?조정|비현금항목|현금흐름표|현금의?유출이?없는비용|법인세비용조정|이자비용에대한조정")
NATURE = re.compile(r"성격별|(?:재고(?:자산)?|상품)의?(?:변동|증감)|사용된원재료|원재료(?:의)?(?:사용|매입)|상품의?매입액")
PAIR = re.compile(r"(?:총)?(?:유형자산)?감가상각비?(?:및|와|과|,|ㆍ|·|/|&|\+)(?:무형자산|기타)?(?:감가)?상각(?:비용?)?")
LABEL = re.compile(r"(?:\((?:주석?|[*＊])[\d,~\-*]*\)|(?:에대한)?조정|[*＊]+)$")
INCLUDED = re.compile(r"\((?:(?:유형자산|투자부동산|사용권자산|운휴자산|운휴)(?:감가)?(?:상각비)?(?:및|,)?)+(?:포함)?\)$")
TOTALS = ("합계", "계", "총계", "기능별항목합계", "성격별비용", "성격별비용합계")
# These cash-flow notes say won but use thousands. Checked against profit,
# the adjustment subtotal (078150), and adjacent comparative statements.
CF_THOUSANDS = {
    "20200330000906", "20190401003271", "20200330004375",
    "20210323001142", "20220805000372", "20230321001566",
    "20210317000895", "20220318000813", "20230320000750",
}


def field(label):
    label = LABEL.sub("", label.lstrip("-―·ㆍ①②③④⑤⑥⑦⑧⑨⑩")).replace("의", "")
    if label in ("감가상각비(사용권자산)", "감가상각비(투자부동산)"):
        return None
    label = INCLUDED.sub("", re.sub(r"^(?:[가나다라마바사아자차카타파하]\.|\d+\.|\(\d+\)|\d+\))", "", label))
    if PAIR.fullmatch(label) or label in (
        "유무형자산감가상각비", "유ㆍ무형자산상각비", "감가상각비(무형자산상각비포함)",
        "유.무형감가상각비와리스자산감가상각비", "유형자산및투자부동산,사용권자산감가상각비및무형자산상각비",
        "감가상각비,무형자산상각비및사용권자산상각비",
        "감가상각비,사용권자산상각비,무형자산상각비",
        "감가상각,무형자산및사용권자산상각비",
    ):
        return "da"
    if label in ("유형자산상각비", "감가상각비,사용권자산상각비", "유형자산과투자부동산및사용권자산감가상각비") or re.fullmatch(
            r"(?:유형(?:자산)?|유형자산(?:및|ㆍ)(?:투자부동산|사용권자산))?감가상각비?"
            r"(?:,유형자산|,사용권자산및투자부동산상각비|및(?:투자부동산|사용권자산)상각비)?", label):
        return "dep"
    if label == "감가상각비(무형자산)" or re.fullmatch(r"무형(?:고정)?자산(?:감가)?상각비?", label):
        return "amort"


def columns(header, before, year):
    """Return (years back, column offset from right) even for rowspan labels."""
    for i, (left, right) in enumerate(zip(header, header[1:])):
        a, b = re.search(r"제?(\d+)기", left), re.search(r"제?(\d+)기", right)
        if ((re.search(r"당기|\(당\)", left) and re.search(r"전기|\(전\)", right))
                or (a and b and int(a[1]) == int(b[1])+1)
                or (left.startswith(str(year)) and right.startswith(str(year-1)))):
            return [(0, i-len(header)), (1, i+1-len(header))]
    if header[-1] in ("공시금액", "금액", *TOTALS) or len(header) == 2 or header[-2:] == ["공시금액", "장부금액합계"]:
        tags = re.findall(r"(전전기|당기|전기|\(당\)|\(전\))[\]>】):〉]*[\[(]?(?:단위|$)", before[-55:])
        if tags and tags[-1] != "전전기":
            return [(int("전" in tags[-1]), -2 if header[-1] == "장부금액합계" else -1)]
        if header[-1] == str(year) or "(당)기" in header[-1]:
            return [(0, -1)]
        if header[-1] in ("당기", "전기"):
            return [(int(header[-1] == "전기"), -1)]
    return []


def candidates(tables, year, annual=None):
    for pos, (before, rows, after) in enumerate(tables):
        if MONEY.search("".join(rows[0])):
            before += "".join(rows[0])
            rows = rows[1:]
        unit = MONEY.findall(before[-95:])
        if not unit or len(rows) < 2:
            continue
        if len(rows) > 2 and rows[1] == ["당기", "전기"]:
            rows = [["구분", "당기", "전기"], *rows[2:]]
        if re.search("당기말|전기말|기초잔액|기말잔액", "".join(rows[0])) and not re.search("성격별|영업에서창출된현금", before[-55:]):
            continue
        if (rows[0][0] in ("당기", "전기") and rows[0][-1] == "합계" and "토지" in rows[0]
                and "기계장치" in rows[0] and "기초" in rows[1][0]):
            charges = [number(row[-1]) for row in rows if row[0] == "감가상각비"]
            if len(charges) == 1 and charges[0] is not None and charges[0] < 0:
                yield int(rows[0][0] == "전기"), "ppe", {"dep": -charges[0]*UNIT[unit[-1]]}
            continue
        cols = columns(rows[0], before, year)
        if not cols:
            continue
        grouped = (len(cols) == 2 and len(rows[1]) == 6 and rows[1][2] == rows[1][5] in TOTALS)
        if grouped:
            cols = [(0, -4), (1, -1)]
        labels = "|".join(r[0] for r in rows)
        title = before[-90:]
        if re.search("일시적차이|기초장부금액|당기말장부금액|연구개발비용계|보고부문", labels):
            continue
        if re.search(r"판매비와(?:일반)?관리비|판관비|일시적차이|이연법인세|부문별|중단영업당기순손익", title[-50:]) and not re.search("성격별|현금흐름", title[-45:]):
            continue
        if re.search("기타비용|기타수익|부문별", rows[0][0]):
            continue
        if CASH.search(labels) or (CASH.search(title) and not re.search("판매비|관리비|성격별", title)):
            source = "cf"
        elif NATURE.search(labels) or (NATURE.search(title) and not re.search("관리비의?내역|판관비", title)):
            source = "nature"
        elif re.search("영업비용의?내역|영업손익산출", title[-60:]) and "매출원가" not in labels:
            source = "opex"
        else:
            continue
        # XBRL often places the common footnote after the prior-year table.
        if after.startswith("전기(단위") and pos+1 < len(tables) and tables[pos+1][1][0] == rows[0]:
            after = tables[pos+1][2]
        for lag, col in cols:
            amounts = defaultdict(set)
            net = (annual or {}).get(str(year-lag), {}).get("net")
            matched = False
            for row in rows[1:]:
                # Some two-year cash-flow statements reserve a blank subtotal column per year.
                if len(cols) == 2 and len(row) == 5 and len(rows[0]) == 3 and not row[2] and not row[4]:
                    row = [row[0], row[1], row[3]]
                if len(cols) == 1 and len(rows[0]) == 2 and len(row) == 3 and not row[2]:
                    row = row[:2]
                if len(row) <= -cols[0][1]:
                    continue
                if grouped and len(row) != 7:
                    continue
                label_first = grouped or (rows[0][-1] in TOTALS and len(cols) == 1) or "주석" in rows[0][1:2]
                name = row[0] if label_first else row[cols[0][1]-1]
                if net and re.fullmatch(r"(?:연결)?당기순(?:이익|손익|손실)(?:\(손실\))?", name):
                    profit = number(row[col])
                    if profit and abs(profit*UNIT[unit[-1]] - net) <= UNIT[unit[-1]]:
                        matched = True
                if "상각" not in name:
                    continue
                key, value = field(name), number(row[col])
                if LABEL.sub("", name) in ("감가상각비등", "감가상각비", "감가상각비와무형자산상각비등"):
                    if re.search(r"(?:감가상각비등|상기금액|감가상각비에|유형자산)[^.]{0,50}무형자산상각비[^.]{0,24}포함", after):
                        key = "da"
                if key and value is not None and value >= 0:
                    amounts[key].add(value * UNIT[unit[-1]])
            values = {k:next(iter(v)) for k,v in amounts.items() if len(v) == 1}
            origin = "cf_net" if source == "cf" and matched else source
            if "da" in values and "amort" not in values:
                yield lag, origin, {"da":values["da"]}
            elif "dep" in values and "amort" in values:
                yield lag, origin, {"da":values["dep"]+values["amort"], **values}
            elif "dep" in values:
                yield lag, origin, values


def recover(folder, companies, index):
    options = defaultdict(list)
    counts = Counter()
    for ticker, item, year, receipt in reports(companies, index):
        path = table_path(folder, receipt, item)
        if not path.exists():
            continue
        dates, tables = json.loads(gzip.decompress(path.read_bytes()))
        if not dates or dates[3:5] != [year, item["month"]]:
            counts["period_mismatch"] += 1
            continue
        counts["reports"] += 1
        for lag, source, values in candidates(tables, year, item["annual"]):
            y = str(year-lag)
            row = item["annual"].get(y)
            if not missing(row) or (lag and dates[0:2] != [year-int(item["month"] != 12), item["month"]%12+1]):
                continue
            if receipt in CF_THOUSANDS and source == "cf":
                values = {k:v*1000 for k,v in values.items()}
                source = "cf_thousands"
            # A standalone depreciation fact may already include amortisation.
            # Never add figures from different scopes or overwrite a reported component.
            total = values.get("da", values.get("dep"))
            if "da" not in values and (row.get("dep",total) != total or row.get("amort") is not None):
                continue
            if row.get("assets") and total > row["assets"]:
                counts["outlier"] += 1
                continue
            rank = ("da" not in values, source in ("ppe", "opex"), lag, source == "nature", source != "cf_net")
            options[ticker, y].append((rank, dict(values, receipt=receipt, source=source, year=year)))
    result = {}
    for (ticker,y), choices in sorted(options.items()):
        best = min(k for k,_ in choices)
        records = [r for k,r in choices if k == best]
        if len({r.get("da",r.get("dep")) for r in records}) != 1:
            counts["ambiguous"] += 1
            continue
        if ticker not in result:
            result[ticker] = {k:companies[ticker][k] for k in ("corp","month","basis")}
            result[ticker]["annual"] = {}
        result[ticker]["annual"][y] = records[0]
        counts[(records[0]["source"],"dep" if best[0] else "da",best[2])] += 1
    print(counts, "issuers", len(result), "recovered", sum(len(i["annual"]) for i in result.values()))
    return result


def load_annual_da():
    if not OUTPUT.exists() or not INDEX.exists():
        return {}, {}
    return json.loads(OUTPUT.read_bytes()), json.loads(INDEX.read_bytes())


def apply_annual_da(item, supplement, receipts):
    """Apply only to annual results. A comparative column is not a Q4 cash flow."""
    if not supplement or any(item[k] != supplement[k] for k in ("corp", "basis", "month")):
        return
    for year, record in supplement["annual"].items():
        row = item["annual"].get(year)
        reported = record["year"]
        if not missing(row) or reported - int(year) not in (0, 1):
            continue
        if receipts.get(f"{reported}Q4", {}).get(item["corp"]) != record["receipt"]:
            continue
        if "da" in record:
            row["da"] = record["da"]
        elif row.get("dep", record["dep"]) == record["dep"] and row.get("amort") is None:
            row["dep"] = record["dep"]
        else:
            continue
        item.setdefault("daReports", {})[year] = record["receipt"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path("tmp/history-notes"))
    parser.add_argument("--workers", type=int, default=5)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    extract_tables(args.cache, args.workers)
    if args.output:
        companies = history()
        additions = recover(args.cache.parent / TABLE_CACHE, companies, json.loads(INDEX.read_bytes()))
        # The history files may already contain previous successful backfills.
        # Keep them when updating only newly missing years or using a partial cache.
        data = json.loads(args.output.read_bytes()) if args.output.exists() else {}
        for ticker, item in additions.items():
            previous = data.get(ticker)
            if previous and all(previous[k] == item[k] for k in ("corp", "basis", "month")):
                previous["annual"].update(item["annual"])
            else:
                data[ticker] = item
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))+"\n",
                               encoding="utf8", newline="\n")
