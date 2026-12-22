"""점포 QR을 만들어 인쇄용 파일로 저장합니다 (FR-041)

사용법
    docker compose exec api python -m app.tools.make_qr          영업시간이 있는 대표 시장 점포
    docker compose exec api python -m app.tools.make_qr --all    대표 시장의 모든 점포

결과: apps/api/out/점포QR.html (브라우저로 열어 인쇄하거나, 화면에 띄워 놓고 찍어 보기)
여러 번 실행해도 점포마다 같은 QR이 나옵니다.
"""

import argparse
import sys
from html import escape
from pathlib import Path

import qrcode
from qrcode.image.svg import SvgPathImage
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.config import DEV_QR_SECRET, get_settings
from app.database import SessionLocal
from app.models import Market, Place, PlaceType, SourceStatus
from app.services.qr import issue_store_qr, store_url

OUT_FILE = Path(__file__).resolve().parents[2] / "out" / "점포QR.html"

STYLE = """
body { font-family: "Noto Sans KR", "Malgun Gothic", sans-serif; margin: 24px; color: #1f1d1a; }
h2 { margin: 32px 0 12px; }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.card { border: 1px dashed #b9b2a3; border-radius: 12px; padding: 16px; text-align: center;
        break-inside: avoid; }
.card svg { width: 160px; height: 160px; }
.name { font-size: 18px; font-weight: 700; }
.url { font-size: 12px; color: #6e685f; }
"""


def pick_places(db: Session, everything: bool) -> list[tuple[Place, Market]]:
    query = (
        select(Place, Market)
        .join(Market, Market.market_id == Place.market_id)
        .where(
            Market.is_pilot,
            Place.place_type == PlaceType.MARKET_STALL,
            Place.status == SourceStatus.ACTIVE,
        )
        .order_by(Market.name, Place.name)
    )
    rows = [(p, m) for p, m in db.execute(query)]
    return rows if everything else [(p, m) for p, m in rows if p.opening_hours.get("open")]


def make_html(rows: list[tuple[Place, Market]]) -> str:
    parts, market_name = [], None
    for place, market in rows:
        if market.name != market_name:
            if market_name:
                parts.append("</div>")
            market_name = market.name
            parts.append(f'<h2>{escape(market.name)}</h2><div class="grid">')
        url = store_url(place.place_id)
        svg = qrcode.make(url, image_factory=SvgPathImage, border=2).to_string(encoding="unicode")
        parts.append(
            f'<div class="card">{svg}<div class="name">{escape(place.name)}</div>'
            f"<div>장따라에서 찍으면 100코인</div>"
            f'<div class="url">{escape(url.split("://")[-1])}</div></div>'
        )
    parts.append("</div>")
    return (
        '<!doctype html><html lang="ko"><meta charset="utf-8"><title>장따라 점포 QR</title>'
        f"<style>{STYLE}</style><h1>장따라 점포 QR</h1>{''.join(parts)}</html>"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="점포 QR을 만듭니다")
    parser.add_argument("--all", action="store_true", help="대표 시장의 모든 점포")
    args = parser.parse_args()
    try:
        with SessionLocal() as db:
            rows = pick_places(db, args.all)
            if not rows:
                print("점포가 없습니다. 먼저 load_data를 실행하세요.", file=sys.stderr)
                return 1
            issue_store_qr(db, [p.place_id for p, _ in rows])
            html = make_html(rows)
            db.commit()
    except OperationalError:
        print("DB에 연결하지 못했습니다. `docker compose up -d`를 확인하세요.", file=sys.stderr)
        return 1
    OUT_FILE.parent.mkdir(exist_ok=True)
    OUT_FILE.write_text(html, encoding="utf-8")
    print(f"점포 {len(rows)}곳의 QR을 만들었습니다: apps/api/out/{OUT_FILE.name}")
    if get_settings().qr_secret == DEV_QR_SECRET:
        print("※ 연습용 QR입니다. 실제 가게에 붙이기 전에 .env의 QR_SECRET을 바꾸고 다시 만드세요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
