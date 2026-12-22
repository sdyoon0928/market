"""인증 리뷰 규칙 (프로세스 플로우 P6, FR-043)

24시간 안에 QR로 인증한 점포에만 쓸 수 있음
방문 한 번에 리뷰 하나
욕설이 있으면 저장하지 않고 고쳐 달라고 안내
"""

import re
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.models import AppUser, Review, Visit

REVIEW_HOURS = 24

# 자주 쓰는 욕설만 막는 간단한 목록. '날씨 발표', '새끼보 국밥' 같은 보통 말은 걸리지 않게 함
BAD_WORDS = re.compile(
    r"씨[1!]*발|(?<![0-9])시발(?!점|역|지)|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|(?:개|이|저|그)\s*새끼(?!\s*[가-힣])"
    r"|개새끼|좆|지랄|미친\s*[놈년]"
)


def has_bad_word(text: str) -> bool:
    return bool(BAD_WORDS.search(text))


def recent_visit(db: Session, user: AppUser, place_id: uuid.UUID) -> Visit | None:
    """24시간 안의 가장 최근 방문"""
    return db.scalar(
        select(Visit)
        .where(
            Visit.user_id == user.user_id,
            Visit.place_id == place_id,
            Visit.visited_at > datetime.now(UTC) - timedelta(hours=REVIEW_HOURS),
        )
        .order_by(Visit.visited_at.desc())
        .limit(1)
    )


def is_reviewed(db: Session, visit: Visit) -> bool:
    return bool(db.scalar(select(exists().where(Review.visit_id == visit.visit_id))))
