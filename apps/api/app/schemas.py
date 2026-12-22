import uuid
from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models import CourseSlot, DailyStatus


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
