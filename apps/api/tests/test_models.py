"""models.py가 실제 DB(schema_v2.3.sql)와 같은지 비교하는 테스트

DB가 켜져 있을 때만 돌고, 꺼져 있으면 건너뜁니다(skipped).
- 실행: docker compose up -d 후 `docker compose exec api pytest`
- 테스트가 넣은 데이터는 끝날 때 모두 되돌리므로 DB에 남지 않습니다.
"""

import datetime as dt

import pytest
from sqlalchemy import inspect, select, text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app import models as m
from app.database import Base, engine

TABLES = [t for t in Base.metadata.sorted_tables if not t.info.get("is_view")]
VIEWS = [t for t in Base.metadata.sorted_tables if t.info.get("is_view")]


@pytest.fixture(scope="module")
def db_ready():
    """DB에 연결되지 않으면 이 파일의 DB 테스트를 건너뜀"""
    try:
        with engine.connect():
            pass
    except OperationalError:
        pytest.skip("DB가 꺼져 있어 건너뜀 (docker compose up -d 후 다시 실행)")


@pytest.fixture
def db(db_ready):
    """테스트용 연결 — 끝나면 넣은 데이터를 모두 되돌림"""
    with engine.connect() as conn:
        trans = conn.begin()
        with Session(conn, join_transaction_mode="create_savepoint") as session:
            yield session
        trans.rollback()


def test_table_count() -> None:
    assert len(TABLES) == 28
    assert {t.name for t in VIEWS} == {"v_user_scope", "v_coin_balance"}


def test_same_tables_as_db(db_ready) -> None:
    insp = inspect(engine)
    assert {t.name for t in TABLES} == set(insp.get_table_names())
    assert {t.name for t in VIEWS} == set(insp.get_view_names())


@pytest.mark.parametrize("table", TABLES + VIEWS, ids=lambda t: t.name)
def test_same_columns_as_db(db_ready, table) -> None:
    """컬럼 이름·타입·필수 여부·기본값 유무 비교"""
    is_view = table.info.get("is_view")
    dialect = engine.dialect
    in_db = {c["name"]: c for c in inspect(engine).get_columns(table.name)}
    assert set(table.columns.keys()) == set(in_db)
    for col in table.columns:
        real = in_db[col.name]
        assert col.type.compile(dialect) == real["type"].compile(dialect), col.name
        if not is_view:  # 뷰는 DB가 필수 여부를 알려 주지 않음
            assert col.nullable == real["nullable"], col.name
            has_default = col.server_default is not None or col.identity is not None
            assert has_default == bool(real["default"] or real.get("identity")), col.name


@pytest.mark.parametrize("table", TABLES, ids=lambda t: t.name)
def test_same_foreign_keys_as_db(db_ready, table) -> None:
    """다른 테이블과의 연결과, 지울 때 동작(ondelete) 비교"""
    real = {
        (fk["constrained_columns"][0], fk["referred_table"], fk["options"].get("ondelete"))
        for fk in inspect(engine).get_foreign_keys(table.name)
    }
    mine = {(fk.parent.name, fk.column.table.name, fk.ondelete) for fk in table.foreign_keys}
    assert mine == real


def test_same_enum_values_as_db(db_ready) -> None:
    """값 목록(ENUM)이 순서까지 같은지 비교"""
    real = {e["name"]: e["labels"] for e in inspect(engine).get_enums()}
    mine = {}
    for table in Base.metadata.sorted_tables:
        for col in table.columns:
            type_ = getattr(col.type, "item_type", col.type)  # 배열이면 안쪽 타입
            if getattr(type_, "enums", None):
                mine[type_.name] = list(type_.enums)
    assert mine == real


def make_market(db: Session) -> m.Market:
    market = m.Market(name="테스트시장", latitude=35.15, longitude=126.91, source_name="test")
    db.add(market)
    db.flush()
    return market


def make_place(db: Session, market: m.Market, name: str) -> m.Place:
    place = m.Place(
        market_id=market.market_id,
        place_type=m.PlaceType.MARKET_STALL,
        name=name,
        latitude=35.15,
        longitude=126.91,
        source_name="test",
    )
    db.add(place)
    db.flush()
    return place


def test_save_morning_course_and_swap_order(db) -> None:
    """오전 코스를 저장하고, ▲▼처럼 방문 순서를 바꿀 수 있는지"""
    market = make_market(db)
    first, second = make_place(db, market, "반찬"), make_place(db, market, "국밥")
    plan = m.TripPlan(
        title="토요일 오전 코스",
        travel_date=dt.date(2026, 12, 26),
        slot=m.CourseSlot.MORNING,
        arrival_hub="광주송정역",
        conditions={"party": "2명"},
        items=[
            m.TripPlanItem(place_id=first.place_id, visit_order=1),
            m.TripPlanItem(place_id=second.place_id, visit_order=2),
        ],
    )
    db.add(plan)
    db.flush()
    db.refresh(plan)
    assert plan.status is m.PlanStatus.DRAFT  # 넣지 않은 값은 DB 기본값으로 채워짐

    # 순서 바꾸기: 잠깐 번호가 겹치므로 '마지막에 검사'로 바꾼 뒤 교환
    db.execute(text("SET CONSTRAINTS ALL DEFERRED"))
    plan.items[0].visit_order, plan.items[1].visit_order = 2, 1
    db.flush()
    db.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    db.expire_all()
    assert [i.place.name for i in plan.items] == ["국밥", "반찬"]


def test_chat_remembers_slots(db) -> None:
    """대화에서 뽑은 도착지·동행을 순서대로 다시 읽을 수 있는지 (FR-021)"""
    user = m.AppUser(nickname="여행자")
    db.add(user)
    db.flush()
    chat = m.Conversation(user_id=user.user_id)
    chat.messages.append(
        m.ChatMessage(
            sender="USER", content="송정역 도착, 둘이", extracted_slots={"hub": "광주송정역"}
        )
    )
    db.add(chat)
    db.flush()
    db.expire_all()
    assert chat.messages[0].extracted_slots["hub"] == "광주송정역"


def test_coin_balance_view(db) -> None:
    """코인 잔액 뷰가 적립·사용을 합산하는지"""
    user = m.AppUser(nickname="여행자")
    db.add(user)
    db.flush()
    for delta, reason in [(100, m.CoinReason.VISIT), (-30, m.CoinReason.COUPON_EXCHANGE)]:
        db.add(m.CoinLedger(user_id=user.user_id, delta=delta, reason=reason))
    db.flush()
    assert db.get(m.CoinBalance, user.user_id).balance == 70


def test_admin_scope_view_and_grant(db) -> None:
    """권한 받은 매니저는 받은 메뉴만 보이는지"""
    market = make_market(db)
    admin = m.AppUser(nickname="관리자", role=m.UserRole.ADMIN)
    manager = m.AppUser(nickname="매니저", role=m.UserRole.MANAGER)
    db.add_all([admin, manager])
    db.flush()
    db.add(
        m.AccessGrant(
            user_id=manager.user_id,
            market_id=market.market_id,
            menus=[m.GrantMenu.STALL_CHECK],
            granted_by=admin.user_id,
        )
    )
    db.flush()
    scope = db.get(m.UserScope, (manager.user_id, market.market_id))
    assert scope.menus == [m.GrantMenu.STALL_CHECK]
    assert len(db.get(m.UserScope, (admin.user_id, market.market_id)).menus) == 4


def test_vector_search(db) -> None:
    """임베딩을 저장하고 비슷한 점포를 가까운 순서로 찾는지 (pgvector)"""
    market = make_market(db)
    near, far = make_place(db, market, "가까움"), make_place(db, market, "멂")
    near.embedding = [1.0] + [0.0] * 1535
    far.embedding = [0.0, 1.0] + [0.0] * 1534
    db.flush()
    query = [0.9, 0.1] + [0.0] * 1534
    found = db.scalars(
        select(m.Place)
        .where(m.Place.market_id == market.market_id)
        .order_by(m.Place.embedding.cosine_distance(query))
    ).all()
    assert [p.name for p in found] == ["가까움", "멂"]


def test_db_rule_blocks_second_visit_same_day(db) -> None:
    """DB 규칙이 살아 있는지: 같은 점포는 하루 1번만 인증"""
    place = make_place(db, make_market(db), "전집")
    user = m.AppUser(nickname="여행자")
    db.add(user)
    db.flush()
    db.add(m.Visit(user_id=user.user_id, place_id=place.place_id))
    db.flush()
    db.add(m.Visit(user_id=user.user_id, place_id=place.place_id))
    with pytest.raises(IntegrityError):
        db.flush()


def test_markets_api(db_ready) -> None:
    """기존 시장 목록 API가 새 모델로도 그대로 동작하는지"""
    from fastapi.testclient import TestClient

    from app.main import app

    response = TestClient(app).get("/api/v1/markets")
    assert response.status_code == 200
    assert isinstance(response.json(), list)
