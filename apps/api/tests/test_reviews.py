"""인증 리뷰 테스트 (점포·사용자는 모두 가상)"""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from test_visits import make_market, scan

from app import models as m
from app.main import app
from app.services.review import has_bad_word

client = TestClient(app)


@pytest.fixture
def headers(db) -> dict[str, str]:
    token = client.post("/api/v1/auth/guest").json()["token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def place(db) -> m.Place:
    return make_market(db, count=1)[0]


def post(place, headers, **body):
    body = {"place_id": str(place.place_id), "rating": 5, "content": "맛있어요"} | body
    return client.post("/api/v1/reviews", json=body, headers=headers)


def my_visit(place, headers):
    return client.get(f"/api/v1/places/{place.place_id}/my-visit", headers=headers).json()


def test_review_needs_visit(place, headers) -> None:
    assert my_visit(place, headers) is None
    assert post(place, headers).status_code == 403


def test_review_shows_on_store_page(db, place, headers) -> None:
    scan(place, headers)
    assert my_visit(place, headers)["reviewed"] is False
    wish = {"category": "결제 수단", "content": "카드가 되면 좋겠어요"}
    assert post(place, headers, rating=4, improvement=wish).status_code == 201
    assert my_visit(place, headers)["reviewed"] is True

    detail = client.get(f"/api/v1/places/{place.place_id}")
    data = detail.json()
    assert (data["review_count"], data["review_average"]) == (1, 4.0)
    assert data["recent_reviews"] == ["맛있어요"]
    # 개선 요청은 상인에게만 보이므로 공개 정보에 나오면 안 됨
    assert "카드가 되면" not in detail.text
    saved = db.scalar(select(m.ImprovementRequest))
    assert saved.content == "[결제 수단] 카드가 되면 좋겠어요"


def test_one_review_per_visit(place, headers) -> None:
    scan(place, headers)
    assert post(place, headers).status_code == 201
    assert post(place, headers).status_code == 409


def test_visit_expires_after_24_hours(db, place, headers) -> None:
    scan(place, headers)
    visit = db.scalar(select(m.Visit).where(m.Visit.place_id == place.place_id))
    visit.visited_at = datetime.now(UTC) - timedelta(hours=25)
    db.flush()
    assert my_visit(place, headers) is None
    assert post(place, headers).status_code == 403


def test_other_person_cannot_use_my_visit(place, headers) -> None:
    scan(place, headers)
    other = {"Authorization": f"Bearer {client.post('/api/v1/auth/guest').json()['token']}"}
    assert post(place, other).status_code == 403


def test_wrong_input(place, headers) -> None:
    scan(place, headers)
    assert post(place, headers, rating=0).status_code == 422
    assert post(place, headers, content="가" * 101).status_code == 422
    assert post(place, headers, content="병신 같아요").status_code == 400
    assert post(place, headers, improvement={"category": "없는 종류"}).status_code == 422
    # 별점만 있어도 올릴 수 있음
    assert post(place, headers, content="  ").status_code == 201


@pytest.mark.parametrize(
    ("text", "bad"),
    [
        ("씨발", True),
        ("이 새끼", True),
        ("날씨 발표를 보고 갔어요", False),
        ("이 새끼보 국밥 맛있어요", False),
        ("다시 발라 먹었어요", False),
        ("시발점이 된 가게", False),
        ("3시발 기차 타기 전에 들렀어요", False),
        ("사장님이 친절해요", False),
    ],
)
def test_bad_words(text, bad) -> None:
    assert has_bad_word(text) is bad
