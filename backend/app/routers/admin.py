from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from ..auth import require_admin
from ..database import get_db
from ..models import (
    ChargingSession,
    ChargingSlot,
    ChargingStation,
    Reservation,
    User,
    WaitingList,
)
from ..schemas import (
    AnnouncementCreate,
    ChargingSessionOut,
    ReservationOut,
    SlotStatusUpdate,
    StationBulkAvailabilityUpdate,
    StationCreate,
    StationOut,
    StationUpdate,
    UserOut,
    WaitingListOut,
)
from ..services.notifications import (
    create_user_notification,
    dispatch_availability_notifications,
)
from .stations import serialize_station

router = APIRouter(prefix="/api/admin", tags=["Admin Dashboard & Simulator"])


@router.get("/overview")
def admin_overview(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    stations = db.query(ChargingStation).options(joinedload(ChargingStation.slots)).all()
    total_slots = sum(len(s.slots) for s in stations)
    available_slots = sum(
        1 for st in stations if st.operating_status != "Offline" for s in st.slots if s.status == "available"
    )
    occupied_slots = sum(
        1 for st in stations if st.operating_status != "Offline" for s in st.slots if s.status == "occupied"
    )
    offline_slots = sum(
        len(st.slots) if st.operating_status == "Offline" else sum(1 for s in st.slots if s.status == "offline")
        for st in stations
    )

    return {
        "total_users": db.query(User).count(),
        "total_stations": len(stations),
        "total_slots": total_slots,
        "available_slots": available_slots,
        "occupied_slots": occupied_slots,
        "offline_slots": offline_slots,
        "active_reservations": db.query(Reservation).filter(Reservation.status.in_(["confirmed", "active"])).count(),
        "active_sessions": db.query(ChargingSession).filter(ChargingSession.status == "active").count(),
        "waiting_list_pending": db.query(WaitingList).filter(WaitingList.status == "waiting").count(),
        "admin_email": admin.email,
    }


@router.get("/users", response_model=List[UserOut])
def list_all_users(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [UserOut.model_validate(u) for u in users]


@router.post("/stations", response_model=StationOut, status_code=status.HTTP_201_CREATED)
def add_station(
    payload: StationCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    station = ChargingStation(
        name=payload.name.strip(),
        location=payload.location.strip(),
        city=payload.city.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        total_slots=payload.total_slots,
        charging_speed_kw=payload.charging_speed_kw,
        charging_speed_tier=payload.charging_speed_tier,
        connector_types=payload.connector_types,
        cost_per_kwh=payload.cost_per_kwh,
        operating_status=payload.operating_status,
        is_simulated=True,
    )
    db.add(station)
    db.flush()

    connectors = [c.strip() for c in payload.connector_types.split(",") if c.strip()] or ["CCS2"]
    prefix = "".join(ch for ch in payload.name.upper() if ch.isalnum())[:3] or "STN"
    default_slot_status = "offline" if payload.operating_status == "Offline" else "available"
    for idx in range(1, payload.total_slots + 1):
        db.add(
            ChargingSlot(
                station_id=station.id,
                slot_code=f"{prefix}-{idx:02d}",
                connector_type=connectors[(idx - 1) % len(connectors)],
                power_kw=payload.charging_speed_kw,
                status=default_slot_status,
            )
        )
    db.commit()
    station = (
        db.query(ChargingStation)
        .options(joinedload(ChargingStation.slots))
        .filter(ChargingStation.id == station.id)
        .first()
    )
    return serialize_station(station)


@router.put("/stations/{station_id}", response_model=StationOut)
def update_station(
    station_id: int,
    payload: StationUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    station = (
        db.query(ChargingStation)
        .options(joinedload(ChargingStation.slots))
        .filter(ChargingStation.id == station_id)
        .first()
    )
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")

    prev_status = station.operating_status
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(station, field, value)

    if station.operating_status == "Offline":
        for slot in station.slots:
            slot.status = "offline"
    elif prev_status == "Offline" and station.operating_status == "Operational":
        for slot in station.slots:
            if slot.status == "offline":
                slot.status = "available"
        db.flush()
        dispatch_availability_notifications(db, station)

    db.commit()
    db.refresh(station)
    return serialize_station(station)


@router.delete("/stations/{station_id}")
def delete_station(
    station_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    station = db.query(ChargingStation).filter(ChargingStation.id == station_id).first()
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")
    name = station.name
    db.delete(station)
    db.commit()
    return {"message": f"Station '{name}' deleted successfully."}


@router.patch("/slots/{slot_id}/status")
def update_slot_status(
    slot_id: int,
    payload: SlotStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    slot = (
        db.query(ChargingSlot)
        .options(joinedload(ChargingSlot.station).joinedload(ChargingStation.slots))
        .filter(ChargingSlot.id == slot_id)
        .first()
    )
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging slot not found.")

    previous_status = slot.status
    slot.status = payload.status
    station = slot.station

    if payload.status != "offline" and station.operating_status == "Offline":
        station.operating_status = "Operational"

    # Complete any active simulated session if slot becomes available
    if payload.status == "available":
        active_sessions = (
            db.query(ChargingSession)
            .filter(ChargingSession.slot_id == slot.id, ChargingSession.status == "active")
            .all()
        )
        now = datetime.now(timezone.utc)
        for sess in active_sessions:
            sess.status = "completed"
            sess.end_time = now
            if sess.energy_kwh == 0:
                sess.energy_kwh = round(max(12.5, slot.power_kw * 0.35), 2)
                sess.cost_total = round(sess.energy_kwh * station.cost_per_kwh, 2)

    db.flush()
    notified = []
    if payload.status == "available" and previous_status != "available":
        notified = dispatch_availability_notifications(db, station)

    db.commit()
    db.refresh(station)
    return {
        "message": f"Slot {slot.slot_code} updated from '{previous_status}' to '{payload.status}'.",
        "notified_users_count": len(notified),
        "notified_users": notified,
        "station": serialize_station(station),
    }


@router.post("/stations/{station_id}/simulate-availability")
def simulate_station_availability(
    station_id: int,
    payload: StationBulkAvailabilityUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    station = (
        db.query(ChargingStation)
        .options(joinedload(ChargingStation.slots))
        .filter(ChargingStation.id == station_id)
        .first()
    )
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")

    notified = []
    now = datetime.now(timezone.utc)

    if payload.target_state == "all_occupied":
        station.operating_status = "Operational"
        for slot in station.slots:
            slot.status = "occupied"
        msg = f"All {len(station.slots)} slots at {station.name} set to Occupied (Simulated)."

    elif payload.target_state == "make_one_available":
        station.operating_status = "Operational"
        target = next((s for s in station.slots if s.status in ("occupied", "reserved", "offline")), None)
        if target:
            target.status = "available"
            active_sessions = (
                db.query(ChargingSession)
                .filter(ChargingSession.slot_id == target.id, ChargingSession.status == "active")
                .all()
            )
            for sess in active_sessions:
                sess.status = "completed"
                sess.end_time = now
                if sess.energy_kwh == 0:
                    sess.energy_kwh = round(max(15.0, target.power_kw * 0.38), 2)
                    sess.cost_total = round(sess.energy_kwh * station.cost_per_kwh, 2)
            db.flush()
            notified = dispatch_availability_notifications(db, station)
            msg = f"Simulated slot {target.slot_code} transition: Occupied -> Available. Triggered {len(notified)} alert(s)."
        else:
            notified = dispatch_availability_notifications(db, station)
            msg = f"{station.name} already has available slots."

    elif payload.target_state == "all_available":
        station.operating_status = "Operational"
        for slot in station.slots:
            slot.status = "available"
        db.flush()
        notified = dispatch_availability_notifications(db, station)
        msg = f"All slots at {station.name} set to Available. Triggered {len(notified)} alert(s)."

    elif payload.target_state == "offline":
        station.operating_status = "Offline"
        for slot in station.slots:
            slot.status = "offline"
        msg = f"{station.name} set to Offline."

    db.commit()
    db.refresh(station)
    return {
        "message": msg,
        "notified_users_count": len(notified),
        "notified_users": notified,
        "station": serialize_station(station),
    }


@router.post("/sessions/start", response_model=ChargingSessionOut, status_code=status.HTTP_201_CREATED)
def start_simulated_session(
    station_id: int = Query(...),
    slot_id: int = Query(...),
    user_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    slot = (
        db.query(ChargingSlot)
        .options(joinedload(ChargingSlot.station))
        .filter(ChargingSlot.id == slot_id, ChargingSlot.station_id == station_id)
        .first()
    )
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging slot not found.")
    if slot.status not in ("available", "reserved"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot start session on slot {slot.slot_code} because it is currently '{slot.status}'.",
        )

    slot.status = "occupied"
    sess = ChargingSession(
        user_id=user_id,
        station_id=station_id,
        slot_id=slot_id,
        energy_kwh=0.0,
        cost_total=0.0,
        status="active",
        is_simulated=True,
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)

    return ChargingSessionOut(
        id=sess.id,
        user_id=sess.user_id,
        station_id=sess.station_id,
        station_name=slot.station.name,
        slot_id=sess.slot_id,
        slot_code=slot.slot_code,
        start_time=sess.start_time,
        end_time=sess.end_time,
        energy_kwh=float(sess.energy_kwh),
        cost_total=float(sess.cost_total),
        status=sess.status,
        is_simulated=sess.is_simulated,
    )


@router.post("/sessions/{session_id}/complete")
def complete_simulated_session(
    session_id: int,
    energy_kwh: Optional[float] = Query(None, gt=0, le=200),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    sess = (
        db.query(ChargingSession)
        .options(
            joinedload(ChargingSession.station).joinedload(ChargingStation.slots),
            joinedload(ChargingSession.slot),
        )
        .filter(ChargingSession.id == session_id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging session not found.")
    if sess.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Session already completed.")

    now = datetime.now(timezone.utc)
    start = sess.start_time.replace(tzinfo=timezone.utc) if sess.start_time.tzinfo is None else sess.start_time
    elapsed_hours = max(0.25, (now - start).total_seconds() / 3600.0)
    computed_kwh = round(energy_kwh if energy_kwh is not None else min(85.0, sess.slot.power_kw * elapsed_hours * 0.75), 2)

    sess.end_time = now
    sess.energy_kwh = computed_kwh
    sess.cost_total = round(computed_kwh * float(sess.station.cost_per_kwh), 2)
    sess.status = "completed"

    sess.slot.status = "available"
    db.flush()
    notified = dispatch_availability_notifications(db, sess.station)
    db.commit()

    return {
        "message": f"Session #{sess.id} completed ({computed_kwh} kWh). Slot {sess.slot.slot_code} is now available.",
        "notified_users_count": len(notified),
        "notified_users": notified,
    }


@router.get("/sessions", response_model=List[ChargingSessionOut])
def admin_list_sessions(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    rows = (
        db.query(ChargingSession)
        .options(joinedload(ChargingSession.station), joinedload(ChargingSession.slot))
        .order_by(ChargingSession.start_time.desc())
        .limit(50)
        .all()
    )
    return [
        ChargingSessionOut(
            id=s.id,
            user_id=s.user_id,
            station_id=s.station_id,
            station_name=s.station.name if s.station else "",
            slot_id=s.slot_id,
            slot_code=s.slot.slot_code if s.slot else "",
            start_time=s.start_time,
            end_time=s.end_time,
            energy_kwh=float(s.energy_kwh),
            cost_total=float(s.cost_total),
            status=s.status,
            is_simulated=s.is_simulated,
        )
        for s in rows
    ]


@router.get("/reservations", response_model=List[ReservationOut])
def admin_list_reservations(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    rows = (
        db.query(Reservation)
        .options(joinedload(Reservation.station), joinedload(Reservation.slot), joinedload(Reservation.user))
        .order_by(Reservation.created_at.desc())
        .all()
    )
    return [
        ReservationOut(
            id=r.id,
            user_id=r.user_id,
            user_name=r.user.full_name if r.user else None,
            station_id=r.station_id,
            station_name=r.station.name if r.station else "",
            station_location=r.station.location if r.station else "",
            slot_id=r.slot_id,
            slot_code=r.slot.slot_code if r.slot else "",
            connector_type=r.slot.connector_type if r.slot else "",
            reservation_date=r.reservation_date,
            time_slot=r.time_slot,
            status=r.status,
            notes=r.notes,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/waiting-list", response_model=List[WaitingListOut])
def admin_list_waiting_list(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    rows = (
        db.query(WaitingList)
        .options(joinedload(WaitingList.user), joinedload(WaitingList.station))
        .order_by(WaitingList.created_at.desc())
        .all()
    )
    return [
        WaitingListOut(
            id=w.id,
            user_id=w.user_id,
            user_name=w.user.full_name if w.user else None,
            user_email=w.user.email if w.user else None,
            station_id=w.station_id,
            station_name=w.station.name if w.station else None,
            request_type=w.request_type,
            preferred_date=w.preferred_date,
            preferred_time=w.preferred_time,
            notify_in_app=w.notify_in_app,
            notify_email=w.notify_email,
            notify_sms=w.notify_sms,
            status=w.status,
            created_at=w.created_at,
            notified_at=w.notified_at,
        )
        for w in rows
    ]


@router.post("/announcements")
def send_announcement(
    payload: AnnouncementCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    users = db.query(User).filter(User.role == "user").all()
    for u in users:
        create_user_notification(
            db=db,
            user_id=u.id,
            notif_type="announcement",
            title=payload.title.strip(),
            message=payload.message.strip(),
            channel="in_app",
            delivery_status="sent",
        )
    db.commit()
    return {"message": f"Announcement broadcast to {len(users)} registered EV users.", "recipient_count": len(users)}
