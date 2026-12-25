"""Strict KRW note extraction. All flows are YTD, all balances are period-end."""
from collections import defaultdict
import calendar
import re
from xml.etree import ElementTree as ET
import zipfile

from crawler_dart_debt_notes import local_name, XBRL, XBRLDI, BASIS, REPORTED

BALANCE = {
    "CurrentTradeReceivables": "ar", "TradeAndOtherCurrentPayablesToTradeSuppliers": "ap",
    "Inventories": "inv", "Assets": "assets",
    "TradeAndOtherCurrentReceivables": "arOther", "TradeAndOtherCurrentPayables": "apOther",
}
FLOW = {
    "EmployeeBenefitsExpense": "wages", "ServicesExpense": "service", "OutsourcingExpenses": "service",
    "Commissions": "fee", "AdvertisingExpenses": "ad", "AdvertisingExpense": "ad",
    "DepreciationExpense": "dep", "AmortisationExpense": "amort",
    "DepreciationAndAmortisationExpense": "da", "CostOfSales": "cost",
    "GrossSales": "gross", "SalesDiscountsAndAllowances": "allow",
}
SGA = {
    "SalariesWages": "wages", "OutsourcingExpensesSellingGeneralAdministrativeExpenses": "service",
    "CommissionsSellingGeneralAdministrativeExpenses": "fee",
    "AdvertisingExpensesSellingGeneralAdministrativeExpenses": "ad",
}
PPE = ("PropertyPlantAndEquipment", "PropertyPlantAndEquipmentIncludingRightofuseAssets")
MACHINE = {prefix + name: key for name in PPE for prefix, key in (
    ("", "machine"), ("Depreciation", "machineDep"),
    ("AdditionsOtherThanThroughBusinessCombinations", "machineAdd"),
)}
INSTANT = set(BALANCE.values()) | {"machine"}
COSTS = {"wages", "service", "fee", "ad"}
FIELDS = set(FLOW.values()) | {"ar", "ap", "inv", "machine", "machineAdd", "machineDep"}


def end_date(per):
    year, month = int(per[:4]), int(per[-1]) * 3
    return f"{year}-{month:02d}-{calendar.monthrange(year, month)[1]}"


def unique(candidates):
    return {key: next(iter(amounts)) for key, amounts in candidates.items() if len(amounts) == 1}


def parse_xbrl(xml, corp, basis, per):
    root = ET.fromstring(xml)
    units = {u.get("id") for u in root.findall(f"{{{XBRL}}}unit")
             if len(u) == 1 and local_name(u.findtext(f"{{{XBRL}}}measure") or "") == "KRW"}
    member = BASIS if basis == "CFS" else (BASIS[0], "SeparateMember")
    current, prior = end_date(per), f"{int(per[:4])-1}-12-31"
    contexts = {}
    for c in root.findall(f"{{{XBRL}}}context"):
        if c.findtext("{*}entity/{*}identifier") != corp or c.find(".//{*}typedMember") is not None:
            continue
        instant = c.findtext("{*}period/{*}instant")
        if instant not in (current, prior) and not (
                c.findtext("{*}period/{*}startDate") == per[:4] + "-01-01"
                and c.findtext("{*}period/{*}endDate") == current):
            continue
        dims = {(local_name(d.get("dimension", "")), local_name(d.text or ""))
                for d in c.iter(f"{{{XBRLDI}}}explicitMember")}
        if member not in dims:
            continue
        other = {v for _, v in dims - {member, REPORTED}}
        if other and other not in ({"MachineryMember"}, {"PropertyPlantAndEquipmentMember", "MachineryMember"}):
            continue
        contexts[c.get("id")] = (instant, bool(other))
    facts, previous, sga = defaultdict(set), defaultdict(set), defaultdict(set)
    salaries = set()
    for f in root:
        context = contexts.get(f.get("contextRef"))
        if not context or f.get("unitRef") not in units or not re.fullmatch(r"-?\d+", f.text or ""):
            continue
        instant, machinery = context
        name = local_name(f.tag)
        dest = previous if instant == prior else facts
        if machinery:
            key = MACHINE.get(name)
        elif instant:
            key = BALANCE.get(name)
        elif name in SGA:
            key, dest = SGA[name], sga
        elif name == "WagesAndSalaries":
            # The nature-of-expense disclosure can report wages separately
            # from benefits. dart:SalariesWages above covers only SG&A.
            if int(f.text) >= 0:
                salaries.add(int(f.text))
            continue
        else:
            key = FLOW.get(name)
        if not key or bool(instant) != (key in INSTANT):
            continue
        amount = int(f.text)
        if key in {"machineDep", "allow"}:
            amount = abs(amount)
        if amount >= 0:
            dest[key].add(amount)
    # Prefer an explicit employee-benefit total. Do not add its components
    # again or mask conflicting totals with a narrower salary figure.
    if "wages" not in facts and salaries:
        facts["wages"] = salaries
    row, prev = unique(facts), unique(previous)
    # Older dart:ShortTermTradePayables can include accrued liabilities.
    # Unqualified IFRS totals can also belong to related-party tables.
    # Neither concept is a safe substitute for a current trade balance.
    return row, prev, unique(sga)


def read_xbrl(path, corp, basis, per):
    with zipfile.ZipFile(path) as z:
        files = [n for n in z.namelist() if n.lower().endswith(".xbrl")]
        if len(files) != 1:
            raise ValueError("Expected a single instance")
        return parse_xbrl(z.read(files[0]), corp, basis, per)


# Conventional DART document.xml is a publishing format with unescaped markup
# in prose. Read only complete tables within the matching notes section.
UNIT = {"원": 1, "천원": 1000, "백만원": 1_000_000, "억원": 100_000_000}
MONEY = re.compile(r"단위[:：](?:KRW)?(백만원|천원|억원|원)")
CURRENT = re.compile(r"당(?:기|분기|반기|3분기)|\(당\)")
PAST = re.compile(r"전(?:기|분기|반기|3분기)|\(전\)")
CREDIT = re.compile(r"대손충당금|손실충당금|손상차손누계액|기대신용손실")
EXPENSE = {
    "종업원급여": "wages", "종업원급여비용": "wages", "급여": "wages", "직원급여": "wages",
    "지급수수료": "fee", "수수료비용": "fee", "광고선전비": "ad", "광고비": "ad",
    "외주용역비": "service", "용역비": "service", "무형자산상각비": "amort",
    "감가상각비": "dep", "감가상각비및무형자산상각비": "da",
    "총매출액": "gross", "매출에누리등": "allow", "매출에누리": "allow",
}


def plain(text):
    return re.sub(r"<[^>]*>|\s|&nbsp;|&#160;", "", text)


def number(text):
    text = text.replace(",", "")
    if text in ("-", "－", "–"):
        return 0
    if re.fullmatch(r"\(\d+\)", text):
        return -int(text[1:-1])
    if re.fullmatch(r"-?\d+", text):
        return int(text)


def note_tables(doc, basis):
    for sec in re.finditer(r"<SECTION-2\b[^>]*>(.*?)</SECTION-2>", doc, re.S):
        body = sec[1]
        title = re.search(r"<TITLE\b[^>]*>(.*?)</TITLE>", body[:700], re.S)
        if not title or not re.fullmatch(r"\d+\.?(?:연결|별도|개별)?재무제표(?:에대한)?주석", plain(title[1])):
            continue
        if ("연결" in title[1]) != (basis == "CFS"):
            continue
        for table in re.finditer(r"<TABLE\b[^>]*>.*?</TABLE>", body, re.S):
            raw = table[0]
            if not re.search(r"매출채권|매입채무|급여|광고|수수료|상각비|용역비|기계장치|매출에누리|총매출액", plain(raw)):
                continue
            before = plain(body[max(0, table.start()-1250):table.start()])[-190:]
            rows = [[plain(c) for c in re.findall(r"<T[HDEU]\b[^>]*>(.*?)</T[HDEU]>", tr, re.S)]
                    for tr in re.findall(r"<TR\b[^>]*>(.*?)</TR>", raw, re.S)]
            rows = [r for r in rows if r and any(r)]
            if not rows:
                continue
            if MONEY.search("".join(rows[0])):
                before += "".join(rows.pop(0))
            units = MONEY.findall(before[-90:])
            if rows and units:
                yield before, rows, UNIT[units[-1]]


def trade_value(rows, i, pos, label, head, prior, base, scale):
    """Require net AR evidence. No aging buckets, related parties or maturity cash flows."""
    key = "ar" if "매출채권" in label else "ap"
    if re.search("특수관계|회사명|거래처|만기|연체|개월|기초|환입|제각|미도래|비유동부채|거래내용|이자율", head):
        return
    if re.search(r"비유동|장기", "".join(rows[i][:pos])):
        return
    if re.search(r"(비유동|장기)[:：]?$", prior) and "유동" not in label:
        return
    values = [number(v) for v in rows[i][pos+1:]]
    if not values or values[0] is None:
        return
    value = values[0]
    net = False
    if key == "ar":
        if len(values) >= 3 and CREDIT.search(head) and re.search("장부|순액|순장부|순채권|순가액", head):
            if None in values[:3] or abs(value - abs(values[1]) - values[2]) > 2:
                return
            value, net = values[2], True
        elif i + 1 < len(rows) and CREDIT.search(rows[i+1][0]) and len(rows[i+1]) > 1:
            adj = number(rows[i+1][1])
            if adj is None or re.search("기타|미수|대여|장기", rows[i+1][0]):
                return
            value, net = value - abs(adj), True
        elif re.search("순액|순장부금액|장부가액|장부금액", label + head) and "총장부" not in head:
            net = True
    anchor = base.get(key+"Other")
    if value < 0 or (anchor is not None and value * scale > anchor + scale):
        return
    sums = [number(r[1]) for r in rows if len(r) > 1 and
            re.fullmatch(r"(?:유동)?(?:합계|소계|계)|매[출입]채[권무]및기타(?:유동)?채[권무]합계", r[0])]
    matches = anchor is not None and any(x is not None and abs(x * scale - anchor) <= 2*scale for x in sums)
    if key == "ar" and not net:
        # Accept an unlabeled net figure only when all components reconcile.
        if not matches or any(CREDIT.search(r[0]) for r in rows):
            return
    if key == "ap" and not matches and not re.search("미지급|기타채무|기타유동채무|예수금|기타금융부채", "".join("".join(r[:2]) for r in rows)):
        return
    return key, value * scale


def parse_document(doc, basis, per, base):
    facts, sga = defaultdict(set), defaultdict(set)
    for before, rows, scale in note_tables(doc, basis):
        # Column groups may span multiple rows. The first numeric column must
        # represent the current period. Never select the comparative table.
        start = next((i for i, row in enumerate(rows) if any(number(v) is not None for v in row[1:])), len(rows))
        headers = rows[:start]
        head = "".join("".join(r) for r in headers)
        when = head if CURRENT.search(head) or PAST.search(head) else before[-40:]
        marker = re.search(r"(당|전)(?:기|분기|반기)말?\(?단위[:：]", before[-28:])
        if marker and when != head:
            when = marker[0]
        if not CURRENT.search(when) or (PAST.search(when) and PAST.search(when).start() < CURRENT.search(when).start()):
            continue
        if re.search(r"특수관계|거래처|관계기업|회사명|주요경영진|연령별|발생일|만기분석", head + before[-65:]):
            continue
        if "비유동" in head and "유동" not in head.split("비유동")[0]:
            continue
        labels = [re.sub(r"\((?:주)?\*?\d*\)$|,\s*판관비$", "", r[0]) for r in rows]
        if ("기계장치" in rows[0] and "기초" in "".join(labels) and "기말" in "".join(labels)
                and "사용권" not in head + before[-55:]):
            col = rows[0].index("기계장치")
            for label, r in zip(labels, rows):
                if len(r) != len(rows[0]) or number(r[col]) is None:
                    continue
                if label in ("기말장부금액", "기말장부가액", "기말순장부금액", "기말순장부가액"):
                    facts["machine"].add(number(r[col]) * scale)
                elif label in ("감가상각비", "감가상각"):
                    facts["machineDep"].add(abs(number(r[col])) * scale)
                elif label in ("취득", "당기취득", "취득액"):
                    facts["machineAdd"].add(number(r[col]) * scale)
        # The context window can still contain the preceding table's title.
        headings = re.findall(r"판관비|판매비와관리비|판매관리비|판매비및관리비|성격별|비용의성격", before + head)
        nature = (bool(headings) and headings[-1] in ("성격별", "비용의성격")) or any("재고자산의변" in v for v in labels)
        is_sga = not nature and (bool(headings) or "접대비" in labels)
        for i in range(start, len(rows)):
            r = rows[i]
            for pos, text in enumerate(r[:2]):
                label = re.sub(r"\((?:주)?\*?\d*\)$", "", text)
                if re.fullmatch(r"(?:단기|유동)?(?:매출채권|매입채무)(?:\(순액\))?", label):
                    prior = rows[i-1][0] if i else ""
                    found = trade_value(rows, i, pos, label, head, prior, base, scale)
                    if found:
                        facts[found[0]].add(found[1])
            key = EXPENSE.get(labels[i])
            if not key or len(r) < 2 or not (is_sga or nature or key in ("gross", "allow")):
                continue
            if is_sga and key in ("dep", "amort", "da"):
                continue
            col = 1
            if "3개월" in head and per[-1] in "23":
                if "누적" not in head:
                    continue
                col = 2 if head.index("3개월") < head.index("누적") else 1
            value = number(r[col]) if col < len(r) else None
            if value is not None and (value >= 0 or key == "allow"):
                dest = sga if (is_sga or r[0].endswith(",판관비")) and key in COSTS else facts
                dest[key].add(abs(value) * scale)
    return unique(facts), unique(sga)


def read_document(path, receipt, basis, per, base):
    with zipfile.ZipFile(path) as z:
        data = z.read(receipt + ".xml")
    try:
        doc = data.decode("utf8")
    except UnicodeDecodeError:
        doc = data.decode("cp949", errors="replace")
    if not re.search(r'AREGCIK="' + re.escape(base["_corp"]) + '"', doc[:6000]):
        return {}, {}
    return parse_document(doc, basis, per, base)


def validated(values, base):
    result = {}
    for key, amount in values.items():
        if key not in FIELDS or amount < 0:
            continue
        anchor = base.get(key + "Other") if key in ("ar", "ap") else None
        if anchor is not None and amount > anchor + 1_000_000:
            continue
        if key in INSTANT and base.get("assets") and amount > base["assets"]:
            continue
        if key == "machine" and base.get("ppe") and amount > base["ppe"] + 1_000_000:
            continue
        result[key] = amount
    return result


def extract(job):
    ticker, corp, basis, per, receipt, folder, base, existing = job
    path = folder / (receipt + ".zip")
    doc = folder / (receipt + ".doc.zip")
    record = {"corp": corp, "basis": basis, "receipt": receipt}
    try:
        if existing:
            record.update(existing)
        elif path.exists():
            row, prior, sga = read_xbrl(path, corp, basis, per)
            if not row and not sga:
                return ticker, per, None
            if row.get("assets") and base.get("assets") and abs(row["assets"]-base["assets"]) > 1_000_000:
                return ticker, per, None
            record["x"] = validated(row, {**row, **base})
            record["sga"] = sga
            if per.endswith("Q4") and prior.get("assets"):
                record["prior"] = {k: v for k, v in validated(prior, prior).items() if k in INSTANT}
                record["priorAssets"] = prior["assets"]
        if doc.exists():
            row, sga = read_document(doc, receipt, basis, per, {**base, "_corp": corp})
            record["doc"] = validated(row, base)
            record["docSga"] = sga
        if "x" in record or "doc" in record:
            return ticker, per, record
    except (zipfile.BadZipFile, KeyError, ET.ParseError, ValueError, OSError) as exc:
        print("Unreadable filing", receipt, type(exc).__name__, flush=True)
    return ticker, per, None
