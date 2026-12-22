"""점포 QR 코드 만들기·확인하기 (FR-041)

QR에 들어가는 주소: https://jangttara.kr/q/코드10자리
코드는 '점포 번호 + 서버만 아는 비밀 값'으로 계산합니다.
    - 비밀 값을 모르면 다른 가게 코드를 만들 수 없음 (위조 방지)
    - 같은 점포는 언제나 같은 코드 → DB를 새로 만들어도 인쇄한 QR을 계속 쓸 수 있음
    - DB에는 코드를 그대로 두지 않고 해시만 저장함
"""

import hashlib
import hmac
import re
import uuid

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import QrCode, QrType

# 손으로 옮겨 적을 때 헷갈리는 0·o·1·l을 뺀 글자 32개
ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz"
CODE_LENGTH = 10


def store_code(place_id: uuid.UUID) -> str:
    """점포의 QR 코드 10자리"""
    secret = get_settings().qr_secret.encode()
    digest = hmac.new(secret, f"STORE:{place_id}".encode(), hashlib.sha256).digest()
    return "".join(ALPHABET[b % len(ALPHABET)] for b in digest[:CODE_LENGTH])


def store_url(place_id: uuid.UUID) -> str:
    return get_settings().qr_base_url + store_code(place_id)


def hash_code(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def read_code(text: str) -> str | None:
    """QR 주소나 직접 입력한 글자에서 코드만 꺼냄. 장따라 QR이 아니면 None"""
    code = f"[{ALPHABET}]{{{CODE_LENGTH}}}"
    # 'https://jangttara.kr/q/코드', 'jangttara.kr/q/코드', '코드'
    base = re.escape(get_settings().qr_base_url.split("://")[-1])
    found = re.fullmatch(rf"(?:(?:https?://)?{base})?({code})/?", text.strip().lower())
    return found[1] if found else None


def issue_store_qr(db: Session, place_ids: list[uuid.UUID]) -> None:
    """점포 QR을 DB에 등록. 이미 있으면 그대로 둠 (꺼 둔 QR을 다시 켜지 않음)"""
    if not place_ids:
        return
    rows = [
        {"qr_type": QrType.STORE, "place_id": pid, "token_hash": hash_code(store_code(pid))}
        for pid in place_ids
    ]
    # 비밀 값을 바꾸기 전에 만든 QR(연습용 등)은 더 쓸 수 없게 끔
    db.execute(
        update(QrCode)
        .where(
            QrCode.place_id.in_(place_ids),
            QrCode.token_hash.not_in([row["token_hash"] for row in rows]),
        )
        .values(is_active=False)
    )
    db.execute(insert(QrCode).values(rows).on_conflict_do_nothing(index_elements=["token_hash"]))


def find_qr(db: Session, code: str) -> QrCode | None:
    return db.scalar(select(QrCode).where(QrCode.token_hash == hash_code(code), QrCode.is_active))
