from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..config import DEMO_MODE, is_email_configured, is_sms_configured
from ..database import get_db
from ..models import ChargingStation, Notification, User, WaitingList
from ..schemas import NotificationOut, NotificationRequestCreate, WaitingListOut

router = APIRouter(prefix="/api/notifications", tags=["Notifications & Waiting List"])


@router.get("/integration-status")
def get_integration_status():
    return {
        "demo_mode": DEMO_MODE,
        "in_app": {"enabled": True, "mode": "live"},
        "email": {
            "enabled": is_email_configured(),
            "mode": "live_smtp" if is_email_configured() else "simulated_demo",
            "note": "Configured via SMTP" if is_email_configured() else "SMTP credentials not configured; email dispatches are logged in demo mode.",
        },
        "sms": {
            "enabled": is_sms_configured(),
            "mode": "live_twilio" if is_sms_configured() else "simulated_demo",
            "note": "Configured via Twilio" if is_sms_configured() else "Twilio credentials not configured; SMS dispatches are logged in demo mode.",
        },
    }


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .all()
    )
    return [NotificationOut.model_validate(r) for r in rows]


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


@router.post("/mark-all-read")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .update({"is_read": True})
    )
    db.commit()
    return {"marked_read": updated}


@router.post("/request", response_model=WaitingListOut, status_code=status.HTTP_201_CREATED)
def request_availability_notification(
    payload: NotificationRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    station = (
        db.query(ChargingStation)
        .options(joinedload(ChargingStation.slots))
        .filter(ChargingStation.id == payload.station_id)
        .first()
    )
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")

    existing = (
        db.query(WaitingList)
        .filter(
            WaitingList.user_id == current_user.id,
            WaitingList.station_id == payload.station_id,
            WaitingList.status == "waiting",
        )
        .first()
    )
    if existing:
        existing.notify_in_app = payload.notify_in_app
        existing.notify_email = payload.notify_email
        existing.notify_sms = payload.notify_sms
        existing.request_type = payload.request_type
        existing.preferred_date = payload.preferred_date
        existing.preferred_time = payload.preferred_time
        db.commit()
        db.refresh(existing)
        return WaitingListOut(
            id=existing.id,
            user_id=existing.user_id,
            user_name=current_user.full_name,
            user_email=current_user.email,
            station_id=existing.station_id,
            station_name=station.name,
            request_type=existing.request_type,
            preferred_date=existing.preferred_date,
            preferred_time=existing.preferred_time,
            notify_in_app=existing.notify_in_app,
            notify_email=existing.notify_email,
            notify_sms=existing.notify_sms,
            status=existing.status,
            created_at=existing.created_at,
            notified_at=existing.notified_at,
        )

    entry = WaitingList(
        user_id=current_user.id,
        station_id=payload.station_id,
        request_type=payload.request_type,
        preferred_date=payload.preferred_date,
        preferred_time=payload.preferred_time,
        notify_in_app=payload.notify_in_app,
        notify_email=payload.notify_email,
        notify_sms=payload.notify_sms,
        status="waiting",
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return WaitingListOut(
        id=entry.id,
        user_id=entry.user_id,
        user_name=current_user.full_name,
        user_email=current_user.email,
        station_id=entry.station_id,
        station_name=station.name,
        request_type=entry.request_type,
        preferred_date=entry.preferred_date,
        preferred_time=entry.preferred_time,
        notify_in_app=entry.notify_in_app,
        notify_email=entry.notify_email,
        notify_sms=entry.notify_sms,
        status=entry.status,
        created_at=entry.created_at,
        notified_at=entry.notified_at,
    )


@router.get("/waiting-list", response_model=List[WaitingListOut])
def get_user_waiting_list(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(WaitingList)
        .options(joinedload(WaitingList.station))
        .filter(WaitingList.user_id == current_user.id)
        .order_by(WaitingList.created_at.desc())
        .all()
    )
    return [
        WaitingListOut(
            id=r.id,
            user_id=r.user_id,
            user_name=current_user.full_name,
            user_email=current_user.email,
            station_id=r.station_id,
            station_name=r.station.name if r.station else f"Station #{r.station_id}",
            request_type=r.request_type,
            preferred_date=r.preferred_date,
            preferred_time=r.preferred_time,
            notify_in_app=r.notify_in_app,
            notify_email=r.notify_email,
            notify_sms=r.notify_sms,
            status=r.status,
            created_at=r.created_at,
            notified_at=r.notified_at,
        )
        for r in rows
    ]


@router.delete("/waiting-list/{entry_id}")
def cancel_waiting_list_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = (
        db.query(WaitingList)
        .filter(WaitingList.id == entry_id, WaitingList.user_id == current_user.id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Waiting list entry not found.")
    entry.status = "cancelled"
    db.commit()
    return {"message": "Notification request cancelled."}
