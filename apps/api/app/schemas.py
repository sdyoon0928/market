import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models import CourseSlot, DailyStatus, VerificationMethod


class MarketSummary(BaseModel):
    market_id: uuid.UUID
    name: str
    market_type: str | None = None
    open_cycle: str | None = None
    road_address: str | None = None
    latitude: Decimal
    longitude: Decimal
    item_categories: str | None = None

    model_config = ConfigDict(from_attributes=True)



# =====================================================================
# 코스 추천 (POST /api/v1/courses/recommend)
# =====================================================================


class CourseRequest(BaseModel):
    """챗봇이 문장에서 뽑은 여행 조건"""

    hub: str = Field(max_length=100)  # 도착지 (예: 광주송정역)
    weekday: Literal["월", "화", "수", "목", "금", "토", "일"]
    slot: CourseSlot  # 먼저 보여 줄 시간대
    market_name: str | None = Field(default=None, max_length=200)  # 시장을 콕 집어 말했을 때
    market_day: bool = False  # '장날', '5일장'을 말했을 때


class MenuItem(BaseModel):
    name: str
    price: int | None = None
    estimated: bool = False  # True면 확인하지 않은 추정 메뉴


class CourseStore(BaseModel):
    """코스에 들어가는 점포. 시각은 0시부터 몇 분인지로 보냄 (예: 21시 = 1260)"""

    place_id: uuid.UUID
    name: str
    category: str | None
    address: str | None
    latitude: float
    longitude: float
    menus: list[MenuItem]
    payment_methods: list[str]
    open_min: int
    close_min: int
    hours_checked: bool  # False면 시장 공통 영업시간이라 점포와 다를 수 있음
    location_checked: bool  # False면 시장 안 정확한 위치를 아직 확인하지 못함
    closed_days: str | None
    daily_status: DailyStatus | None  # 상인이 입력한 그날 상태. 없으면 None
    stay_min: int
    reason: str


class CourseMarket(BaseModel):
    market_id: uuid.UUID
    name: str
    is_market_day: bool


class SlotCourse(BaseModel):
    """한 시간대의 코스. 여는 점포를 못 찾으면 stores가 비어 있음"""

    slot: CourseSlot
    start_min: int
    market: CourseMarket | None
    stores: list[CourseStore]
    candidates: list[CourseStore]  # [바꾸기]에서 고를 수 있는 같은 시장 점포
    base_date: date | None  # 점포 정보 기준일 (가장 오래된 것)


class CourseResponse(BaseModel):
    travel_date: date
    courses: list[SlotCourse]
    notice: str | None = None  # 앱이 챗봇 말풍선으로 보여 줄 안내


# =====================================================================
# 점포 미니 홈 (GET /api/v1/places/{place_id})
# =====================================================================


class TodayStatus(BaseModel):
    """상인이 입력한 오늘 영업 상태"""

    status: DailyStatus
    close_min: int | None  # 일찍 닫음·늦게까지일 때 닫는 시각 (0시부터 몇 분)
    updated_at: datetime


class StoreNoticeItem(BaseModel):
    """지금 보이는 사장님 소식 1개"""

    content: str
    starts_at: datetime
    ends_at: datetime


class PlaceDetail(BaseModel):
    """점포 미니 홈(SC-22)에 필요한 정보. 모르는 값은 None이나 빈 목록"""

    place_id: uuid.UUID
    name: str
    market_name: str | None
    category: str | None
    address: str | None
    latitude: float
    longitude: float
    phone: str | None
    image_url: str | None
    map_url: str | None  # 카카오맵 가게 페이지
    menus: list[MenuItem]
    payment_methods: list[str]
    open_min: int | None
    close_min: int | None
    hours_checked: bool
    location_checked: bool
    closed_days: str | None
    closed_today: bool  # 오늘이 정기 휴무일인지
    parcel_ok: bool
    today: TodayStatus | None
    notice: StoreNoticeItem | None
    review_count: int
    review_average: float | None
    recent_reviews: list[str]  # 최근 한 줄 리뷰 최대 3개
    base_date: date | None


# =====================================================================
# 임시 여행자 · QR 방문 인증 (SC-08)
# =====================================================================


class GuestToken(BaseModel):
    """앱이 휴대폰에 보관하고 요청마다 보내는 값. 다시 알려 줄 수 없음"""

    token: str


class VisitRequest(BaseModel):
    code: str = Field(min_length=1, max_length=300)  # QR에서 읽은 주소, 또는 주소 끝의 코드
    method: VerificationMethod = VerificationMethod.QR  # URL = 주소를 직접 입력함


class StampProgress(BaseModel):
    """오늘 이 시장에서 인증한 점포 수와 시장 스탬프"""

    market_name: str
    visited: int  # 오늘 인증한 점포 수 (최대 need)
    need: int
    earned_now: bool  # 이번 인증으로 스탬프를 받았는지


class VisitResult(BaseModel):
    result: Literal["VERIFIED", "ALREADY", "OWN_STORE"]
    place_id: uuid.UUID
    place_name: str
    coins: int  # 이번에 받은 코인 (방문 + 스탬프)
    visit_coins: int
    stamp_coins: int
    balance: int  # 모은 코인 합계
    stamp: StampProgress | None
    badge_earned: bool  # 4개 시장 완주 배지를 이번에 받았는지 (FR-093)


# =====================================================================
# 인증 리뷰 (SC-19)
# =====================================================================


class MyVisit(BaseModel):
    """이 점포를 24시간 안에 인증한 기록"""

    place_name: str
    market_name: str | None
    visited_at: datetime
    reviewed: bool  # 이 방문으로 이미 리뷰를 썼는지


class ImprovementIn(BaseModel):
    """상인에게만 보이는 개선 요청"""

    category: Literal["결제 수단", "가격 표시", "위생·청결", "안내·친절", "기타"]
    content: str = Field(default="", max_length=200)


class ReviewIn(BaseModel):
    place_id: uuid.UUID
    rating: int = Field(ge=1, le=5)
    content: str = Field(default="", max_length=100)
    improvement: ImprovementIn | None = None
