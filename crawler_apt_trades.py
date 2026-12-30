"""국토부 아파트 계약일별 실거래 조회용 자료. 금액 단위는 만원, 면적은 ㎡."""
import argparse
import csv
import hashlib
import io
import json
import re
import time
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

from collector_common import USER_AGENT, atomic_write_json, utc_now_iso

ROOT = Path(__file__).resolve().parent
MOLIT = "https://rt.molit.go.kr/pt/xls/"
OUTPUT = ROOT / "data" / "apt_trades.json"
DAY = timedelta(days=1)


def download(s, start, end, kind):
    fields = dict(srhThingNo="A", srhDelngSecd=kind, srhAddrGbn="1", srhLfstsSecd="1",
                  srhFromDt=start.isoformat(), srhToDt=end.isoformat(), sidoNm="전체",
                  sggNm="전체", emdNm="전체", hsmpNm="전체", srhSidoCd="", srhSggCd="",
                  srhEmdCd="", srhHsmpCd="", srhNewRonSecd="", srhArea="", srhLrArea="")

    def post(endpoint, data):
        response = s.post(MOLIT + endpoint + ".do", data=data, timeout=120)
        response.raise_for_status()
        return response

    if int(post("ptXlsDownCheck", {}).json()["cnt"]) >= 100:
        raise RuntimeError("국토부 일일 다운로드 한도 도달")
    check = post("ptXlsDownDataCheck", fields).json()
    if check.get("error") or not check.get("cnt"):
        raise ValueError(f"국토부 응답 확인 필요 {start} ~ {end}")
    result = post("ptXlsCSVDown", fields).content
    if result.count(b"\n") < int(check["cnt"]):
        raise ValueError("미완료 CSV 응답")
    return result


def records(stream, kind):
    reader = csv.reader(stream)
    header = next((r for r in reader if r and r[0] == "NO"), None)
    sale = kind == "1"
    if not header or header[5] != "단지명" or header[9 if sale else 10] != ("거래금액(만원)" if sale else "보증금(만원)"):
        raise ValueError("국토부 CSV 열 구성 변경")
    for r in reader:
        if not r:
            continue
        if sale and r[16].strip() not in ("", "-"):
            continue
        if not sale and r[20].strip() != "아파트":
            continue
        tx = 0 if sale else {"전세": 1, "월세": 2}[r[6]]
        price = int(r[9 if sale else 10].replace(",", ""))
        rent = 0 if sale else int(r[11].replace(",", "") or 0)
        area = float(r[6 if sale else 7])
        day = int(r[7 if sale else 8]) * 100 + int(r[8 if sale else 9])
        flag = int(r[17] == "직거래") if sale else {"신규": 2, "갱신": 3}.get(r[16], 0)
        key = (r[1].strip(), r[2].strip(), r[5].strip())
        yield key, r[14 if sale else 13], [day, tx, area, r[11 if sale else 12], price, rent, flag]


def source_files(directory):
    for path in sorted(directory.glob("*.csv")):
        kind = path.stem.split("_")[-1]
        with path.open(encoding="cp949", newline="") as stream:
            yield from records(stream, kind)


def history_id(key):
    return hashlib.sha256("\t".join(key).encode()).hexdigest()[:16]


def build_history(directory):
    # 과거 매매·전세의 월별 합계와 건수. 직거래·해제 제외. 기간이 겹치지 않는 CSV 사용.
    groups = defaultdict(lambda: defaultdict(lambda: [0] * 7))
    for key, _, (day, kind, area, _, price, rent, flag) in source_files(directory):
        if flag == 1:
            continue
        agg = groups[key][(day // 100, int(area))]
        agg[kind*2] += 1
        agg[kind*2+1] += price
        agg[6] += rent
    parts = defaultdict(dict)
    for key, series in groups.items():
        uid = history_id(key)
        parts[uid[:2]][uid] = [[month, area, *values] for (month, area), values in sorted(series.items())]
    for name, data in parts.items():
        atomic_write_json(ROOT / "data" / "apt_months" / (name + ".json"), data, compact=True)
    print(len(groups), "complexes", len(parts), "files")


def fetch_recent(start, end):
    with requests.Session() as session:
        session.headers.update({"User-Agent": USER_AGENT, "Referer": MOLIT + "xls.do",
                                "X-Requested-With": "XMLHttpRequest"})
        session.get(MOLIT + "xls.do", timeout=30).raise_for_status()
        while start <= end:
            until = min(start + 30 * DAY, end)
            for kind in ("1", "2"):
                buf = download(session, start, until, kind)
                yield from records(io.StringIO(buf.decode("cp949")), kind)
                time.sleep(1)
            start = until + DAY


def location_key(addr, lot):
    # K-apt 지명 표기의 '용인수지구' 등은 국토부의 '용인시 수지구'와 동일하다.
    addr = re.sub(r"(\S+)시 ([가-힣]+구)(?= )", lambda m: m[0] if m[1].endswith(("특별", "광역", "자치")) else m[1]+m[2], addr)
    return addr + " " + lot


def recent(rows, start, end):
    coords = json.loads((ROOT / "config" / "apt_locations.json").read_text(encoding="utf8"))
    ids, complexes, trades = {}, [], []
    lo, hi = int(start.strftime("%Y%m%d")), int(end.strftime("%Y%m%d"))
    for key, year, row in rows:
        if not lo <= row[0] <= hi:
            continue
        if key not in ids:
            addr, lot, name = key
            point = coords.get(addr+" "+lot) or coords.get(location_key(addr, lot))
            if key == ("서울특별시 송파구 가락동", "913", "헬리오시티"):
                point = coords.get(addr+" 479")  # K-apt 헬리오시티아파트의 종전 지번
            ids[key] = len(complexes)
            complexes.append([addr, lot, name, year, history_id(key), *(point or [])])
        trades.append([ids[key], *row])
    if set(r[2] for r in trades) != {0, 1, 2}:
        raise ValueError("거래 자료 누락")
    trades.sort(key=lambda r: -r[1])
    return dict(start=start.isoformat(), end=end.isoformat(), source=MOLIT+"xls.do", collected=utc_now_iso(),
                complexes=complexes, trades=trades)


def retain_history(previous, current):
    """최근 자료에서 빠지는 날짜만 장기 시계열에 더한다. 갱신일 중복 집계 방지."""
    if previous["end"] > current["end"] or date.fromisoformat(previous["end"]) + DAY < date.fromisoformat(current["start"]):
        raise ValueError("실거래 갱신 날짜 역전 또는 기간 공백")
    cutoff = int(current["start"].replace("-", ""))
    history = defaultdict(dict)
    for uid, records_ in previous.get("rollup", {}).items():
        history[uid] = {(r[0], r[1]): r for r in records_}
    for idx, day, kind, sqm, _, price, rent, flag in previous["trades"]:
        if day >= cutoff or flag == 1:
            continue
        c = previous["complexes"][idx]
        if not c[0].startswith(("서울특별시 ", "경기도 용인시 수지구 ")):
            continue
        key = (day // 100, int(sqm))
        row = history[c[4]].setdefault(key, [*key, 0, 0, 0, 0, 0, 0, 0])
        row[2+2*kind] += 1
        row[3+2*kind] += price
        row[8] += rent
    current["rollup"] = {uid: list(items.values()) for uid, items in history.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="장기 집계용 CSV 디렉터리")
    parser.add_argument("--files", type=Path, help="전국 최근 자료 CSV 디렉터리")
    parser.add_argument("--end", type=date.fromisoformat, default=datetime.now(timezone(timedelta(hours=9))).date()-DAY)
    args = parser.parse_args()
    if args.archive:
        build_history(args.archive)
    else:
        start = args.end - 90*DAY
        rows = source_files(args.files) if args.files else fetch_recent(start, args.end)
        result = recent(rows, start, args.end)
        if OUTPUT.exists():
            retain_history(json.loads(OUTPUT.read_text(encoding="utf-8")), result)
        print("계약", len(result["trades"]), "지도", sum(len(c)>5 for c in result["complexes"]))
        atomic_write_json(OUTPUT, result, compact=True)
