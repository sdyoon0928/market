"""점포 상세 API 테스트 (점포·사용자는 모두 가상)"""

import uuid
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app import models as m
from app.main import app
from app.routers.places import kakao_url

client = TestClient(app)


@pytest.fixture
def store(db) -> m.Place:
    place = m.Place(
        place_type=m.PlaceType.MARKET_STALL,
        name="가상점포",
        latitude=35.15,
        longitude=126.9,
        source_name="t",
    )
    db.add(place)
    db.flush()
    db.refresh(place)
    return place


@pytest.fixture
def user(db) -> m.AppUser:
    person = m.AppUser(nickname="가상")
    db.add(person)
    db.flush()
    return person


def get(place_id):
    return client.get(f"/api/v1/places/{place_id}")


def test_unknown_values_are_empty(store) -> None:
    """모르는 정보를 지어내지 않고 비워서 보냄"""
    data = get(store.place_id).json()
    assert data["name"] == "가상점포"
    for key in ("open_min", "close_min", "address", "today", "notice", "review_average"):
        assert data[key] is None
    assert data["menus"] == [] and data["review_count"] == 0


def test_not_found(db, store) -> None:
    assert get(uuid.uuid4()).status_code == 404
    store.status = m.SourceStatus.HIDDEN
    db.flush()
    assert get(store.place_id).status_code == 404


def test_today_status(db, store) -> None:
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    row = m.StoreDailyStatus(
        place_id=store.place_id,
        status_date=today,
        status=m.DailyStatus.EARLY_CLOSE,
        close_time=time(18, 30),
        set_by=m.StatusSetter.MERCHANT,
    )
    db.add(row)
    db.flush()
    data = get(store.place_id).json()["today"]
    assert (data["status"], data["close_min"]) == ("EARLY_CLOSE", 18 * 60 + 30)

    # '확인 필요'는 여행자에게 보내지 않음
    row.status, row.close_time = m.DailyStatus.NEEDS_CHECK, None
    db.flush()
    assert get(store.place_id).json()["today"] is None


def test_only_current_notice(db, store, user) -> None:
    now = datetime.now(ZoneInfo("Asia/Seoul"))
    for text, start, end in [("끝난 소식", -3, -1), ("지금 소식", -1, 1), ("다음 소식", 1, 2)]:
        db.add(
            m.StoreNotice(
                place_id=store.place_id,
                author_id=user.user_id,
                content=text,
                starts_at=now + timedelta(days=start),
                ends_at=now + timedelta(days=end),
            )
        )
    db.flush()
    assert get(store.place_id).json()["notice"]["content"] == "지금 소식"


def test_only_verified_reviews(db, store, user) -> None:
    # 인증 리뷰는 방문 기록이 있어야 저장됨 (DB 규칙)
    visit = m.Visit(user_id=user.user_id, place_id=store.place_id)
    db.add(visit)
    db.flush()
    for rating, text, verified, reported in [
        (5, "맛있어요", True, False),
        (4, None, True, False),
        (1, "인증 안 함", False, False),
        (1, "신고됨", True, True),
    ]:
        db.add(
            m.Review(
                user_id=user.user_id,
                place_id=store.place_id,
                visit_id=visit.visit_id if verified else None,
                rating=rating,
                content=text,
                qr_verified=verified,
                is_reported=reported,
            )
        )
    db.flush()
    data = get(store.place_id).json()
    assert (data["review_count"], data["review_average"]) == (2, 4.5)
    assert data["recent_reviews"] == ["맛있어요"]


def test_kakao_url() -> None:
    assert kakao_url("http://place.map.kakao.com/123") == "https://place.map.kakao.com/123"
    assert kakao_url("http://example.com/123") is None
    assert kakao_url(None) is None
