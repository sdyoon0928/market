"""DB 테이블을 파이썬 클래스로 옮긴 파일 (SQLAlchemy 모델)

- 기준: docs/solo_mvp/schema_v2.3.sql · ERD_v2.3.md — 테이블 28개 + 뷰 2개
- 테이블을 만드는 원본은 schema_v2.3.sql 하나입니다. 이 파일은 '이미 있는 테이블'을 읽고 쓰는 용도라
  Base.metadata.create_all()로 테이블을 만들지 마세요. (CHECK·트리거·부분 유니크 규칙은 SQL에만 있음)
- 스키마를 고치면 이 파일도 함께 고치고 `pytest`를 돌리세요. tests/test_models.py가 실제 DB와
  컬럼 이름·타입·필수 여부·연결(FK)이 같은지 비교해 줍니다.
- 우선순위 표시: [Must] [Should] [Could] — PRD MoSCoW와 같음
"""

import enum
import uuid
from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated, Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    Time,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, ENUM, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# =====================================================================
# 값 목록 (ENUM) — 정해진 값만 들어가는 칸. 이름과 값이 DB와 같아야 함
# =====================================================================


class UserRole(str, enum.Enum):
    """역할"""

    TRAVELER = "TRAVELER"  # 여행자
    MERCHANT = "MERCHANT"  # 상인
    MANAGER = "MANAGER"  # 상인회 매니저
    GOV = "GOV"  # 지자체 담당자
    ADMIN = "ADMIN"  # 관리자
    SUPER_ADMIN = "SUPER_ADMIN"  # 최고관리자 (1명만)


class PlaceType(str, enum.Enum):
    """장소 종류"""

    MARKET_STALL = "MARKET_STALL"  # 시장 안 점포·좌판
    ATTRACTION = "ATTRACTION"
    RESTAURANT = "RESTAURANT"
    CAFE = "CAFE"
    PARKING = "PARKING"
    TOILET = "TOILET"
    CULTURE = "CULTURE"
    ETC = "ETC"


class UnitType(str, enum.Enum):
    """판매 단위"""

    STORE = "STORE"  # 점포
    STALL = "STALL"  # 좌판


class PlanStatus(str, enum.Enum):
    """코스 상태"""

    DRAFT = "DRAFT"  # 저장 전
    SAVED = "SAVED"  # 일정에 저장함
    COMPLETED = "COMPLETED"
    DELETED = "DELETED"


class SourceStatus(str, enum.Enum):
    """공공데이터 상태"""

    ACTIVE = "ACTIVE"
    SUSPECTED_CLOSED = "SUSPECTED_CLOSED"  # 폐업 의심
    CLOSED = "CLOSED"
    HIDDEN = "HIDDEN"


class DailyStatus(str, enum.Enum):
    """오늘 영업 상태"""

    NORMAL = "NORMAL"  # 평소대로
    EARLY_CLOSE = "EARLY_CLOSE"  # 일찍 닫음
    LATE_OPEN = "LATE_OPEN"  # 늦게까지
    DAY_OFF = "DAY_OFF"  # 오늘 쉼
    NEEDS_CHECK = "NEEDS_CHECK"  # 확인 필요 (여행자에게는 보이지 않음)


class StatusSetter(str, enum.Enum):
    """영업 상태를 누가 입력했는지"""

    MERCHANT = "MERCHANT"
    MANAGER = "MANAGER"
    ADMIN = "ADMIN"
    SYSTEM = "SYSTEM"


class CourseSlot(str, enum.Enum):
    """코스 시간대"""

    MORNING = "MORNING"  # 오전 9~12시 [Should] FR-095
    AFTERNOON = "AFTERNOON"  # 오후 14~18시
    EVENING = "EVENING"  # 저녁 19시~


class QrType(str, enum.Enum):
    """QR 종류"""

    STORE = "STORE"
    MARKET = "MARKET"
    FESTIVAL = "FESTIVAL"  # [Could] 지자체 발급


class VerificationMethod(str, enum.Enum):
    """방문 인증 방법"""

    QR = "QR"
    URL = "URL"  # QR 인식 실패 시 주소로 열기


class CoinReason(str, enum.Enum):
    """코인이 늘거나 준 이유"""

    VISIT = "VISIT"  # +100 방문 인증
    MARKET_STAMP = "MARKET_STAMP"  # +200 시장 스탬프
    COUPON_EXCHANGE = "COUPON_EXCHANGE"  # 쿠폰으로 바꿈 (빼기)
    ADMIN_ADJUST = "ADMIN_ADJUST"


class CouponKind(str, enum.Enum):
    """쿠폰 종류"""

    SERVICE_MENU = "SERVICE_MENU"
    DISCOUNT = "DISCOUNT"
    REVISIT = "REVISIT"
    FESTIVAL = "FESTIVAL"


class CouponFunder(str, enum.Enum):
    """쿠폰 비용을 내는 곳"""

    MERCHANT = "MERCHANT"  # 상인 현물
    LOCAL_GOV = "LOCAL_GOV"  # 지자체


class IssueReason(str, enum.Enum):
    """쿠폰을 받은 이유"""

    COIN_EXCHANGE = "COIN_EXCHANGE"
    TIME_SLOT = "TIME_SLOT"  # 저녁 인증 → 다음 날 오전 쿠폰 등
    FESTIVAL_QR = "FESTIVAL_QR"


class SettleStatus(str, enum.Enum):
    """정산 상태"""

    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    PAID = "PAID"


class ImproveStatus(str, enum.Enum):
    """개선 요청 처리 상태"""

    RECEIVED = "RECEIVED"  # 접수
    IN_REVIEW = "IN_REVIEW"  # 검토 중
    DONE = "DONE"  # 완료
    NOT_POSSIBLE = "NOT_POSSIBLE"  # 반영 어려움


class StorageType(str, enum.Enum):
    """짐 보관 장소 종류"""

    LOCKER = "LOCKER"  # 보관함
    CENTER = "CENTER"  # 고객지원센터
    PARCEL_DESK = "PARCEL_DESK"  # 택배 접수처


class GrantMenu(str, enum.Enum):
    """권한으로 줄 수 있는 메뉴 4개"""

    DASHBOARD = "DASHBOARD"  # 운영 대시보드
    CSV_EXPORT = "CSV_EXPORT"  # 지자체 보고용 CSV
    STALL_CHECK = "STALL_CHECK"  # 좌판 체크
    MERCHANT_NOTICE = "MERCHANT_NOTICE"  # 상인회 공지 쓰기


class AuditAction(str, enum.Enum):
    """권한 변경 기록의 종류"""

    GRANT = "GRANT"
    REVOKE = "REVOKE"
    ROLE_CHANGE = "ROLE_CHANGE"
    ACCOUNT_INVITE = "ACCOUNT_INVITE"
    CSV_EXPORT = "CSV_EXPORT"


def pg_enum(py_enum: type[enum.Enum], name: str) -> ENUM:
    """DB에 이미 있는 ENUM 타입과 연결 (create_type=False: 새로 만들지 않음)"""
    return ENUM(py_enum, name=name, create_type=False)


# =====================================================================
# 자주 쓰는 칸 모양 — 여러 테이블에서 똑같이 쓰는 것을 한 번만 정의
# =====================================================================

# 고유 번호: 값을 넣지 않으면 DB가 자동으로 만들어 줌
UuidPk = Annotated[
    uuid.UUID,
    mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")),
]
# 만든 시각: 값을 넣지 않으면 지금 시각
CreatedAt = Annotated[datetime, mapped_column(DateTime(timezone=True), server_default=func.now())]
# 고친 시각: 수정할 때마다 자동으로 지금 시각
UpdatedAt = Annotated[
    datetime,
    mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now()),
]
# 시간대 포함 시각 / 위도·경도
Timestamp = Annotated[datetime, mapped_column(DateTime(timezone=True))]
Coordinate = Annotated[Decimal, mapped_column(Numeric(10, 7))]


def fk(target: str, ondelete: str, **kwargs: Any) -> Any:
    """다른 테이블과 연결하는 칸 (FK). ondelete = 연결된 행이 지워질 때의 동작

    CASCADE: 같이 지움 · SET NULL: 비움 · RESTRICT: 지우지 못하게 막음
    """
    return mapped_column(UUID(as_uuid=True), ForeignKey(target, ondelete=ondelete), **kwargs)


# =====================================================================
# 1. 계정
# =====================================================================


class AppUser(Base):
    """[Must] 모든 사용자. 상인·관리자도 여기에 있고 role로 구분"""

    __tablename__ = "app_user"

    user_id: Mapped[UuidPk]
    role: Mapped[UserRole] = mapped_column(
        pg_enum(UserRole, "user_role"), server_default=UserRole.TRAVELER.value
    )
    email: Mapped[str | None] = mapped_column(String(255), unique=True)
    nickname: Mapped[str] = mapped_column(String(50))
    auth_provider: Mapped[str | None] = mapped_column(String(20))  # kakao / email
    auth_provider_id: Mapped[str | None] = mapped_column(String(255))
    password_hash: Mapped[str | None] = mapped_column(String(255))  # 이메일 로그인용 (암호화된 값)
    preferences: Mapped[dict[str, Any]] = mapped_column(
        JSONB, server_default=text("'{}'::jsonb")
    )  # 여행 스타일
    invited_by: Mapped[uuid.UUID | None] = fk("app_user.user_id", "SET NULL")  # [Should] FR-011
    status: Mapped[str] = mapped_column(String(20), server_default="ACTIVE")
    created_at: Mapped[CreatedAt]
    updated_at: Mapped[UpdatedAt]


# =====================================================================
# 2. 시장·점포
# =====================================================================


class Market(Base):
    """[Must] 전통시장"""

    __tablename__ = "market"

    market_id: Mapped[UuidPk]
    name: Mapped[str] = mapped_column(String(200))
    market_type: Mapped[str | None] = mapped_column(String(50))
    open_cycle: Mapped[str | None] = mapped_column(String(50))  # 장날 규칙 (예: 2·7일)
    road_address: Mapped[str | None] = mapped_column(String(255))
    jibun_address: Mapped[str | None] = mapped_column(String(255))
    latitude: Mapped[Coordinate]
    longitude: Mapped[Coordinate]
    phone: Mapped[str | None] = mapped_column(String(30))
    item_categories: Mapped[str | None] = mapped_column(Text)
    parking_summary: Mapped[str | None] = mapped_column(Text)
    toilet_summary: Mapped[str | None] = mapped_column(Text)
    is_pilot: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))  # 시범 4개 시장
    symbol_name: Mapped[str | None] = mapped_column(String(50))  # 상징 시안 (기차표·부엉이·말·통닭)
    stamp_image_url: Mapped[str | None] = mapped_column(Text)
    # 데이터 출처
    source_name: Mapped[str] = mapped_column(String(100))
    source_record_id: Mapped[str | None] = mapped_column(String(150))
    source_url: Mapped[str | None] = mapped_column(Text)
    data_reference_date: Mapped[date | None] = mapped_column(Date)
    fetched_at: Mapped[CreatedAt]
    verified_at: Mapped[Timestamp | None]
    status: Mapped[SourceStatus] = mapped_column(
        pg_enum(SourceStatus, "source_status"), server_default=SourceStatus.ACTIVE.value
    )

    places: Mapped[list["Place"]] = relationship(back_populates="market", passive_deletes=True)


class MarketCalendar(Base):
    """[Must] 날짜별 장날 여부 (시장·날짜마다 1행)"""

    __tablename__ = "market_calendar"

    calendar_id: Mapped[UuidPk]
    market_id: Mapped[uuid.UUID] = fk("market.market_id", "CASCADE")
    calendar_date: Mapped[date] = mapped_column(Date)
    is_open: Mapped[bool] = mapped_column(Boolean)
    source: Mapped[str] = mapped_column(String(100))
    note: Mapped[str | None] = mapped_column(String(255))


class Place(Base):
    """[Must] 시장 안 점포·좌판 + 주변 관광지"""

    __tablename__ = "place"

    place_id: Mapped[UuidPk]
    market_id: Mapped[uuid.UUID | None] = fk("market.market_id", "SET NULL")
    owner_user_id: Mapped[uuid.UUID | None] = fk("app_user.user_id", "SET NULL")  # 상인
    place_type: Mapped[PlaceType] = mapped_column(pg_enum(PlaceType, "place_type"))
    unit_type: Mapped[UnitType | None] = mapped_column(pg_enum(UnitType, "unit_type"))
    name: Mapped[str] = mapped_column(String(200))
    category_large: Mapped[str | None] = mapped_column(String(100))
    category_mid: Mapped[str | None] = mapped_column(String(100))
    category_small: Mapped[str | None] = mapped_column(String(100))
    road_address: Mapped[str | None] = mapped_column(String(255))
    latitude: Mapped[Coordinate]
    longitude: Mapped[Coordinate]
    phone: Mapped[str | None] = mapped_column(String(30))
    opening_hours: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    closed_days: Mapped[str | None] = mapped_column(String(255))
    representative_menu: Mapped[list[Any]] = mapped_column(
        JSONB, server_default=text("'[]'::jsonb")
    )  # 대표 메뉴·가격
    payment_methods: Mapped[list[str]] = mapped_column(
        ARRAY(Text), server_default=text("'{}'")
    )  # 카드·온누리·현금
    parcel_ok: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false")
    )  # [Could] 택배 가능 FR-092
    description: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(Text)
    tags: Mapped[list[Any]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    # AI 추천 검색용 숫자 1,536개. 용량이 커서 평소 조회 때는 빼고, 실제로 쓸 때만 읽음(deferred)
    embedding: Mapped[Any | None] = mapped_column(Vector(1536), deferred=True)
    # 데이터 출처
    source_name: Mapped[str] = mapped_column(String(100))
    source_record_id: Mapped[str | None] = mapped_column(String(150))
    source_url: Mapped[str | None] = mapped_column(Text)
    data_reference_date: Mapped[date | None] = mapped_column(Date)
    fetched_at: Mapped[CreatedAt]
    verified_at: Mapped[Timestamp | None]
    status: Mapped[SourceStatus] = mapped_column(
        pg_enum(SourceStatus, "source_status"), server_default=SourceStatus.ACTIVE.value
    )

    market: Mapped["Market | None"] = relationship(back_populates="places")


class StoreDailyStatus(Base):
    """[Must] 오늘 영업 상태 (점포·하루 1행). 행이 없으면 '평소대로'"""

    __tablename__ = "store_daily_status"

    status_id: Mapped[UuidPk]
    place_id: Mapped[uuid.UUID] = fk("place.place_id", "CASCADE")
    status_date: Mapped[date] = mapped_column(Date)
    status: Mapped[DailyStatus] = mapped_column(pg_enum(DailyStatus, "daily_status"))
    close_time: Mapped[time | None] = mapped_column(Time)  # 일찍 닫음·늦게까지일 때 닫는 시간
    set_by: Mapped[StatusSetter] = mapped_column(pg_enum(StatusSetter, "status_setter"))
    updated_at: Mapped[UpdatedAt]


class ClosedReport(Base):
    """[Should] '닫혀 있어요' 확인 요청 (1인 1점포 하루 1회, FR-088)"""

    __tablename__ = "closed_report"

    report_id: Mapped[UuidPk]
    place_id: Mapped[uuid.UUID] = fk("place.place_id", "CASCADE")
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    report_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[CreatedAt]


# =====================================================================
# 3. 축제 (데이터는 Must, 축제 QR·정산은 Could)
# =====================================================================


class LocalEvent(Base):
    """[Must(데이터)·Could(축제 QR)] 축제·행사 (TourAPI)"""

    __tablename__ = "local_event"

    event_id: Mapped[UuidPk]
    name: Mapped[str] = mapped_column(String(200))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    venue: Mapped[str | None] = mapped_column(String(255))
    road_address: Mapped[str | None] = mapped_column(String(255))
    latitude: Mapped[Coordinate | None]
    longitude: Mapped[Coordinate | None]
    description: Mapped[str | None] = mapped_column(Text)
    homepage_url: Mapped[str | None] = mapped_column(Text)
    is_partner: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))  # [Could]
    booth_location: Mapped[str | None] = mapped_column(Text)  # [Could]
    source_name: Mapped[str] = mapped_column(String(100))
    source_record_id: Mapped[str | None] = mapped_column(String(150))
    fetched_at: Mapped[CreatedAt]


class EventMarket(Base):
    """[Could] 축제 쿠폰을 쓸 수 있는 근처 시장"""

    __tablename__ = "event_market"

    event_id: Mapped[uuid.UUID] = fk("local_event.event_id", "CASCADE", primary_key=True)
    market_id: Mapped[uuid.UUID] = fk("market.market_id", "CASCADE", primary_key=True)


# =====================================================================
# 4. 대화·코스
# =====================================================================


class Conversation(Base):
    """[Must] 챗봇 대화 하나"""

    __tablename__ = "conversation"

    conversation_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    title: Mapped[str | None] = mapped_column(String(100))
    created_at: Mapped[CreatedAt]
    updated_at: Mapped[UpdatedAt]

    # 대화를 열면 메시지를 오래된 순서로 가져옴
    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="conversation",
        order_by="ChatMessage.created_at",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class ChatMessage(Base):
    """[Must] 대화 메시지 + 문장에서 뽑은 여행 조건"""

    __tablename__ = "chat_message"

    message_id: Mapped[UuidPk]
    conversation_id: Mapped[uuid.UUID] = fk("conversation.conversation_id", "CASCADE")
    sender: Mapped[str] = mapped_column(String(10))  # USER / AI
    content: Mapped[str] = mapped_column(Text)
    # 날짜·시간대·도착 거점·인원. 도착 거점·동행은 같은 대화의 다음 코스에 이어 씀 (FR-021)
    extracted_slots: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    created_at: Mapped[CreatedAt]

    conversation: Mapped["Conversation"] = relationship(back_populates="messages")


class TripPlan(Base):
    """[Must] 여행 코스 (오전·오후·저녁 중 하나)"""

    __tablename__ = "trip_plan"

    plan_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID | None] = fk("app_user.user_id", "CASCADE")
    conversation_id: Mapped[uuid.UUID | None] = fk("conversation.conversation_id", "SET NULL")
    event_id: Mapped[uuid.UUID | None] = fk("local_event.event_id", "SET NULL")  # [Could] FR-089
    title: Mapped[str] = mapped_column(String(200))
    travel_date: Mapped[date] = mapped_column(Date)
    slot: Mapped[CourseSlot] = mapped_column(pg_enum(CourseSlot, "course_slot"))
    arrival_hub: Mapped[str | None] = mapped_column(String(100))  # 광주송정역·유스퀘어 등
    start_address: Mapped[str | None] = mapped_column(String(255))
    start_latitude: Mapped[Coordinate | None]
    start_longitude: Mapped[Coordinate | None]
    conditions: Mapped[dict[str, Any]] = mapped_column(JSONB)
    total_distance_m: Mapped[int | None] = mapped_column(Integer)
    total_duration_min: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[PlanStatus] = mapped_column(
        pg_enum(PlanStatus, "plan_status"), server_default=PlanStatus.DRAFT.value
    )
    recommendation_version: Mapped[str | None] = mapped_column(String(50))
    created_at: Mapped[CreatedAt]
    updated_at: Mapped[UpdatedAt]

    # 코스를 열면 방문 순서대로 가져옴
    items: Mapped[list["TripPlanItem"]] = relationship(
        back_populates="plan",
        order_by="TripPlanItem.visit_order",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class TripPlanItem(Base):
    """[Must] 코스 안 방문지 하나. 시장·점포·축제 중 정확히 하나와 연결"""

    __tablename__ = "trip_plan_item"

    item_id: Mapped[UuidPk]
    plan_id: Mapped[uuid.UUID] = fk("trip_plan.plan_id", "CASCADE")
    market_id: Mapped[uuid.UUID | None] = fk("market.market_id", "SET NULL")
    place_id: Mapped[uuid.UUID | None] = fk("place.place_id", "SET NULL")
    event_id: Mapped[uuid.UUID | None] = fk("local_event.event_id", "SET NULL")
    visit_order: Mapped[int] = mapped_column(SmallInteger)
    arrival_at: Mapped[Timestamp | None]
    stay_minutes: Mapped[int | None] = mapped_column(SmallInteger)
    distance_from_previous_m: Mapped[int | None] = mapped_column(Integer)
    duration_from_previous_min: Mapped[int | None] = mapped_column(Integer)
    recommendation_reason: Mapped[str | None] = mapped_column(Text)

    plan: Mapped["TripPlan"] = relationship(back_populates="items")
    place: Mapped["Place | None"] = relationship()


class Favorite(Base):
    """[Should] 찜하기. target_type에 따라 target_id가 시장·점포·코스를 가리킴"""

    __tablename__ = "favorite"

    favorite_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    target_type: Mapped[str] = mapped_column(String(20))  # MARKET / PLACE / PLAN
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[CreatedAt]


# =====================================================================
# 5. QR·혜택
# =====================================================================


class QrCode(Base):
    """[Must] QR (점포·시장 / 축제장은 Could)"""

    __tablename__ = "qr_code"

    qr_id: Mapped[UuidPk]
    qr_type: Mapped[QrType] = mapped_column(pg_enum(QrType, "qr_type"))
    market_id: Mapped[uuid.UUID | None] = fk("market.market_id", "CASCADE")
    place_id: Mapped[uuid.UUID | None] = fk("place.place_id", "CASCADE")
    event_id: Mapped[uuid.UUID | None] = fk("local_event.event_id", "CASCADE")
    issued_by: Mapped[str] = mapped_column(String(20), server_default="ADMIN")  # ADMIN / LOCAL_GOV
    token_hash: Mapped[str] = mapped_column(String(255), unique=True)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    issued_at: Mapped[CreatedAt]


class Visit(Base):
    """[Must] 방문 인증 기록 (같은 점포는 하루 1번)"""

    __tablename__ = "visit"

    visit_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    qr_id: Mapped[uuid.UUID | None] = fk("qr_code.qr_id", "SET NULL")
    market_id: Mapped[uuid.UUID | None] = fk("market.market_id", "SET NULL")
    place_id: Mapped[uuid.UUID | None] = fk("place.place_id", "SET NULL")
    visit_date: Mapped[date] = mapped_column(
        Date, server_default=text("((now() AT TIME ZONE 'Asia/Seoul')::date)")
    )  # 한국 날짜
    verification_method: Mapped[VerificationMethod] = mapped_column(
        pg_enum(VerificationMethod, "verification_method"),
        server_default=VerificationMethod.QR.value,
    )
    visited_at: Mapped[CreatedAt]


class MarketStamp(Base):
    """[Must] 시장 스탬프 (한 시장에서 하루 점포 3곳 인증)"""

    __tablename__ = "market_stamp"

    stamp_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    market_id: Mapped[uuid.UUID] = fk("market.market_id", "CASCADE")
    stamp_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[CreatedAt]


class UserBadge(Base):
    """[Should] 4개 시장 완주 배지 (FR-093)"""

    __tablename__ = "user_badge"

    badge_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    badge_code: Mapped[str] = mapped_column(String(50))  # 예: PILOT_4_MARKETS
    earned_at: Mapped[CreatedAt]


# =====================================================================
# 6. 쿠폰·정산
# =====================================================================


class Coupon(Base):
    """[Must] 쿠폰 종류 (상인이 등록하는 쿠폰 원본)"""

    __tablename__ = "coupon"

    coupon_id: Mapped[UuidPk]
    kind: Mapped[CouponKind] = mapped_column(pg_enum(CouponKind, "coupon_kind"))
    funded_by: Mapped[CouponFunder] = mapped_column(pg_enum(CouponFunder, "coupon_funder"))
    place_id: Mapped[uuid.UUID | None] = fk("place.place_id", "CASCADE")
    event_id: Mapped[uuid.UUID | None] = fk("local_event.event_id", "CASCADE")  # [Could]
    title: Mapped[str] = mapped_column(String(100))
    coin_price: Mapped[int | None] = mapped_column(Integer)  # 코인 교환 가격
    face_value_won: Mapped[int | None] = mapped_column(Integer)  # [Could] 정산 금액
    daily_limit: Mapped[int | None] = mapped_column(Integer)  # 하루 수량
    valid_from: Mapped[date | None] = mapped_column(Date)
    valid_until: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[CreatedAt]


class UserCoupon(Base):
    """[Must] 여행자가 받은 쿠폰과 사용 처리"""

    __tablename__ = "user_coupon"

    user_coupon_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    coupon_id: Mapped[uuid.UUID] = fk("coupon.coupon_id", "CASCADE")
    issue_reason: Mapped[IssueReason] = mapped_column(pg_enum(IssueReason, "issue_reason"))
    source_visit_id: Mapped[uuid.UUID | None] = fk("visit.visit_id", "SET NULL")
    event_id: Mapped[uuid.UUID | None] = fk("local_event.event_id", "SET NULL")
    use_code: Mapped[str] = mapped_column(CHAR(6))  # 상인에게 보여 주는 숫자 6자리
    issued_at: Mapped[CreatedAt]
    expires_at: Mapped[Timestamp | None]
    redeemed_at: Mapped[Timestamp | None]
    redeemed_place_id: Mapped[uuid.UUID | None] = fk("place.place_id", "SET NULL")

    coupon: Mapped["Coupon"] = relationship()


class CoinLedger(Base):
    """[Must] 코인 입출금 내역. 잔액은 CoinBalance 뷰에서 읽음"""

    __tablename__ = "coin_ledger"

    ledger_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    delta: Mapped[int] = mapped_column(Integer)  # + 적립, - 사용
    reason: Mapped[CoinReason] = mapped_column(pg_enum(CoinReason, "coin_reason"))
    visit_id: Mapped[uuid.UUID | None] = fk("visit.visit_id", "SET NULL")
    stamp_id: Mapped[uuid.UUID | None] = fk("market_stamp.stamp_id", "SET NULL")
    user_coupon_id: Mapped[uuid.UUID | None] = fk("user_coupon.user_coupon_id", "SET NULL")
    created_at: Mapped[CreatedAt]


class Settlement(Base):
    """[Could] 지자체 부담 쿠폰 정산 (쿠폰 1장 = 정산 1건, FR-090)"""

    __tablename__ = "settlement"

    settlement_id: Mapped[UuidPk]
    user_coupon_id: Mapped[uuid.UUID] = fk("user_coupon.user_coupon_id", "RESTRICT", unique=True)
    place_id: Mapped[uuid.UUID] = fk("place.place_id", "RESTRICT")
    event_id: Mapped[uuid.UUID] = fk("local_event.event_id", "RESTRICT")
    amount_won: Mapped[int] = mapped_column(Integer)
    settle_month: Mapped[date] = mapped_column(Date)  # 정산 월의 1일
    status: Mapped[SettleStatus] = mapped_column(
        pg_enum(SettleStatus, "settle_status"), server_default=SettleStatus.PENDING.value
    )
    created_at: Mapped[CreatedAt]


# =====================================================================
# 7. 리뷰·운영
# =====================================================================


class Review(Base):
    """[Must] 인증 리뷰"""

    __tablename__ = "review"

    review_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    visit_id: Mapped[uuid.UUID | None] = fk("visit.visit_id", "SET NULL")
    market_id: Mapped[uuid.UUID | None] = fk("market.market_id", "SET NULL")
    place_id: Mapped[uuid.UUID | None] = fk("place.place_id", "SET NULL")
    rating: Mapped[int] = mapped_column(SmallInteger)  # 1~5
    content: Mapped[str | None] = mapped_column(String(1000))
    photo_urls: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    qr_verified: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    is_reported: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    created_at: Mapped[CreatedAt]
    updated_at: Mapped[UpdatedAt]


class ImprovementRequest(Base):
    """[Must] 개선 요청 (상인에게만 보임)"""

    __tablename__ = "improvement_request"

    request_id: Mapped[UuidPk]
    review_id: Mapped[uuid.UUID] = fk("review.review_id", "CASCADE")
    place_id: Mapped[uuid.UUID] = fk("place.place_id", "CASCADE")
    content: Mapped[str] = mapped_column(String(500))
    status: Mapped[ImproveStatus] = mapped_column(
        pg_enum(ImproveStatus, "improve_status"), server_default=ImproveStatus.RECEIVED.value
    )
    merchant_comment: Mapped[str | None] = mapped_column(String(500))
    handled_at: Mapped[Timestamp | None]
    created_at: Mapped[CreatedAt]


class Notice(Base):
    """[Should] 관리자·상인회 → 상인 공지 (FR-061)"""

    __tablename__ = "notice"

    notice_id: Mapped[UuidPk]
    market_id: Mapped[uuid.UUID] = fk("market.market_id", "CASCADE")
    author_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    title: Mapped[str] = mapped_column(String(100))
    content: Mapped[str] = mapped_column(Text)
    is_pinned: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    created_at: Mapped[CreatedAt]


class StoreNotice(Base):
    """[Must] 상인 → 여행자 가게 소식 한 줄 (100자, FR-049)"""

    __tablename__ = "store_notice"

    store_notice_id: Mapped[UuidPk]
    place_id: Mapped[uuid.UUID] = fk("place.place_id", "CASCADE")
    author_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")
    content: Mapped[str] = mapped_column(String(100))
    starts_at: Mapped[CreatedAt]
    ends_at: Mapped[Timestamp]  # 오늘만·3일·7일
    created_at: Mapped[CreatedAt]


# =====================================================================
# 8. 빈손 투어 (Could)
# =====================================================================


class StoragePoint(Base):
    """[Could] 짐 보관함·보관소·택배 접수처 (FR-091)"""

    __tablename__ = "storage_point"

    storage_id: Mapped[UuidPk]
    storage_type: Mapped[StorageType] = mapped_column(pg_enum(StorageType, "storage_type"))
    market_id: Mapped[uuid.UUID | None] = fk("market.market_id", "SET NULL")
    name: Mapped[str] = mapped_column(String(200))
    road_address: Mapped[str | None] = mapped_column(String(255))
    latitude: Mapped[Coordinate | None]
    longitude: Mapped[Coordinate | None]
    opening_hours: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    fee_info: Mapped[str | None] = mapped_column(String(255))
    verified_at: Mapped[date | None] = mapped_column(Date)  # 확인일


# =====================================================================
# 9. 권한 관리 (Should — FR-011·FR-050, SC-31)
# =====================================================================


class AccessGrant(Base):
    """[Should] 권한 (사람 1명 × 시장 1곳 = 1행). 회수해도 행은 남김"""

    __tablename__ = "access_grant"

    grant_id: Mapped[UuidPk]
    user_id: Mapped[uuid.UUID] = fk("app_user.user_id", "CASCADE")  # 받는 사람 (GOV·MANAGER)
    market_id: Mapped[uuid.UUID] = fk("market.market_id", "CASCADE")
    menus: Mapped[list[GrantMenu]] = mapped_column(ARRAY(pg_enum(GrantMenu, "grant_menu")))
    granted_by: Mapped[uuid.UUID] = fk("app_user.user_id", "RESTRICT")  # 주는 사람 (관리자)
    granted_at: Mapped[CreatedAt]
    expires_at: Mapped[Timestamp | None]  # 비어 있으면 무기한
    revoked_at: Mapped[Timestamp | None]
    revoked_by: Mapped[uuid.UUID | None] = fk("app_user.user_id", "SET NULL")


class AccessAuditLog(Base):
    """[Should] 권한 변경 기록. 추가만 가능 (DB가 수정·삭제를 막음)"""

    __tablename__ = "access_audit_log"

    log_id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    actor_id: Mapped[uuid.UUID] = fk("app_user.user_id", "RESTRICT")  # 누가
    action: Mapped[AuditAction] = mapped_column(pg_enum(AuditAction, "audit_action"))  # 무엇을
    target_user_id: Mapped[uuid.UUID | None] = fk("app_user.user_id", "RESTRICT")  # 누구에게
    grant_id: Mapped[uuid.UUID | None] = fk("access_grant.grant_id", "RESTRICT")
    detail: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[CreatedAt]


# =====================================================================
# 뷰 (읽기 전용) — DB가 계산해 주는 표. 여기에 추가·수정하지 않음
# =====================================================================


class UserScope(Base):
    """누가 어느 시장의 어떤 메뉴를 볼 수 있는지. 관리자 화면·API는 이 표만 보고 거름"""

    __tablename__ = "v_user_scope"
    __table_args__ = {"info": {"is_view": True}}

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    market_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    role: Mapped[UserRole] = mapped_column(pg_enum(UserRole, "user_role"))
    menus: Mapped[list[GrantMenu]] = mapped_column(ARRAY(pg_enum(GrantMenu, "grant_menu")))


class CoinBalance(Base):
    """코인 잔액 (coin_ledger 합계)"""

    __tablename__ = "v_coin_balance"
    __table_args__ = {"info": {"is_view": True}}

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    balance: Mapped[int] = mapped_column(Integer)
