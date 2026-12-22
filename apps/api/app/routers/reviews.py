"""인증 리뷰 API — 리뷰 쓰기 화면(SC-19)이 부름"""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AppUser, ImprovementRequest, Place, Review
from app.schemas import MyVisit, ReviewIn
from app.services import review as svc
from app.services.auth import current_user

router = APIRouter(tags=["reviews"])


@router.get("/places/{place_id}/my-visit", response_model=MyVisit | None)
def my_visit(
    place_id: uuid.UUID,
    user: AppUser = Depends(current_user),
    db: Session = Depends(get_db),
) -> MyVisit | None:
    """리뷰를 쓸 수 있는 방문. 24시간 안에 인증하지 않았으면 null"""
    visit = svc.recent_visit(db, user, place_id)
    if visit is None:
        return None
    place = db.get(Place, place_id)
    return MyVisit(
        place_name=place.name,
        market_name=place.market.name if place.market else None,
        visited_at=visit.visited_at,
        reviewed=svc.is_reviewed(db, visit),
    )


@router.post("/reviews", status_code=201)
def write_review(
    req: ReviewIn,
    user: AppUser = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict[str, uuid.UUID]:
    content = req.content.strip()
    wish = req.improvement.content.strip() if req.improvement else ""
    if svc.has_bad_word(content) or svc.has_bad_word(wish):
        raise HTTPException(status_code=400, detail="욕설이 들어 있어요. 고쳐서 다시 올려 주세요.")

    # [올리기]를 거의 동시에 두 번 눌러도 하나만 저장되게 차례대로 처리
    db.execute(select(AppUser.user_id).where(AppUser.user_id == user.user_id).with_for_update())
    visit = svc.recent_visit(db, user, req.place_id)
    if visit is None:
        raise HTTPException(status_code=403, detail="QR로 방문을 인증한 뒤 쓸 수 있어요.")
    if svc.is_reviewed(db, visit):
        raise HTTPException(status_code=409, detail="이 방문의 리뷰는 이미 올렸어요.")

    review = Review(
        user_id=user.user_id,
        visit_id=visit.visit_id,
        market_id=visit.market_id,
        place_id=req.place_id,
        rating=req.rating,
        content=content or None,
        qr_verified=True,
    )
    db.add(review)
    db.flush()
    if req.improvement:
        # DB에 종류 칸이 따로 없어 내용 앞에 [종류]를 붙여 둠
        text = f"[{req.improvement.category}] {wish}".strip()
        db.add(ImprovementRequest(review_id=review.review_id, place_id=req.place_id, content=text))
    db.commit()
    return {"review_id": review.review_id}
