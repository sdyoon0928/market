"""점포 상세 API — 점포 미니 홈(SC-22)이 보여 줌 (FR-041·049·065·080)"""

import re
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    DailyStatus,
    Place,
    PlaceType,
    Review,
    SourceStatus,
    StoreDailyStatus,
    StoreNotice,
)
from app.schemas import PlaceDetail, StoreNoticeItem, TodayStatus
from app.services import course as svc

router = APIRouter(prefix="/places", tags=["places"])


def kakao_url(source_url: str | None) -> str | None:
    """출처 주소가 카카오맵 가게 페이지일 때만 https 주소로 돌려줌"""
    found = re.fullmatch(r"https?://place\.map\.kakao\.com/(\d+)", source_url or "")
    return f"https://place.map.kakao.com/{found[1]}" if found else None


@router.get("/{place_id}", response_model=PlaceDetail)
def get_place(place_id: uuid.UUID, db: Session = Depends(get_db)) -> PlaceDetail:
    place = db.get(Place, place_id)
    # 숨긴 점포와 관광지는 없는 점포로 봄
    if (
        place is None
        or place.status is not SourceStatus.ACTIVE
        or place.place_type is not PlaceType.MARKET_STALL
    ):
        raise HTTPException(status_code=404, detail="점포를 찾을 수 없어요.")

    now = datetime.now(ZoneInfo("Asia/Seoul"))
    daily = db.scalar(
        select(StoreDailyStatus).where(
            StoreDailyStatus.place_id == place_id,
            StoreDailyStatus.status_date == now.date(),
            # '확인 필요'는 상인·관리자만 보는 상태라 여행자에게는 보내지 않음
            StoreDailyStatus.status != DailyStatus.NEEDS_CHECK,
        )
    )
    notice = db.scalar(
        select(StoreNotice)
        .where(
            StoreNotice.place_id == place_id,
            StoreNotice.starts_at <= now,
            StoreNotice.ends_at > now,
        )
        .order_by(StoreNotice.starts_at.desc())
        .limit(1)
    )
    # 신고된 리뷰와 QR 인증이 없는 리뷰는 빼고 계산
    shown = (Review.place_id == place_id, Review.qr_verified, ~Review.is_reported)
    count, average = db.execute(
        select(func.count(), func.avg(Review.rating)).select_from(Review).where(*shown)
    ).one()
    recent = db.scalars(
        select(Review.content)
        .where(*shown, Review.content.is_not(None), Review.content != "")
        .order_by(Review.created_at.desc())
        .limit(3)
    )

    hours = place.opening_hours
    known = bool(hours.get("open") and hours.get("close"))
    return PlaceDetail(
        place_id=place.place_id,
        name=place.name,
        market_name=place.market.name if place.market else None,
        category=place.category_small,
        address=place.road_address,
        latitude=float(place.latitude),
        longitude=float(place.longitude),
        phone=place.phone,
        image_url=place.image_url,
        map_url=kakao_url(place.source_url),
        menus=place.representative_menu,
        payment_methods=place.payment_methods,
        open_min=svc.to_min(hours["open"]) if known else None,
        close_min=svc.to_min(hours["close"]) if known else None,
        hours_checked=hours.get("basis") == "STORE",
        location_checked=svc.LOCATION_TAG not in place.tags,
        closed_days=place.closed_days,
        closed_today=svc.is_closed_on(place.closed_days, now.date()),
        parcel_ok=place.parcel_ok,
        today=(
            TodayStatus(
                status=daily.status,
                close_min=(
                    daily.close_time.hour * 60 + daily.close_time.minute
                    if daily.close_time
                    else None
                ),
                updated_at=daily.updated_at,
            )
            if daily
            else None
        ),
        notice=(
            StoreNoticeItem(
                content=notice.content, starts_at=notice.starts_at, ends_at=notice.ends_at
            )
            if notice
            else None
        ),
        review_count=count,
        review_average=round(float(average), 1) if average is not None else None,
        recent_reviews=list(recent),
        base_date=place.data_reference_date,
    )
