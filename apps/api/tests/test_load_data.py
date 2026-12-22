"""시장·점포 넣기 도구(app/tools/load_data.py) 테스트

실제 데이터 파일은 GitHub에 없으므로, 작은 가짜 파일을 만들어 시험합니다. 점포·시장은 모두 가상입니다.
DB에 넣는 테스트는 DB가 켜져 있을 때만 돌고, 넣은 데이터는 끝날 때 되돌립니다.
"""

import csv
import math
from datetime import date, datetime

import pytest
from openpyxl import Workbook
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.database import engine
from app.models import Market, MarketCalendar, Place, SourceStatus
from app.tools import load_data as ld

CSV_HEADER = "시장명,시장유형,시장개설주기,취급품목,지역,상호명,도로명주소,거리(m),경도,위도".split(
    ","
)
XLSX_HEADER = (
    "점포ID,대표시장,세부시장명,상호명,카카오맵링크,카카오매칭,시장안추정,업종대분류,업종중분류,업종소분류,"
    "도로명주소,입력상태,영업시작,영업종료,휴무일,대표메뉴,대표메뉴가격(원),결제_카드,결제_온누리,"
    "결제_간편결제,결제_현금만,확인일,메모,상가업소번호,경도,위도"
).split(",")


def csv_rows(name, region, address, lat, lon, cycle="매일"):
    """시장 위치(lat, lon)를 정해 두고, 주변 점포 4곳까지의 거리를 계산해 CSV 줄을 만듦"""
    m = math.pi / 180 * 6_371_000
    for i, (dy, dx) in enumerate([(80, 10), (-60, 40), (20, -90), (-30, -50)]):
        yield [
            name,
            "상설장",
            cycle,
            "농산물+음식점",
            region,
            f"가게{i}",
            address,
            math.hypot(dy, dx),
            lon + dx / (m * math.cos(math.radians(lat))),
            lat + dy / m,
        ]


def store(**changes):
    row = {
        "점포ID": "DI-9001",
        "대표시장": "대인시장",
        "세부시장명": "대인시장",
        "상호명": "가상국밥",
        "카카오매칭": "자동매칭",
        "카카오맵링크": "http://place.map.kakao.com/1",
        "시장안추정": "높음",
        "업종대분류": "음식",
        "도로명주소": "광주광역시 동구 테스트로 1",
        "입력상태": "미입력",
        "상가업소번호": "TEST1",
        "위도": "35.154",
        "경도": "126.917",
    }
    return {**row, **changes}


@pytest.fixture
def files(tmp_path):
    csv_path = tmp_path / ld.CSV_NAME
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f)
        out.writerow(CSV_HEADER)
        for names, _ in ld.PILOTS.values():
            for i, name in enumerate(names):
                cycle = "2일+4일+7일+9일" if name == "말바우시장" else "매일"
                out.writerows(
                    csv_rows(name, "광주", "광주광역시 동구 길 1", 35.15 + i / 1000, 126.9, cycle)
                )
        # 이름이 같은 다른 시장 두 곳
        out.writerows(csv_rows("중앙시장", "전남", "전라남도 여수시 길 1", 34.74, 127.73))
        out.writerows(
            csv_rows("중앙시장", "전남", "전라남도 순천시 길 1", 34.95, 127.48, "1일+6일")
        )

    def write_xlsx(*stores, name="점포상세_입력_대표시장4곳_v1.xlsx"):
        book = Workbook()
        sheet = book.active
        sheet.title = ld.SHEET
        sheet.append(XLSX_HEADER)
        for s in stores:
            sheet.append([s.get(h) for h in XLSX_HEADER])
        book.save(tmp_path / name)
        return tmp_path / name

    return csv_path, write_xlsx


@pytest.fixture
def db():
    try:
        conn = engine.connect()
    except OperationalError:
        pytest.skip("DB가 꺼져 있어 건너뜀")
    trans = conn.begin()
    with Session(conn, join_transaction_mode="create_savepoint") as session:
        yield session
    trans.rollback()
    conn.close()


def test_markets_from_csv(files) -> None:
    markets = {m["name"]: m for m in ld.read_markets(files[0], ld.Report())}
    # 양동 7개는 하나로, 이름이 같은 중앙시장은 둘로
    assert set(markets) == {*ld.PILOTS, "중앙시장(여수시)", "중앙시장(순천시)"}
    # 거리로 거꾸로 계산한 위치가 정해 둔 위치와 1m 안쪽으로 같음
    assert markets["대인시장"]["latitude"] == pytest.approx(35.15, abs=1e-5)
    assert markets["중앙시장(순천시)"]["longitude"] == pytest.approx(127.48, abs=1e-5)
    assert markets["말바우시장"]["open_cycle"] == "2·4·7·9일"


def test_market_days() -> None:
    market = {"market_id": "x", "open_cycle": "1·6일"}
    days = {r["calendar_date"].day: r for r in ld.market_days([market], date(2026, 12, 1), 31)}
    assert [d for d, r in days.items() if r["is_open"]] == [1, 6, 11, 16, 21, 26]
    assert days[31]["note"]  # 31일은 장날로 두지 않고 확인 필요 표시
    assert ld.market_days([{"market_id": "x", "open_cycle": "매일"}], date(2026, 12, 1), 5) == []


def test_menu_marks_estimates() -> None:
    assert ld.parse_menu("국수 (추정)", None) == [
        {"name": "국수", "price": None, "estimated": True}
    ]
    assert ld.parse_menu("타코야끼 / 빵", 5000) == [
        {"name": "타코야끼", "price": 5000, "estimated": False},
        {"name": "빵", "price": None, "estimated": False},
    ]
    assert ld.parse_menu(None, None) == []


def test_store_rows(files) -> None:
    path = files[1](
        store(),  # 상세 정보 없음
        store(
            점포ID="DI-9002",
            상가업소번호="TEST2",
            영업시작="08:00",
            영업종료="20:00",
            휴무일="매일",
            결제_온누리="Y",
            카카오매칭="확인 필요",
            시장안추정="확인 필요",
            메모="영업시간: 시장 공통값 / 디지털 N",
        ),
        store(
            점포ID="DI-9003", 상가업소번호="TEST3", 입력상태="완료", 확인일=datetime(2026, 11, 18)
        ),
        store(점포ID="DI-9004", 상가업소번호="TEST4", 입력상태="제외"),
    )
    report = ld.Report()
    empty, partial, done, hidden = ld.read_stores(path, report)
    # 모르는 칸은 추측하지 않고 비워 둠
    assert (empty["opening_hours"], empty["representative_menu"], empty["payment_methods"]) == (
        {},
        [],
        [],
    )
    assert partial["opening_hours"]["basis"] == "MARKET"
    assert partial["payment_methods"] == ["온누리(지류)"]
    assert partial["closed_days"] == "연중무휴" and len(report.warnings) == 1
    assert partial["source_url"] is None  # 카카오 매칭이 확실하지 않으면 링크를 넣지 않음
    assert "시장 안 위치 확인 필요" in partial["tags"]
    assert partial["verified_at"] is None and done["verified_at"] is not None
    assert hidden["status"] is SourceStatus.HIDDEN


def test_duplicate_store_id_stops(files) -> None:
    path = files[1](store(), store(상가업소번호="OTHER"))
    with pytest.raises(ValueError, match="겹칩니다"):
        ld.read_stores(path, ld.Report())


def test_load_twice_updates_without_duplicates(files, db) -> None:
    """두 번 넣어도 늘지 않고, 엑셀에서 고친 값만 바뀌며, 상인이 넣은 사진은 지워지지 않음"""
    csv_path, write_xlsx = files
    today = date(2026, 12, 22)
    ld.load(db, csv_path, write_xlsx(store()), today, ld.Report())
    place = db.scalars(select(Place).where(Place.source_record_id == "TEST1")).one()
    assert place.place_id == ld.place_uuid("DI-9001") and place.market.name == "대인시장"
    place.image_url = "photo.jpg"
    db.flush()

    def counts():
        return [
            db.scalar(select(func.count()).select_from(t)) for t in (Market, Place, MarketCalendar)
        ]

    before = counts()
    ld.load(db, csv_path, write_xlsx(store(상호명="새이름국밥")), today, ld.Report())
    db.expire_all()
    assert counts() == before
    assert (place.name, place.image_url) == ("새이름국밥", "photo.jpg")
