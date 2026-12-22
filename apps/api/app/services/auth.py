"""누가 보낸 요청인지 확인하기

로그인(카카오·이메일)을 만들기 전까지는 휴대폰마다 '임시 여행자' 계정을 씁니다.
    - app_user에 auth_provider = 'guest'로 저장, 비밀 토큰은 휴대폰에만 있고 DB에는 해시만 둠
    - 나중에 로그인하면 이 계정의 코인·방문 기록을 로그인 계정에 이어 붙일 예정
"""

import hashlib
import secrets

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AppUser

GUEST = "guest"
bearer = HTTPBearer(auto_error=False)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_guest(db: Session) -> str:
    """임시 여행자를 만들고 토큰을 돌려줌"""
    token = secrets.token_urlsafe(32)
    db.add(AppUser(nickname="여행자", auth_provider=GUEST, auth_provider_id=hash_token(token)))
    db.commit()
    return token


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> AppUser:
    """요청에 든 토큰의 주인. 없거나 틀리면 401"""
    user = None
    if credentials:
        user = db.scalar(
            select(AppUser).where(
                AppUser.auth_provider == GUEST,
                AppUser.auth_provider_id == hash_token(credentials.credentials),
                AppUser.status == "ACTIVE",
            )
        )
    if user is None:
        raise HTTPException(status_code=401, detail="다시 시작해 주세요.")
    return user
