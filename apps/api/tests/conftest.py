"""여러 테스트가 함께 쓰는 준비 코드"""

import pytest
from sqlalchemy import update
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import models as m
from app.database import engine, get_db
from app.main import app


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
