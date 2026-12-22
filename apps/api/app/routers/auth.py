"""임시 여행자 만들기 — 로그인 화면(SC-01)을 만들기 전까지 씀"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import GuestToken
from app.services.auth import create_guest

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/guest", response_model=GuestToken, status_code=201)
def guest(db: Session = Depends(get_db)) -> GuestToken:
    return GuestToken(token=create_guest(db))
