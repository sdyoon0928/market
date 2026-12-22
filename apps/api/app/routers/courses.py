"""코스 추천 API — 챗봇(SC-05)이 부르고 코스 결과(SC-06)가 보여 줌"""

from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import CourseSlot
from app.schemas import (
    CourseMarket,
    CourseRequest,
    CourseResponse,
    CourseStore,
    SlotCourse,
)
from app.services import course as svc

router = APIRouter(prefix="/courses", tags=["courses"])


def make_reason(stop: svc.Stop, is_market_day: bool) -> str:
    """추천 이유 한 줄 (FR-035). 데이터로 확인되는 것만 적음"""
    reasons = []
    if is_market_day:
        reasons.append("장날이라 추천")
    if stop.menu_checked:
        reasons.append("대표 메뉴가 알려진 곳")
    if any(p.startswith("온누리") for p in stop.place.payment_methods):
        reasons.append("온누리상품권 사용 가능")
    return " · ".join(reasons) or "이 시간대에 여는 곳"


def to_store(stop: svc.Stop, is_market_day: bool) -> CourseStore:
    p = stop.place
    return CourseStore(
        place_id=p.place_id,
        name=p.name,
        category=p.category_small,
        address=p.road_address,
        latitude=float(p.latitude),
        longitude=float(p.longitude),
        menus=p.representative_menu,
        payment_methods=p.payment_methods,
        open_min=stop.open_min,
        close_min=stop.close_min,
        # 상인이 그날 상태를 넣었거나, 점포에서 확인한 영업시간이면 True
        hours_checked=stop.daily is not None or p.opening_hours.get("basis") == "STORE",
        location_checked=svc.LOCATION_TAG not in p.tags,
        closed_days=p.closed_days,
        daily_status=stop.daily.status if stop.daily else None,
        stay_min=stop.stay_min,
        reason=make_reason(stop, is_market_day),
    )


@router.post("/recommend", response_model=CourseResponse)
def recommend(req: CourseRequest, db: Session = Depends(get_db)) -> CourseResponse:
    """오전·오후·저녁 코스를 한 번에 만들어 줌. 말한 시간대를 먼저 만들어 좋은 점포를 배정함"""
    now = datetime.now(ZoneInfo("Asia/Seoul"))
    day = svc.next_date(req.weekday, req.slot, now.date(), now.hour * 60 + now.minute)

    # 장날을 원하면 장날인 시장으로, 그날 장날이 없으면 안내만 하고 평소대로 추천
    # (장날 시장은 말한 시간대에만 적용. 일찍 닫는 시장이면 저녁 코스가 비어 버리기 때문)
    day_market, notices = None, []
    if svc.WEEKDAYS[now.weekday()] == req.weekday and day != now.date():
        notices.append(f"오늘 그 시간대는 이미 지나서 다음 주 {req.weekday}요일로 만들었어요.")
    if req.market_day and not req.market_name:
        found = svc.next_market_day(db, day)
        if found and found[1] == day:
            day_market = found[0].name
        elif found:
            when = f"{found[1].month}월 {found[1].day}일({svc.WEEKDAYS[found[1].weekday()]})"
            notices.append(
                f"{day.month}월 {day.day}일에는 장날인 대표 시장이 없어요. "
                f"가장 가까운 장날은 {when} {found[0].name}이에요."
            )

    order = [req.slot, *(s for s in CourseSlot if s is not req.slot)]
    used: set = set()
    made: dict[CourseSlot, svc.Course] = {}
    for slot in order:
        name = req.market_name or (day_market if slot is req.slot else None)
        made[slot] = svc.make_course(db, day, slot, req.hub, name, used)
        used |= {s.place.place_id for s in made[slot].stops}

    courses = []
    for slot in CourseSlot:
        c = made[slot]
        dates = [s.place.data_reference_date for s in c.stops if s.place.data_reference_date]
        courses.append(
            SlotCourse(
                slot=slot,
                start_min=svc.SLOT_RULES[slot][0],
                market=(
                    CourseMarket(
                        market_id=c.market.market_id,
                        name=c.market.name,
                        is_market_day=c.is_market_day,
                    )
                    if c.market
                    else None
                ),
                stores=[to_store(s, c.is_market_day) for s in c.stops],
                candidates=[to_store(s, c.is_market_day) for s in c.candidates],
                base_date=min(dates) if dates else None,
            )
        )
    return CourseResponse(travel_date=day, courses=courses, notice="\n".join(notices) or None)
