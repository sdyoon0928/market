"""QR 방문 인증 테스트 (점포·사용자는 모두 가상)"""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select

from app import models as m
from app.config import Settings
from app.main import app
from app.services import qr as qr_svc

client = TestClient(app)


def make_market(db, name="가상시장", count=4) -> list[m.Place]:
    market = m.Market(name=name, latitude=35.1, longitude=126.9, is_pilot=True, source_name="t")
    db.add(market)
    db.flush()
    places = [
        m.Place(
            market_id=market.market_id,
            place_type=m.PlaceType.MARKET_STALL,
            name=f"{name}{i}",
            latitude=35.1,
            longitude=126.9,
            source_name="t",
            status=m.SourceStatus.ACTIVE,
        )
        for i in range(count)
    ]
    db.add_all(places)
    db.flush()
    qr_svc.issue_store_qr(db, [p.place_id for p in places])
    return places


@pytest.fixture
def headers(db) -> dict[str, str]:
    token = client.post("/api/v1/auth/guest").json()["token"]
    return {"Authorization": f"Bearer {token}"}


def scan(place, headers, **body):
    body = {"code": qr_svc.store_url(place.place_id)} | body
    return client.post("/api/v1/visits", json=body, headers=headers)


def test_visit_gives_coins_once_a_day(db, headers) -> None:
    place = make_market(db)[0]
    first = scan(place, headers).json()
    assert (first["result"], first["coins"], first["balance"]) == ("VERIFIED", 100, 100)
    assert (first["stamp"]["visited"], first["stamp"]["earned_now"]) == (1, False)
    again = scan(place, headers).json()
    assert (again["result"], again["coins"], again["balance"]) == ("ALREADY", 0, 100)


def test_third_store_gives_stamp_once(db, headers) -> None:
    results = [scan(p, headers).json() for p in make_market(db)]
    assert [r["coins"] for r in results] == [100, 100, 300, 100]
    assert [r["stamp"]["earned_now"] for r in results] == [False, False, True, False]
    assert results[-1]["balance"] == 600
    assert results[-1]["stamp"]["visited"] == 3


def test_badge_after_all_pilot_markets(db, headers) -> None:
    places = make_market(db, "가시장", 3) + make_market(db, "나시장", 3)
    badges = [scan(p, headers).json()["badge_earned"] for p in places]
    assert badges == [False] * 5 + [True]


def test_guests_are_separate(db, headers) -> None:
    place = make_market(db)[0]
    scan(place, headers)
    other = {"Authorization": f"Bearer {client.post('/api/v1/auth/guest').json()['token']}"}
    assert scan(place, other).json()["result"] == "VERIFIED"


def test_own_store_is_not_a_visit(db, headers) -> None:
    place = make_market(db)[0]
    scan(place, headers)  # 사용자를 찾기 위한 첫 인증
    visit = db.scalar(select(m.Visit).where(m.Visit.place_id == place.place_id))
    second = db.scalar(select(m.Place).where(m.Place.name == "가상시장1"))
    second.owner_user_id = visit.user_id
    db.flush()
    data = scan(second, headers).json()
    assert (data["result"], data["coins"], data["balance"]) == ("OWN_STORE", 0, 100)
    count = select(func.count()).select_from(m.Visit).where(m.Visit.place_id == second.place_id)
    assert db.scalar(count) == 0


def test_invalid_qr(db, headers) -> None:
    place = make_market(db)[0]
    for code in ["https://example.com", "2222222222", "https://evil.kr/q/2222222222"]:
        assert scan(place, headers, code=code).status_code == 404
    # 꺼 둔 QR은 다시 발급을 눌러도 켜지지 않음
    qr = db.scalar(select(m.QrCode).where(m.QrCode.place_id == place.place_id))
    qr.is_active = False
    db.flush()
    qr_svc.issue_store_qr(db, [place.place_id])
    assert scan(place, headers).status_code == 404


def test_old_secret_stops_working(db, headers, monkeypatch) -> None:
    """비밀 값을 바꾸고 다시 발급하면 연습용 QR은 못 쓰고 새 QR만 됨"""
    place = make_market(db)[0]
    old_url = qr_svc.store_url(place.place_id)
    monkeypatch.setattr(qr_svc, "get_settings", lambda: Settings(qr_secret="new-secret"))
    qr_svc.issue_store_qr(db, [place.place_id])
    assert scan(place, headers, code=old_url).status_code == 404
    assert scan(place, headers).status_code == 200


def test_needs_token(db) -> None:
    place = make_market(db)[0]
    assert scan(place, {}).status_code == 401
    assert scan(place, {"Authorization": "Bearer wrong"}).status_code == 401


def test_typed_code(db, headers) -> None:
    """주소를 직접 입력하면 대문자·앞뒤 빈칸도 알아듣고, 방법을 URL로 남김"""
    place = make_market(db)[0]
    code = f" {qr_svc.store_code(place.place_id).upper()} "
    assert scan(place, headers, code=code, method="URL").json()["result"] == "VERIFIED"
    visit = db.scalar(select(m.Visit).where(m.Visit.place_id == place.place_id))
    assert visit.verification_method is m.VerificationMethod.URL


def test_production_needs_own_secret() -> None:
    with pytest.raises(ValidationError):
        Settings(environment="production", qr_secret="dev-only-qr-secret")
    Settings(environment="production", qr_secret="something-long")
