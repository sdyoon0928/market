"""QR 방문 인증 API — QR 인증 화면(SC-08)이 부름"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AppUser, Place, QrType, SourceStatus
from app.schemas import VisitRequest, VisitResult
from app.services import qr as qr_svc
from app.services import visit as visit_svc
from app.services.auth import current_user

router = APIRouter(prefix="/visits", tags=["visits"])


@router.post("", response_model=VisitResult)
def verify_visit(
    req: VisitRequest,
    user: AppUser = Depends(current_user),
    db: Session = Depends(get_db),
) -> VisitResult:
    code = qr_svc.read_code(req.code)
    qr = qr_svc.find_qr(db, code) if code else None
    # 축제 QR(Could)·시장 QR은 아직 쓰지 않음
    place = db.get(Place, qr.place_id) if qr and qr.qr_type is QrType.STORE else None
    if qr is None or place is None or place.status is not SourceStatus.ACTIVE:
        raise HTTPException(status_code=404, detail="유효하지 않은 QR이에요.")
    result = visit_svc.verify(db, user, qr, place, req.method)
    db.commit()
    return result
