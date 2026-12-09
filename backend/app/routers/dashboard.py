from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..config import DEMO_MODE
from ..database import get_db
from ..models import ChargingSession, ChargingStation, Notification, Reservation, User, WaitingList
from ..schemas import NotificationOut

router = APIRouter(prefix="/api/dashboard", tags=["User Dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stations = db.query(ChargingStation).options(joinedload(ChargingStation.slots)).all()

    total_stations = len(stations)
    available_chargers = 0
    occupied_chargers = 0
    reserved_chargers = 0
    offline_chargers = 0
    active_load_kw = 0

    for st in stations:
        if st.operating_status == "Offline":
            offline_chargers += len(st.slots)
            continue
        for slot in st.slots:
            if slot.status == "available":
                available_chargers += 1
            elif slot.status == "occupied":
                occupied_chargers += 1
                active_load_kw += int(slot.power_kw * 0.72)
            elif slot.status == "reserved":
                reserved_chargers += 1
            else:
                offline_chargers += 1

    total_operational_slots = available_chargers + occupied_chargers + reserved_chargers
    utilization_pct = (
        round((occupied_chargers + reserved_chargers) / total_operational_slots * 100, 1)
        if total_operational_slots > 0
        else 0.0
    )
    if utilization_pct >= 70:
        demand_level = "High"
    elif utilization_pct >= 40:
        demand_level = "Moderate"
    else:
        demand_level = "Low"

    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    recent_notifs = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(5)
        .all()
    )

    upcoming_res = (
        db.query(Reservation)
        .options(joinedload(Reservation.station), joinedload(Reservation.slot))
        .filter(
            Reservation.user_id == current_user.id,
            Reservation.status.in_(["confirmed", "active"]),
        )
        .order_by(Reservation.reservation_date.asc(), Reservation.time_slot.asc())
        .limit(5)
        .all()
    )

    user_sessions = (
        db.query(ChargingSession)
        .filter(ChargingSession.user_id == current_user.id)
        .all()
    )
    total_energy = round(sum(float(s.energy_kwh) for s in user_sessions), 2)

    active_waitlist = (
        db.query(WaitingList)
        .filter(WaitingList.user_id == current_user.id, WaitingList.status == "waiting")
        .count()
    )

    return {
        "user": {
            "id": current_user.id,
            "full_name": current_user.full_name,
            "city": current_user.city,
            "ev_model": current_user.ev_model,
            "role": current_user.role,
        },
        "metrics": {
            "total_stations": total_stations,
            "available_chargers": available_chargers,
            "occupied_chargers": occupied_chargers,
            "reserved_chargers": reserved_chargers,
            "offline_chargers": offline_chargers,
            "current_demand_kw": active_load_kw,
            "current_demand_level": demand_level,
            "utilization_pct": utilization_pct,
            "unread_notifications": unread_count,
            "active_waitlist_count": active_waitlist,
            "user_sessions_count": len(user_sessions),
            "user_total_energy_kwh": total_energy,
        },
        "upcoming_reservations": [
            {
                "id": r.id,
                "station_id": r.station_id,
                "station_name": r.station.name if r.station else "",
                "station_location": r.station.location if r.station else "",
                "slot_code": r.slot.slot_code if r.slot else "",
                "connector_type": r.slot.connector_type if r.slot else "",
                "reservation_date": r.reservation_date,
                "time_slot": r.time_slot,
                "status": r.status,
            }
            for r in upcoming_res
        ],
        "recent_notifications": [NotificationOut.model_validate(n) for n in recent_notifs],
        "demo_mode": DEMO_MODE,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
