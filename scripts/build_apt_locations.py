"""K-apt 공개 지도와 단지 기본정보 XLSX를 지번별로 연결. pyproj, openpyxl 필요."""
import json
import re
import sys
from pathlib import Path

import openpyxl
from pyproj import Transformer

root = Path(sys.argv[1])
book = openpyxl.load_workbook(root / "kapt.xlsx", read_only=True, data_only=True)
book.active.reset_dimensions()
units = {r[4]: int(float(r[14] or 0)) for r in book.active.iter_rows(min_row=3, max_col=15, values_only=True)}
# K-apt의 TM 중부원점 -> WGS84 변환 정의
tm = "+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +units=m +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43"
project = Transformer.from_crs(tm, "EPSG:4326", always_xy=True)
locations = {}
for path in sorted(root.glob("??.json")):
    for item in json.loads(path.read_text(encoding="utf-8")):
        if item.get("openTerm") or not item.get("x") or not item.get("y") or not item.get("bun1"):
            continue
        lon, lat = project.transform(item["x"], item["y"])
        if not (33 < lat < 39 and 124 < lon < 132):
            continue
        addr = re.sub(r"\s+", " ", item["bjdName"].strip())
        lot = str(int(item["bun1"]))
        if int(item["bun2"] or 0):
            lot += "-" + str(int(item["bun2"]))
        key = addr + " " + lot
        # 동일 지번의 복수 단지는 추정하지 않는다.
        locations[key] = None if key in locations else [round(lat, 6), round(lon, 6), units.get(item["kaptCode"])]
locations = {k: v for k,v in locations.items() if v}
Path("config/apt_locations.json").write_text(json.dumps(locations, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(locations), locations.get("서울특별시 강남구 대치동 316"))
