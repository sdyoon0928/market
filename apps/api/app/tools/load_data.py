"""시장·점포 데이터를 DB에 넣는 도구

실행 (저장소 맨 위 폴더에서):
    docker compose exec api python -m app.tools.load_data            # 넣기
    docker compose exec api python -m app.tools.load_data --dry-run  # 넣지 않고 결과만 미리 보기

읽는 파일 (data 폴더, GitHub에는 올리지 않음):
    1. 전통시장_상가매칭_광주전남_FULL.csv     → 시장 목록 (market)
    2. 점포상세_입력_대표시장4곳_*.xlsx        → 대표 시장 4곳의 점포 (place). 여러 개면 이름순 마지막

규칙:
    - 여러 번 실행해도 중복되지 않음. 엑셀을 고친 뒤 다시 실행하면 그 값으로 바뀜
    - 점포ID(SJ-0001)로 DB 고유 번호를 만들어서, DB를 새로 만들어도 QR이 가리키는 점포가 같음
    - 추정한 메뉴와 '시장 공통 영업시간'은 확인된 정보와 구분되게 표시해서 넣음
    - 모르는 칸은 비워 둠 (앱에서 '정보 없음')
"""

import argparse
import csv
import math
import re
import sys
import uuid
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from openpyxl import load_workbook
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Market, MarketCalendar, Place, PlaceType, SourceStatus, UnitType

DATA_DIR = Path("/data")  # docker-compose.yml에서 저장소의 data 폴더와 연결
CSV_NAME = "전통시장_상가매칭_광주전남_FULL.csv"
XLSX_PATTERN = "점포상세_입력_대표시장4곳_*.xlsx"
SHEET = "점포입력"

MARKET_SOURCE = "전통시장_상가매칭_광주전남"
STORE_SOURCE = "소상공인시장진흥공단 상가(상권)정보"
CALENDAR_SOURCE = "장날 규칙 계산"
CALENDAR_DAYS = 90  # 오늘부터 며칠치 장날을 만들지

# 고유 번호를 만드는 기준값. 바꾸면 모든 시장·점포 번호가 달라지므로 바꾸지 말 것
ID_BASE = uuid.uuid5(uuid.NAMESPACE_URL, "https://github.com/sdyoon0928/market")

# 대표(시범) 시장 4곳: 앱에 보일 이름 → (CSV에 있는 시장 이름들, 스탬프 상징 시안)
# 양동시장은 공공데이터에 7개 시장으로 나뉘어 있어 하나로 합침. 위치는 맨 앞 시장 기준
PILOTS: dict[str, tuple[list[str], str]] = {
    "1913송정역시장": (["1913송정역시장(송정역전매일시장)"], "기차표"),
    "대인시장": (["대인시장"], "부엉이"),
    "말바우시장": (["말바우시장"], "말"),
    "양동시장": (
        [
            "광주양동시장",
            "양동건어물시장",
            "양동경열로시장",
            "양동닭전길시장",
            "양동복개상가",
            "양동산업용품시장",
            "양동수산전통시장",
        ],
        "통닭",
    ),
}
PILOT_REGION = "광주"


def market_uuid(region: str, name: str) -> uuid.UUID:
    return uuid.uuid5(ID_BASE, f"market:{region}|{name}")


def place_uuid(store_code: str) -> uuid.UUID:
    return uuid.uuid5(ID_BASE, f"place:{store_code}")


@dataclass
class Report:
    """실행 결과 요약과 사람이 확인할 것"""

    warnings: list[str] = field(default_factory=list)

    def warn(self, message: str) -> None:
        self.warnings.append(message)


# =====================================================================
# 1. 시장 (CSV)
# =====================================================================


def find_center(points: list[tuple[float, float, float]]) -> tuple[float, float, float]:
    """점포들의 (위도, 경도, 시장까지 거리m)로 시장 위치를 거꾸로 계산

    CSV에 시장 좌표가 없어서, 모든 점포와의 거리가 맞아떨어지는 한 점을 찾음(최소제곱).
    돌려주는 값: 위도, 경도, 가장 많이 어긋난 거리(m) — 0에 가까울수록 정확
    """
    lat0 = sum(p[0] for p in points) / len(points)
    lon0 = sum(p[1] for p in points) / len(points)
    m_per_lat = math.pi / 180 * 6_371_000  # 위도 1도 = 약 111km
    m_per_lon = m_per_lat * math.cos(math.radians(lat0))
    xy = [((lon - lon0) * m_per_lon, (lat - lat0) * m_per_lat, d) for lat, lon, d in points]

    best = (math.inf, 0.0, 0.0)
    # 시작점에 따라 엉뚱한 답에 빠질 수 있어 다섯 곳에서 시작해 가장 잘 맞는 것을 고름
    for px, py in [(0.0, 0.0), (150.0, 0.0), (-150.0, 0.0), (0.0, 150.0), (0.0, -150.0)]:
        for _ in range(200):
            a = b = c = e = f = 0.0
            for x, y, d in xy:
                r = math.hypot(px - x, py - y) or 1e-9
                ux, uy, diff = (px - x) / r, (py - y) / r, r - d
                a, b, c = a + ux * ux, b + ux * uy, c + uy * uy
                e, f = e + ux * diff, f + uy * diff
            a, c = a + 1e-6, c + 1e-6
            det = a * c - b * b
            step_x, step_y = (c * e - b * f) / det, (a * f - b * e) / det
            px, py = px - step_x, py - step_y
            if math.hypot(step_x, step_y) < 1e-6:
                break
        error = max(abs(math.hypot(px - x, py - y) - d) for x, y, d in xy)
        best = min(best, (error, px, py))
    error, px, py = best
    return lat0 + py / m_per_lat, lon0 + px / m_per_lon, error


def format_cycle(raw: str) -> str:
    """장날 표기 통일: '2일+4일+7일+9일' → '2·4·7·9일', '매일'은 그대로"""
    days = re.findall(r"(\d+)일", raw)
    return "·".join(days) + "일" if days else raw


def read_markets(path: Path, report: Report) -> list[dict[str, Any]]:
    """CSV에서 시장 목록을 만듦 (점포 여러 줄 → 시장 한 줄)"""
    groups: dict[tuple, list[dict[str, str]]] = defaultdict(list)
    with path.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            # 이름이 같은 다른 시장을 구분하려고 유형·장날·품목까지 함께 묶음
            keys = ("지역", "시장명", "시장유형", "시장개설주기", "취급품목")
            groups[tuple(row[k] for k in keys)].append(row)

    pilot_of = {name: pilot for pilot, (names, _) in PILOTS.items() for name in names}
    same_name = Counter((region, name) for region, name, *_ in groups)
    markets: dict[tuple[str, str], dict[str, Any]] = {}
    pilot_items: dict[str, list[str]] = defaultdict(list)

    for (region, name, kind, cycle, items), rows in groups.items():
        # '광주광역시 동구', '전라남도 여수시'처럼 시·군·구까지 (가장 많은 것)
        district = Counter(" ".join(r["도로명주소"].split()[:2]) for r in rows).most_common(1)[0][0]
        lat, lon, error = find_center(
            [(float(r["위도"]), float(r["경도"]), float(r["거리(m)"])) for r in rows]
        )
        if error > 5:
            report.warn(f"시장 위치를 정확히 구하지 못해 제외: {region} {name} (오차 {error:.0f}m)")
            continue

        pilot = pilot_of.get(name) if region == PILOT_REGION else None
        if pilot:
            pilot_items[pilot] += [i for i in items.split("+") if i not in pilot_items[pilot]]
            if name != PILOTS[pilot][0][0]:
                continue  # 양동의 나머지 6개 시장은 품목만 합치고 따로 만들지 않음
        elif same_name[(region, name)] > 1:
            name = f"{name}({district.split()[-1]})"  # 예: 중앙시장(여수시)

        final_name = pilot or name
        markets[(region, final_name)] = {
            "market_id": market_uuid(region, final_name),
            "name": final_name,
            "market_type": kind,
            "open_cycle": format_cycle(cycle),
            "road_address": district,  # 상세 주소가 없어 시·군·구까지만
            "latitude": round(lat, 7),
            "longitude": round(lon, 7),
            "item_categories": items.replace("+", "·"),
            "is_pilot": bool(pilot),
            "symbol_name": PILOTS[pilot][1] if pilot else None,
            "source_name": MARKET_SOURCE,
            "source_record_id": f"{region}|{final_name}",
        }
    for pilot, items_ in pilot_items.items():
        if (PILOT_REGION, pilot) in markets:
            markets[(PILOT_REGION, pilot)]["item_categories"] = "·".join(items_)
    for pilot in PILOTS:
        if (PILOT_REGION, pilot) not in markets:
            raise ValueError(f"대표 시장을 CSV에서 찾지 못했습니다: {pilot}")
    return list(markets.values())


def market_days(markets: list[dict[str, Any]], start: date, days: int) -> list[dict[str, Any]]:
    """장날이 정해진 시장의 날짜별 장날 여부. '매일' 여는 시장은 만들지 않음"""
    rows = []
    for m in markets:
        rule = {int(d) % 10 for d in re.findall(r"\d+", m["open_cycle"])}  # 끝자리로 비교
        if not rule:
            continue
        for i in range(days):
            day = start + timedelta(days=i)
            is_open, note = day.day % 10 in rule, None
            if day.day == 31 and is_open:
                # 31일은 여는 시장도, 쉬는 시장도 있어서 헛걸음하지 않게 '장날 아님'으로 둠
                is_open, note = False, "31일은 시장마다 달라 확인 필요"
            rows.append(
                {
                    "market_id": m["market_id"],
                    "calendar_date": day,
                    "is_open": is_open,
                    "source": CALENDAR_SOURCE,
                    "note": note,
                }
            )
    return rows


# =====================================================================
# 2. 점포 (엑셀)
# =====================================================================


def clean(value: Any) -> str | None:
    """빈칸·공백을 None으로 통일"""
    text = str(value).strip() if value is not None else ""
    return text or None


def parse_menu(raw: str | None, price: Any) -> list[dict[str, Any]]:
    """대표 메뉴 칸 → [{name, price, estimated}]

    '국수 (추정)'은 estimated=True로 표시해서, 앱이 확인된 메뉴와 다르게 보여 줄 수 있게 함.
    '타코야끼 / 빵'처럼 여러 개면 나누고, 가격은 첫 메뉴에만 붙임
    """
    if not raw:
        return []
    menus = []
    for i, part in enumerate(re.split(r"\s+/\s+", raw)):
        estimated = "(추정)" in part
        amount = int(float(str(price).replace(",", ""))) if price and i == 0 else None
        name = part.replace("(추정)", "").strip()
        menus.append({"name": name, "price": amount, "estimated": estimated})
    return menus


def parse_payments(row: dict[str, Any], memo: str) -> list[str]:
    """Y로 확인된 결제수단만 (빈칸·모름은 넣지 않음)"""
    methods = []
    if clean(row["결제_카드"]) == "Y":
        methods.append("카드")
    if clean(row["결제_온누리"]) == "Y":
        # 메모에 '디지털 N'이면 종이 상품권만 됨
        methods.append("온누리(지류)" if "디지털 N" in memo else "온누리")
    if clean(row["결제_간편결제"]) == "Y":
        methods.append("간편결제")
    if clean(row["결제_현금만"]) == "Y":
        methods.append("현금")
    return methods


def parse_hours(row: dict[str, Any], memo: str) -> dict[str, str]:
    """영업시간. basis = 이 점포에서 확인한 값(STORE)인지, 시장 공통값(MARKET)인지"""

    def hhmm(value: Any) -> str | None:
        return value.strftime("%H:%M") if hasattr(value, "strftime") else clean(value)

    opens, closes = hhmm(row["영업시작"]), hhmm(row["영업종료"])
    if not opens or not closes:
        return {}
    return {"open": opens, "close": closes, "basis": "MARKET" if "시장 공통값" in memo else "STORE"}


def read_stores(path: Path, report: Report) -> list[dict[str, Any]]:
    """엑셀 '점포입력' 시트 → place 행 목록"""
    sheet = load_workbook(path, read_only=True, data_only=True)[SHEET]
    lines = sheet.iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(lines)]

    stores, seen_code, seen_biz = [], set(), set()
    for line in lines:
        row = dict(zip(header, line, strict=False))
        code = clean(row["점포ID"])
        if not code:
            continue
        name, market, biz_no = (
            clean(row["상호명"]),
            clean(row["대표시장"]),
            clean(row["상가업소번호"]),
        )
        if market not in PILOTS or not name:
            report.warn(f"{code}: 시장 이름이나 상호명을 알 수 없어 건너뜀")
            continue
        if code in seen_code or (biz_no and biz_no in seen_biz):
            raise ValueError(f"점포ID나 상가업소번호가 겹칩니다: {code}")
        seen_code.add(code)
        seen_biz.add(biz_no)
        lat, lon = float(row["위도"]), float(row["경도"])
        if not (34 < lat < 36 and 125 < lon < 128):
            report.warn(f"{code} {name}: 좌표가 광주·전남 밖이라 건너뜀 ({lat}, {lon})")
            continue

        memo = clean(row["메모"]) or ""
        closed_days = clean(row["휴무일"])
        if closed_days == "매일":
            # '매일 엶'을 잘못 적은 것으로 봄. 그대로 넣으면 앱에 '매일 쉼'으로 보임
            closed_days = "연중무휴"
            report.warn(
                f"{code} {name}: 휴무일이 '매일'로 적혀 있어 '연중무휴'로 넣음 (엑셀 수정 필요)"
            )

        # 검색·확인용 표시
        tags = [f"점포ID:{code}", f"세부시장:{clean(row['세부시장명'])}"]
        if clean(row["시장안추정"]) == "확인 필요":
            tags.append("시장 안 위치 확인 필요")  # 시장 중심에서 50m 넘게 떨어짐
        if "상호명 일부 일치" in memo:
            tags.append("온누리 확인 필요")
        if "가격 확인 필요" in memo:
            tags.append("가격 확인 필요")  # 오래된 기사 등에서 찾은 가격

        done = clean(row["입력상태"]) == "완료"
        checked = row["확인일"]
        kakao_ok = clean(row["카카오매칭"]) == "자동매칭"
        stores.append(
            {
                "place_id": place_uuid(code),
                "market_id": market_uuid(PILOT_REGION, market),
                "place_type": PlaceType.MARKET_STALL,
                "unit_type": UnitType.STORE,
                "name": name,
                "category_large": clean(row["업종대분류"]),
                "category_mid": clean(row["업종중분류"]),
                "category_small": clean(row["업종소분류"]),
                "road_address": clean(row["도로명주소"]),
                "latitude": round(lat, 7),
                "longitude": round(lon, 7),
                "opening_hours": parse_hours(row, memo),
                "closed_days": closed_days,
                "representative_menu": parse_menu(clean(row["대표메뉴"]), row["대표메뉴가격(원)"]),
                "payment_methods": parse_payments(row, memo),
                "tags": tags,
                "source_name": STORE_SOURCE,
                "source_record_id": biz_no,
                "source_url": clean(row["카카오맵링크"]) if kakao_ok else None,  # 카카오맵 링크
                "data_reference_date": checked.date() if isinstance(checked, datetime) else None,
                # '완료'로 확인을 마친 점포만 확인 시각을 넣음
                "verified_at": (
                    checked.replace(tzinfo=ZoneInfo("Asia/Seoul"))
                    if done and isinstance(checked, datetime)
                    else None
                ),
                # '제외'는 지우지 않고 숨김 → 엑셀에서 되돌리면 다시 보임
                "status": (
                    SourceStatus.HIDDEN if clean(row["입력상태"]) == "제외" else SourceStatus.ACTIVE
                ),
            }
        )
    return stores


# =====================================================================
# 3. DB에 넣기
# =====================================================================


def upsert(db: Session, model: type, rows: list[dict[str, Any]], keys: list[str]) -> None:
    """있으면 고치고, 없으면 새로 넣음. rows에 없는 칸(사진·상인 연결 등)은 건드리지 않음"""
    if not rows:
        return
    stmt = insert(model)
    changes = {c: stmt.excluded[c] for c in rows[0] if c not in keys}
    if hasattr(model, "fetched_at"):
        changes["fetched_at"] = func.now()  # 마지막으로 넣은 시각
    db.execute(stmt.on_conflict_do_update(index_elements=keys, set_=changes), rows)


def load(db: Session, csv_path: Path, xlsx_path: Path, today: date, report: Report) -> dict:
    """파일을 읽어 DB에 넣음 (저장 확정은 부르는 쪽에서)"""
    markets = read_markets(csv_path, report)
    stores = read_stores(xlsx_path, report)
    calendar = market_days(markets, today, CALENDAR_DAYS)
    upsert(db, Market, markets, ["market_id"])
    upsert(db, MarketCalendar, calendar, ["market_id", "calendar_date"])
    upsert(db, Place, stores, ["place_id"])
    return {"markets": markets, "stores": stores, "calendar": calendar}


def find_xlsx(folder: Path) -> Path:
    # 엑셀을 열어 두면 생기는 임시 파일(~$...)은 이름이 달라 걸리지 않음
    files = sorted(folder.glob(XLSX_PATTERN))
    if not files:
        raise FileNotFoundError(f"data 폴더에 파일이 없습니다: {XLSX_PATTERN}")
    return files[-1]


def print_summary(result: dict, xlsx: Path, report: Report, saved: bool) -> None:
    markets, stores = result["markets"], result["stores"]
    active = [s for s in stores if s["status"] is SourceStatus.ACTIVE]
    names = {m["market_id"]: m["name"] for m in markets}
    print(f"\n읽은 엑셀: {xlsx.name}")
    print(f"시장 {len(markets)}곳 (대표 시장 {sum(m['is_pilot'] for m in markets)}곳)")
    print(f"장날 달력 {len(result['calendar'])}줄")
    print(f"점포 {len(stores)}곳 = 보임 {len(active)} · 숨김 {len(stores) - len(active)}")
    for name, count in Counter(names[s["market_id"]] for s in active).items():
        print(f"  - {name}: {count}곳")
    print("보이는 점포 중")
    print(
        f"  - 온누리 가능 확인: {sum(any('온누리' in p for p in s['payment_methods']) for s in active)}곳"
    )
    print(f"  - 영업시간 있음: {sum(bool(s['opening_hours']) for s in active)}곳")
    print(f"  - 메뉴 있음: {sum(bool(s['representative_menu']) for s in active)}곳")
    print(f"  - 확인 완료: {sum(s['verified_at'] is not None for s in active)}곳")
    if report.warnings:
        print("\n확인할 것")
        for w in report.warnings:
            print(f"  ! {w}")
    print("\nDB에 저장했습니다." if saved else "\n미리 보기라 DB에 저장하지 않았습니다.")


def main() -> int:
    parser = argparse.ArgumentParser(description="시장·점포 데이터를 DB에 넣습니다")
    parser.add_argument("--data", type=Path, default=DATA_DIR, help="파일이 있는 폴더")
    parser.add_argument("--dry-run", action="store_true", help="저장하지 않고 결과만 보기")
    args = parser.parse_args()

    csv_path = args.data / CSV_NAME
    if not csv_path.exists():
        print(f"data 폴더에 파일이 없습니다: {CSV_NAME}", file=sys.stderr)
        return 1
    try:
        xlsx_path = find_xlsx(args.data)
    except FileNotFoundError as e:
        print(e, file=sys.stderr)
        return 1

    report = Report()
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    # 중간에 오류가 나면 아무것도 저장되지 않음
    try:
        with SessionLocal() as db:
            result = load(db, csv_path, xlsx_path, today, report)
            if args.dry_run:
                db.rollback()
            else:
                db.commit()
    except OperationalError:
        print(
            "DB에 연결하지 못했습니다. `docker compose up -d`로 켜졌는지 확인하세요.",
            file=sys.stderr,
        )
        return 1
    print_summary(result, xlsx_path, report, saved=not args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
