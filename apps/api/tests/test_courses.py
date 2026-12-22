"""코스 만들기 규칙과 추천 API 테스트 (점포·시장은 모두 가상)"""

from datetime import date, time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import models as m
from app.database import engine, get_db
from app.main import app
from app.services import course as svc

FRI = date(2026, 12, 25)


@pytest.mark.parametrize(
    ("text", "day", "closed"),
    [
        ("매월 둘째·넷째 월요일", date(2026, 12, 14), True),  # 둘째 월요일
        ("매월 둘째·넷째 월요일", date(2026, 12, 28), True),  # 넷째 월요일
        ("매월 둘째·넷째 월요일", date(2026, 12, 21), False),  # 셋째 월요일
        ("매주 일요일", date(2026, 12, 27), True),
        ("매주 일요일", date(2026, 12, 26), False),
        ("점포별 상이", FRI, False),
        ("연중무휴", FRI, False),
        (None, FRI, False),
    ],
)
def test_closed_days(text, day, closed) -> None:
    assert svc.is_closed_on(text, day) is closed


def test_next_date() -> None:
    tue = date(2026, 12, 22)
    assert svc.next_date("금", m.CourseSlot.EVENING, tue, 0) == FRI
    assert svc.next_date("화", m.CourseSlot.EVENING, tue, 15 * 60) == tue  # 저녁은 아직 안 지남
    assert svc.next_date("화", m.CourseSlot.MORNING, tue, 15 * 60) == date(2026, 12, 29)


@pytest.fixture
def db():
    """가상 시장만 보이게 한 DB. 끝나면 모두 되돌림"""
    try:
        conn = engine.connect()
    except OperationalError:
        pytest.skip("DB가 꺼져 있어 건너뜀")
    trans = conn.begin()
    with Session(conn, join_transaction_mode="create_savepoint") as session:
        session.execute(update(m.Market).values(is_pilot=False))  # 실제 시장은 잠시 뺌
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()
    trans.rollback()
    conn.close()


def add_market(db, name, lat, stores, market_day=None) -> m.Market:
    """stores: (이름, 여는 시각, 닫는 시각, 메뉴가 추정인지)"""
    market = m.Market(name=name, latitude=lat, longitude=126.9, is_pilot=True, source_name="t")
    db.add(market)
    db.flush()
    for i, (store, opens, closes, estimated) in enumerate(stores):
        db.add(
            m.Place(
                market_id=market.market_id,
                place_type=m.PlaceType.MARKET_STALL,
                name=store,
                category_large="음식",
                latitude=lat + i / 10000,
                longitude=126.9,
                opening_hours={"open": opens, "close": closes, "basis": "MARKET"} if opens else {},
                representative_menu=[{"name": "국수", "price": None, "estimated": estimated}],
                source_name="t",
            )
        )
    if market_day:
        db.add(
            m.MarketCalendar(
                market_id=market.market_id, calendar_date=market_day, is_open=True, source="t"
            )
        )
    db.flush()
    return market


def names(course) -> list[str]:
    return [s.place.name for s in course.stops]


def test_only_open_stores_and_checked_first(db) -> None:
    add_market(
        db,
        "가상시장",
        35.15,
        [
            ("가_추정", "08:00", "20:00", True),
            ("나_확인", "08:00", "20:00", False),
            ("다_늦게엶", "11:00", "22:00", False),
            ("라_시간모름", None, None, False),
        ],
    )
    course = svc.make_course(db, FRI, m.CourseSlot.MORNING, "광주송정역")
    assert set(names(course)) == {"가_추정", "나_확인"}  # 9:20에 안 여는 곳·모르는 곳은 빠짐


def test_different_kinds_first(db) -> None:
    """같은 업종은 다른 업종이 모자랄 때만 두 번 들어감"""
    market = add_market(db, "가상시장", 35.15, [(n, "08:00", "20:00", True) for n in "가나다라"])
    kinds = {"가": "치킨", "나": "치킨", "다": "분식", "라": "떡"}
    for p in db.query(m.Place).filter(m.Place.market_id == market.market_id):
        p.category_small = kinds[p.name]
    db.flush()
    course = svc.make_course(db, FRI, m.CourseSlot.MORNING, "광주역")
    assert set(names(course)) == {"가", "다", "라"}


def test_market_day_first_then_near(db) -> None:
    stores = [("가", "08:00", "20:00", True), ("나", "08:00", "20:00", True)]
    add_market(db, "가까운시장", 35.138, stores)
    add_market(db, "먼장날시장", 35.17, stores, market_day=FRI)
    pick = lambda day: svc.make_course(db, day, m.CourseSlot.MORNING, "광주송정역").market.name
    assert pick(FRI) == "먼장날시장"
    assert pick(date(2026, 12, 26)) == "가까운시장"


def test_merchant_status_comes_first(db) -> None:
    """상인이 '오늘 쉼'·'일찍 닫음'을 누르면 평소 영업시간보다 먼저 따름"""
    add_market(db, "가상시장", 35.15, [(n, "08:00", "20:00", True) for n in ("가", "나", "다")])
    places = {p.name: p for p in db.query(m.Place).filter(m.Place.source_name == "t")}
    for name, status, close in [
        ("가", m.DailyStatus.DAY_OFF, None),
        ("나", m.DailyStatus.EARLY_CLOSE, time(14, 30)),
    ]:
        db.add(
            m.StoreDailyStatus(
                place_id=places[name].place_id,
                status_date=FRI,
                status=status,
                close_time=close,
                set_by=m.StatusSetter.MERCHANT,
            )
        )
    db.flush()
    assert names(svc.make_course(db, FRI, m.CourseSlot.AFTERNOON, "광주역")) == ["다"]


def test_recommend_api(db) -> None:
    add_market(db, "가상시장", 35.15, [(n, "08:00", "23:00", n != "가") for n in "가나다라마"])
    body = {"hub": "광주송정역", "weekday": "금", "slot": "EVENING"}
    res = TestClient(app).post("/api/v1/courses/recommend", json=body)
    assert res.status_code == 200
    data = res.json()
    assert date.fromisoformat(data["travel_date"]).weekday() == 4  # 금요일
    by_slot = {c["slot"]: c for c in data["courses"]}
    assert list(by_slot) == ["MORNING", "AFTERNOON", "EVENING"]
    evening = by_slot["EVENING"]
    assert evening["market"]["name"] == "가상시장" and len(evening["stores"]) == 2
    assert "가" in [s["name"] for s in evening["stores"]]  # 확인된 메뉴가 먼저 뽑힘
    ids = {s["place_id"] for s in evening["stores"]}
    assert not ids & {c["place_id"] for c in evening["candidates"]}
    assert evening["stores"][0]["hours_checked"] is False


def test_recommend_when_nothing_open(db) -> None:
    """여는 점포가 없어도 오류 없이 빈 코스를 돌려줌"""
    add_market(db, "가상시장", 35.15, [("가", "08:00", "18:00", True)])
    body = {"hub": "모르는곳", "weekday": "금", "slot": "EVENING", "market_name": "가상시장"}
    data = TestClient(app).post("/api/v1/courses/recommend", json=body).json()
    evening = data["courses"][2]
    assert evening["stores"] == [] and evening["market"]["name"] == "가상시장"


def test_recommend_rejects_wrong_input(db) -> None:
    body = {"hub": "광주역", "weekday": "휴일", "slot": "EVENING"}
    assert TestClient(app).post("/api/v1/courses/recommend", json=body).status_code == 422
