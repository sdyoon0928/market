"""QR 방문 인증 → 코인 → 시장 스탬프 → 완주 배지 (프로세스 플로우 P3, FR-042·070·093)

규칙
    같은 점포는 하루 1번 +100코인 (DB의 uq_visit_once_a_day가 막아 줌)
    한 시장에서 하루에 점포 3곳을 인증하면 시장 스탬프 +200코인
    대표 시장 4곳의 스탬프를 모두 모으면 완주 배지 (보상 없음)
"""

from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import (
    AppUser,
    CoinLedger,
    CoinReason,
    Market,
    MarketStamp,
    Place,
    QrCode,
    UserBadge,
    VerificationMethod,
    Visit,
)
from app.schemas import StampProgress, VisitResult

VISIT_COINS = 100
STAMP_COINS = 200
STAMP_NEED = 3
BADGE_CODE = "PILOT_4_MARKETS"


def balance_of(db: Session, user: AppUser) -> int:
    total = select(func.coalesce(func.sum(CoinLedger.delta), 0))
    return db.scalar(total.where(CoinLedger.user_id == user.user_id)) or 0


def verify(
    db: Session, user: AppUser, qr: QrCode, place: Place, method: VerificationMethod
) -> VisitResult:
    """방문을 인증하고 받은 것을 돌려줌"""
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()

    def answer(result: str, **extra) -> VisitResult:
        got = {"visit_coins": 0, "stamp_coins": 0, "stamp": None, "badge_earned": False} | extra
        return VisitResult(
            result=result,
            place_id=place.place_id,
            place_name=place.name,
            coins=got["visit_coins"] + got["stamp_coins"],
            balance=balance_of(db, user),
            **got,
        )

    # 상인이 자기 가게 QR을 찍은 경우는 방문으로 세지 않음
    if place.owner_user_id == user.user_id:
        return answer("OWN_STORE")

    # 같은 사람이 거의 동시에 두 번 찍어도 차례대로 처리 (스탬프가 빠지거나 두 번 들어가지 않게)
    db.execute(select(AppUser.user_id).where(AppUser.user_id == user.user_id).with_for_update())

    visit_id = db.scalar(
        insert(Visit)
        .values(
            user_id=user.user_id,
            qr_id=qr.qr_id,
            market_id=place.market_id,
            place_id=place.place_id,
            visit_date=today,
            verification_method=method,
        )
        .on_conflict_do_nothing()
        .returning(Visit.visit_id)
    )
    if visit_id:
        db.add(
            CoinLedger(
                user_id=user.user_id, delta=VISIT_COINS, reason=CoinReason.VISIT, visit_id=visit_id
            )
        )
        db.flush()

    stamp, stamp_coins, badge = None, 0, False
    if place.market:
        visited = db.scalar(
            select(func.count(Visit.place_id.distinct())).where(
                Visit.user_id == user.user_id,
                Visit.market_id == place.market_id,
                Visit.visit_date == today,
            )
        )
        earned = False
        if visit_id and visited >= STAMP_NEED:
            stamp_id = db.scalar(
                insert(MarketStamp)
                .values(user_id=user.user_id, market_id=place.market_id, stamp_date=today)
                .on_conflict_do_nothing()
                .returning(MarketStamp.stamp_id)
            )
            if stamp_id:
                earned, stamp_coins = True, STAMP_COINS
                db.add(
                    CoinLedger(
                        user_id=user.user_id,
                        delta=STAMP_COINS,
                        reason=CoinReason.MARKET_STAMP,
                        stamp_id=stamp_id,
                    )
                )
                db.flush()
                badge = give_badge(db, user)
        stamp = StampProgress(
            market_name=place.market.name,
            visited=min(visited, STAMP_NEED),
            need=STAMP_NEED,
            earned_now=earned,
        )

    return answer(
        "VERIFIED" if visit_id else "ALREADY",
        visit_coins=VISIT_COINS if visit_id else 0,
        stamp_coins=stamp_coins,
        stamp=stamp,
        badge_earned=badge,
    )


def give_badge(db: Session, user: AppUser) -> bool:
    """대표 시장 스탬프를 모두 모았으면 완주 배지를 줌 (1인 1번). 이번에 받았으면 True"""
    pilots = select(Market.market_id).where(Market.is_pilot)
    total = db.scalar(select(func.count()).select_from(pilots.subquery()))
    got = db.scalar(
        select(func.count(MarketStamp.market_id.distinct())).where(
            MarketStamp.user_id == user.user_id, MarketStamp.market_id.in_(pilots)
        )
    )
    if not total or got < total:
        return False
    return (
        db.scalar(
            insert(UserBadge)
            .values(user_id=user.user_id, badge_code=BADGE_CODE)
            .on_conflict_do_nothing()
            .returning(UserBadge.badge_id)
        )
        is not None
    )
