"""코스 만들기 규칙 (FR-027·068·079·095)

AI(LLM)가 붙기 전까지 쓰는 '규칙으로 만든 코스'입니다. 프로세스 플로우 P2의
'LLM API 실패 시 규칙 템플릿 코스로 대체'에도 그대로 쓸 수 있습니다.

고르는 순서
    1. 그날·그 시간에 여는 점포만 남김 (영업시간을 모르는 점포는 헛걸음할 수 있어 추천하지 않음)
    2. 대표 시장 중 한 곳을 고름: 말한 시장 → 장날인 시장 → 갈 곳이 많은 시장 → 도착지에서 가까운 시장
    3. 확인된 점포를 먼저 고르고, 가까운 순서로 이어서 걷는 거리를 줄임
"""

import math
import re
import uuid
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    CourseSlot,
    DailyStatus,
    Market,
    MarketCalendar,
    Place,
    PlaceType,
    SourceStatus,
    StoreDailyStatus,
)

WEEKDAYS = "월화수목금토일"  # date.weekday() 순서 (월요일 = 0)

# 시간대별: 첫 점포 도착 시각(0시부터 몇 분), 마지막으로 도착해도 되는 시각, 추천할 점포 수
SLOT_RULES: dict[CourseSlot, tuple[int, int, int]] = {
    CourseSlot.MORNING: (9 * 60 + 20, 12 * 60, 3),
    CourseSlot.AFTERNOON: (14 * 60 + 20, 18 * 60, 3),
    CourseSlot.EVENING: (19 * 60 + 20, 22 * 60, 2),
}
STAY_MIN = {"음식": 40}  # 업종별 머무는 시간(분). 나머지는 20분
WALK_M_PER_MIN = 67  # 걷는 속도 (시속 4km)
LOCATION_TAG = "시장 안 위치 확인 필요"  # 점포 데이터를 넣을 때 붙인 표시 (load_data.py)
MAX_CANDIDATES = 10  # 바꾸기 후보로 함께 보낼 점포 수

# 도착지의 대략 위치 — 가까운 시장을 고를 때만 씀 (이동 시간 안내에는 쓰지 않음)
HUBS = {
    "광주송정역": (35.138, 126.791),
    "유스퀘어": (35.160, 126.879),
    "광주역": (35.165, 126.909),
    "광주공항": (35.140, 126.811),
}


@dataclass
class Stop:
    """코스에 들어갈 수 있는 점포와, 그날의 영업시간"""

    place: Place
    open_min: int
    close_min: int
    daily: StoreDailyStatus | None = None

    @property
    def stay_min(self) -> int:
        return STAY_MIN.get(self.place.category_large or "", 20)

    @property
    def menu_checked(self) -> bool:
        """추정이 아니라 실제로 찾은 메뉴가 있는지"""
        return any(not m.get("estimated") for m in self.place.representative_menu)

    def fits(self, arrive: int) -> bool:
        """그 시각에 도착해 머무는 동안 열려 있는지"""
        return self.open_min <= arrive and arrive + self.stay_min <= self.close_min


@dataclass
class Course:
    market: Market | None = None
    is_market_day: bool = False
    stops: list[Stop] = field(default_factory=list)
    candidates: list[Stop] = field(default_factory=list)


# =====================================================================
# 날짜·시간 계산
# =====================================================================


def to_min(text: str) -> int:
    """'19:20' → 1160 (0시부터 몇 분)"""
    hour, minute = text.split(":")
    return int(hour) * 60 + int(minute)


def next_date(weekday: str, slot: CourseSlot, today: date, now_min: int) -> date:
    """'금' → 다가오는 금요일. 오늘이 그 요일이어도 시간대가 이미 지났으면 다음 주"""
    ahead = (WEEKDAYS.index(weekday) - today.weekday()) % 7
    if ahead == 0 and now_min > SLOT_RULES[slot][0]:
        ahead = 7
    return today + timedelta(days=ahead)


def is_closed_on(closed_days: str | None, day: date) -> bool:
    """휴무일 문장이 그날에 해당하는지. '점포별 상이'처럼 알 수 없으면 False

    읽을 수 있는 모양: '매주 일요일', '매월 둘째·넷째 월요일'
    """
    if not closed_days or not re.search(f"{WEEKDAYS[day.weekday()]}요일", closed_days):
        return False
    if "매월" not in closed_days:
        return True
    nth = ["첫째", "둘째", "셋째", "넷째", "다섯째"][(day.day - 1) // 7]
    return nth in closed_days


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """두 지점 사이 직선거리(m)"""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (
        math.sin((p2 - p1) / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 2 * 6_371_000 * math.asin(math.sqrt(a))


def walk_min(a: Place, b: Place) -> int:
    """점포 사이 걷는 시간(분). 골목을 돌아가는 것을 생각해 직선거리의 1.3배, 최소 2분

    앱의 logic.ts walkMin과 같은 계산이어야 도착 시각이 서로 맞음
    """
    meters = distance_m(
        float(a.latitude), float(a.longitude), float(b.latitude), float(b.longitude)
    )
    return max(2, math.ceil(meters * 1.3 / WALK_M_PER_MIN))


# =====================================================================
# 점포 고르기
# =====================================================================


def find_open_stores(db: Session, market_ids: list[uuid.UUID], day: date) -> list[Stop]:
    """그날 여는 점포와 영업시간. 상인이 '오늘 영업 상태'를 입력했으면 그것을 먼저 따름"""
    rows = db.execute(
        select(Place, StoreDailyStatus)
        .outerjoin(
            StoreDailyStatus,
            (StoreDailyStatus.place_id == Place.place_id) & (StoreDailyStatus.status_date == day),
        )
        .where(
            Place.market_id.in_(market_ids),
            Place.place_type == PlaceType.MARKET_STALL,
            Place.status == SourceStatus.ACTIVE,
        )
        .order_by(Place.name)
    )
    stops = []
    for place, daily in rows:
        hours = place.opening_hours
        if not hours.get("open") or not hours.get("close"):
            continue  # 영업시간을 모름
        if daily and daily.status in (DailyStatus.DAY_OFF, DailyStatus.NEEDS_CHECK):
            continue
        if not daily and is_closed_on(place.closed_days, day):
            continue
        close = to_min(hours["close"])
        if daily and daily.close_time:  # 일찍 닫음·늦게까지
            close = daily.close_time.hour * 60 + daily.close_time.minute
        stops.append(Stop(place, to_min(hours["open"]), close, daily))
    return stops


def plan_stops(stores: list[Stop], slot: CourseSlot) -> list[Stop]:
    """좋은 점포를 먼저 고른 뒤, 가까운 곳부터 이어서 순서를 정함"""
    start, last_arrival, limit = SLOT_RULES[slot]
    pool = [s for s in stores if s.fits(start)]
    # 확인 완료 → 메뉴를 찾은 곳 → 시장 안 위치가 확실한 곳 (같으면 이름순)
    pool.sort(
        key=lambda s: (
            s.place.verified_at is None,
            not s.menu_checked,
            LOCATION_TAG in s.place.tags,
            s.place.name,
        )
    )
    # 같은 업종(예: 통닭집 두 곳)이 겹치지 않게 업종마다 한 곳씩 먼저 고르고, 나머지는 뒤로 보냄
    kinds: set[str] = set()
    first, second = [], []
    for s in pool:
        kind = s.place.category_small
        (second if kind and kind in kinds else first).append(s)
        if kind:
            kinds.add(kind)
    pool = first + second
    chosen, rest = pool[:limit], pool[limit:]
    route: list[Stop] = []
    clock = start
    while len(route) < limit:
        fitting = [
            (walk_min(route[-1].place, s.place) if route else 0, i, s)
            for i, s in enumerate(chosen or rest)
        ]
        fitting = [
            (w, i, s) for w, i, s in fitting if s.fits(clock + w) and clock + w <= last_arrival
        ]
        if not fitting:
            if chosen and rest:
                chosen = []  # 고른 곳 중에 갈 수 있는 곳이 없으면 나머지에서 찾음
                continue
            break
        walk, _, best = min(fitting, key=lambda f: f[:2])
        route.append(best)
        clock += walk + best.stay_min
        (chosen if best in chosen else rest).remove(best)
    return route


def make_course(
    db: Session,
    day: date,
    slot: CourseSlot,
    hub: str,
    market_name: str | None = None,
    used: set[uuid.UUID] | None = None,
) -> Course:
    """한 시간대의 코스. used = 같은 여행의 다른 시간대에 이미 넣은 점포(되도록 뺌)"""
    query = select(Market).where(Market.is_pilot, Market.status == SourceStatus.ACTIVE)
    if market_name:
        query = query.where(Market.name == market_name)
    markets = list(db.scalars(query.order_by(Market.name)))
    if not markets:
        return Course()

    ids = [m.market_id for m in markets]
    market_days = set(
        db.scalars(
            select(MarketCalendar.market_id).where(
                MarketCalendar.market_id.in_(ids),
                MarketCalendar.calendar_date == day,
                MarketCalendar.is_open,
            )
        )
    )
    stores = find_open_stores(db, ids, day)
    hub_at = HUBS.get(hub)

    options = []
    for market in markets:
        here = [s for s in stores if s.place.market_id == market.market_id]
        fresh = [s for s in here if s.place.place_id not in (used or set())]
        route = plan_stops(fresh, slot)
        if len(route) < 2:  # 안 쓴 점포만으로 모자라면 다시 넣음
            route = plan_stops(here, slot)
        far = distance_m(*hub_at, float(market.latitude), float(market.longitude)) if hub_at else 0
        is_day = market.market_id in market_days
        # 큰 값이 먼저: 두 곳 이상 갈 수 있는지 → 장날 → 갈 곳 수 → 가까움
        options.append(
            ((min(len(route), 2), is_day, len(route), -far), market, is_day, here, route)
        )
    _, market, is_day, here, route = max(options, key=lambda o: o[0])
    if not route:
        return Course(market=market if market_name else None, is_market_day=is_day)

    start = SLOT_RULES[slot][0]
    in_route = {s.place.place_id for s in route}
    others = [
        s for s in here if s.place.place_id not in in_route and s.close_min > start + s.stay_min
    ]
    others.sort(key=lambda s: (not s.menu_checked, s.place.name))
    return Course(market, is_day, route, others[:MAX_CANDIDATES])


def next_market_day(db: Session, day: date) -> tuple[Market, date] | None:
    """그날 이후 가장 가까운 대표 시장의 장날"""
    row = db.execute(
        select(Market, MarketCalendar.calendar_date)
        .join(MarketCalendar, MarketCalendar.market_id == Market.market_id)
        .where(Market.is_pilot, MarketCalendar.is_open, MarketCalendar.calendar_date >= day)
        .order_by(MarketCalendar.calendar_date, Market.name)
        .limit(1)
    ).first()
    return (row[0], row[1]) if row else None
