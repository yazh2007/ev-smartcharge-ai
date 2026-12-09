import smtplib
from datetime import datetime, timezone
from email.mime.text import MIMEText
from typing import Any, Dict, List

import httpx
from sqlalchemy.orm import Session

from ..config import (
    SMTP_FROM,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_USER,
    TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN,
    TWILIO_FROM_NUMBER,
    is_email_configured,
    is_sms_configured,
)
from ..models import ChargingStation, Notification, User, WaitingList


def _try_send_email(to_email: str, subject: str, body: str) -> str:
    if not is_email_configured():
        return "simulated_demo"
    try:
        msg = MIMEText(body)
        msg["Subject"] = subject
        msg["From"] = SMTP_FROM
        msg["To"] = to_email
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=8) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_FROM, [to_email], msg.as_string())
        return "sent"
    except Exception:
        return "failed_fallback_logged"


def _try_send_sms(to_mobile: str, body: str) -> str:
    if not is_sms_configured():
        return "simulated_demo"
    try:
        url = f"https://api.twilio.com/2010-04-01/Accounts/{TWILIO_ACCOUNT_SID}/Messages.json"
        resp = httpx.post(
            url,
            auth=(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN),
            data={"From": TWILIO_FROM_NUMBER, "To": to_mobile, "Body": body},
            timeout=8.0,
        )
        return "sent" if resp.status_code in (200, 201) else "failed_fallback_logged"
    except Exception:
        return "failed_fallback_logged"


def create_user_notification(
    db: Session,
    user_id: int,
    notif_type: str,
    title: str,
    message: str,
    station_id: int | None = None,
    channel: str = "in_app",
    delivery_status: str = "sent",
) -> Notification:
    notif = Notification(
        user_id=user_id,
        station_id=station_id,
        type=notif_type,
        title=title,
        message=message,
        channel=channel,
        delivery_status=delivery_status,
        is_read=False,
    )
    db.add(notif)
    return notif


def dispatch_availability_notifications(db: Session, station: ChargingStation) -> List[Dict[str, Any]]:
    """
    Identify all users waiting for a slot at `station` and automatically send
    availability alerts via requested channels (in-app, email, SMS).
    """
    if station.operating_status != "Operational":
        return []

    available_count = sum(1 for s in station.slots if s.status == "available")
    if available_count <= 0:
        return []

    waiting_entries = (
        db.query(WaitingList)
        .filter(WaitingList.station_id == station.id, WaitingList.status == "waiting")
        .all()
    )
    if not waiting_entries:
        return []

    notified_summary: List[Dict[str, Any]] = []
    now = datetime.now(timezone.utc)

    alert_message = (
        "EV SmartCharge AI Alert!\n\n"
        f"A charging slot is now available at {station.name}.\n\n"
        f"Location: {station.location}\n\n"
        "You can now visit the station to charge your EV."
    )
    title = f"Slot Available at {station.name}"

    for entry in waiting_entries:
        user: User = entry.user
        channels: List[str] = []
        statuses: List[str] = []

        if entry.notify_in_app:
            channels.append("in_app")
            statuses.append("in_app:sent")

        if entry.notify_email:
            email_status = _try_send_email(user.email, title, alert_message)
            channels.append("email")
            statuses.append(f"email:{email_status}")

        if entry.notify_sms:
            sms_status = _try_send_sms(user.mobile_number, alert_message)
            channels.append("sms")
            statuses.append(f"sms:{sms_status}")

        if not channels:
            channels = ["in_app"]
            statuses = ["in_app:sent"]

        create_user_notification(
            db=db,
            user_id=user.id,
            station_id=station.id,
            notif_type="availability_alert",
            title=title,
            message=alert_message,
            channel=", ".join(channels),
            delivery_status=" | ".join(statuses),
        )
        entry.status = "notified"
        entry.notified_at = now
        notified_summary.append(
            {
                "user_id": user.id,
                "user_name": user.full_name,
                "email": user.email,
                "channels": channels,
                "delivery_status": " | ".join(statuses),
            }
        )

    db.flush()
    return notified_summary
