"""한국부동산원 R-ONE 주간 아파트 시계열. 실행: python crawler_real_estate_weekly.py"""

from __future__ import annotations

import argparse
import json
import math
import re
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

import requests

from collector_common import USER_AGENT, atomic_write_json, utc_now_iso


ROOT = Path(__file__).resolve().parent
REPORT = "https://www.reb.or.kr/r-one/portal/bbs/rpt/"
PARAMS = {"bbsCd": "RPT", "seq": 3140}
SOURCE = REPORT + "selectBulletinPage.do?bbsCd=RPT&seq=3140"
SHEETS = {"매매지수": "sale_index", "전세지수": "jeonse_index",
          "매매변동률": "sale_week_pct", "전세변동률": "jeonse_week_pct"}
PROVINCES = set("서울 전남광주 경기 인천 부산 대구 대전 울산 세종 강원 충북 충남 전북 경북 경남 제주 광주 전남".split())


def download():
    with requests.Session() as session:
        session.headers.update({"User-Agent": USER_AGENT, "Referer": SOURCE})
        response = session.post(REPORT + "selectBulletin.do", data=PARAMS,
                                headers={"X-Requested-With": "XMLHttpRequest"}, timeout=30)
        response.raise_for_status()
        files = response.json()["data"]["files"]
        matches = [f for f in files if f["fileExt"].lower() == "xlsx"
                   and "주간아파트가격동향조사" in re.sub(r"\s+", "", f["viewFileNm"])]
        if len(matches) != 1:
            raise ValueError("R-ONE 주간 시계열 국문 파일을 확인하세요.")
        attachment = matches[0]
        response = session.get(REPORT + "downloadAttachFile.do", timeout=120,
                               params={**PARAMS, "fileSeq": attachment["fileSeq"]})
        response.raise_for_status()
        if len(response.content) != int(attachment["fileSize"]):
            raise ValueError("R-ONE 첨부파일 크기가 일치하지 않습니다.")
        return BytesIO(response.content), attachment["viewFileNm"] + ".xlsx"


def sheet_paths(archive):
    workbook = ET.fromstring(archive.read("xl/workbook.xml"))
    relations = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
    targets = {r.get("Id"): r.get("Target") for r in relations}
    paths = {}
    for sheet in workbook.findall(".//{*}sheet"):
        name = sheet.get("name").strip()
        if name in SHEETS:
            rid = next(v for k, v in sheet.items() if k.endswith("}id"))
            target = targets[rid]
            paths[name] = target.lstrip("/") if target.startswith("/") else "xl/" + target
    if paths.keys() != SHEETS.keys():
        raise ValueError("R-ONE 주간 지수 또는 변동률 시트가 없습니다.")
    return paths


def read_rows(stream, shared):
    # 수식의 저장된 결과만 읽는다. 엑셀 실행이나 별도 패키지가 필요 없다.
    for _, element in ET.iterparse(stream):
        if not element.tag.endswith("}row"):
            continue
        row = {}
        for cell in element.findall("{*}c"):
            value = cell.findtext("{*}v")
            if value:
                column = cell.get("r").rstrip("0123456789")
                row[column] = shared[int(value)] if cell.get("t") == "s" else value
        yield int(element.get("r")), row
        element.clear()


def region_labels(headers):
    labels = {}
    province = city = ""
    for col, english in headers[4].items():
        if col == "A":
            continue
        name = "".join(headers[2].get(col, "").split())
        # 변동률 시트에서는 두 권역의 끝 글자를 생략한다.
        if name in {"전남권", "광주권"}:
            name += "역"
        sub = headers[3].get(col, "").strip()
        en = "".join(english.split()).lower()
        if name in PROVINCES and not en.endswith("-si"):
            province = name
            labels[col] = name
            continue
        if name:
            city = name
        label = name or f"{city} {sub}"
        if en.endswith("-gu"):
            label += "구"
        elif en.endswith("-si"):
            label += "시"
        if sub.startswith("("):
            label += " " + sub
        labels[col] = f"{province} {label}".strip()
    if len(labels) != len(set(labels.values())) or not {"전국", "서울"} <= set(labels.values()):
        raise ValueError("R-ONE 지역 열이 중복되거나 누락됐습니다.")
    return labels


def read_sheet(stream, shared):
    headers, history = {}, {}
    for number, row in read_rows(stream, shared):
        if number <= 5:
            headers[number] = row
            continue
        serial = row.pop("A", "")
        if not serial.isdigit():
            continue
        day = date(1899, 12, 30) + timedelta(days=int(serial))
        if day in history or day.weekday() != 0:
            raise ValueError(f"주간 기준일 오류 {day}")
        values = {col: float(value) for col, value in row.items() if value.strip()}
        # 조사 개시 전 세종 등의 지수 0은 결측이다. 변동률 0은 실제 관측값이다.
        if "변동률" not in headers[1]["A"]:
            values = {col: v for col, v in values.items() if v != 0}
        history[day] = values
        if not all(math.isfinite(v) for v in history[day].values()):
            raise ValueError(f"주간 통계값 오류 {day}")
    return headers[1]["A"], region_labels(headers), history


def year_change(history, day, column):
    current = history[day].get(column)
    prior = history.get(day - timedelta(weeks=52), {}).get(column)
    if current is None or not prior:
        return None
    return round((current / prior - 1) * 100, 6)


def parse_workbook(source):
    tables = {}
    labels = base = None
    with ZipFile(source) as archive:
        shared = ["".join(item.itertext()) for item in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
        for name, path in sheet_paths(archive).items():
            with archive.open(path) as stream:
                title, columns, history = read_sheet(stream, shared)
            if labels is not None and columns != labels:
                raise ValueError("시트별 지역 구성이 다릅니다.")
            labels = columns
            if name.endswith("지수"):
                match = re.search(r"(\d{4})\.(\d{1,2})\.(\d{1,2})\s*=\s*100", title)
                if not match:
                    raise ValueError(f"지수 기준일 확인 필요 {title}")
                day = date(*map(int, match.groups()))
                if base and day != base:
                    raise ValueError("매매·전세 지수 기준일 불일치")
                base = day
            tables[SHEETS[name]] = history
    dates = sorted(tables["sale_index"])
    if not dates or any(t.keys() != set(dates) for t in tables.values()):
        raise ValueError("주간 시트별 기준일이 일치하지 않습니다.")
    regions = {}
    for col, region in labels.items():
        values = {}
        for key, history in tables.items():
            values[key] = [round(history[d][col], 6) if col in history[d] else None for d in dates]
        for kind in ("sale", "jeonse"):
            history = tables[kind + "_index"]
            values[kind + "_52w_pct"] = [year_change(history, d, col) for d in dates]
        regions[region] = values
    for region in ("전국", "서울"):
        if any(regions[region][k][-1] is None for k in tables):
            raise ValueError(f"{region} 최신 주간 자료가 누락됐습니다.")
    return {
        "schema_version": 1, "source": "한국부동산원 주간아파트가격동향조사", "source_url": SOURCE,
        "index_base_date": base.isoformat(), "dates": [d.isoformat() for d in dates], "regions": regions,
    }


def write_chart(payload, output: Path):
    template = (ROOT / "scripts" / "real_estate_weekly.html").read_text(encoding="utf-8")
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(template.replace("__WEEKLY_DATA__", data), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--xlsx", type=Path, help="기존 R-ONE 국문 파일로 재처리")
    parser.add_argument("--output", type=Path, default=ROOT / "data" / "real_estate_weekly.json")
    parser.add_argument("--chart", type=Path, help="오프라인으로 열 수 있는 HTML 차트 저장 경로")
    parser.add_argument("--chart-only", action="store_true", help="저장된 JSON에서 차트만 다시 생성")
    args = parser.parse_args()
    if args.chart_only:
        if args.xlsx or not args.chart:
            parser.error("--chart-only는 --chart와 함께 사용하며 --xlsx와 중복할 수 없습니다.")
        write_chart(json.loads(args.output.read_text(encoding="utf-8")), args.chart)
        return
    source, filename = (args.xlsx, args.xlsx.name) if args.xlsx else download()
    payload = parse_workbook(source)
    payload.update(source_file=filename, processed_at_utc=utc_now_iso())
    dates, regions = payload["dates"], payload["regions"]
    if args.output.exists():
        previous = json.loads(args.output.read_text(encoding="utf-8"))
        if previous["dates"][-1] > dates[-1]:
            raise ValueError("기존 자료보다 오래된 파일입니다. 별도 --output 경로를 지정하세요.")
        if previous["regions"] == regions and previous["dates"] == dates and previous["index_base_date"] == payload["index_base_date"]:
            payload["processed_at_utc"] = previous["processed_at_utc"]
    atomic_write_json(args.output, payload, compact=True)
    if args.chart:
        write_chart(payload, args.chart)
    print(f"{dates[0]} ~ {dates[-1]}, {len(dates)} dates, {len(regions)} regions")
    print("서울", {k: v[-1] for k, v in regions["서울"].items()})


if __name__ == "__main__":
    main()
