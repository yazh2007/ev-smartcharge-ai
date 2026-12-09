from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import ChargingSession, ChargingSlot, ChargingStation, Reservation, User
from ..schemas import ChargingSessionOut, ReservationCreate, ReservationOut
from ..services.notifications import create_user_notification, dispatch_availability_notifications

router = APIRouter(prefix="/api/reservations", tags=["Reservations & Sessions"])


def _serialize_reservation(r: Reservation) -> ReservationOut:
    return ReservationOut(
        id=r.id,
        user_id=r.user_id,
        user_name=r.user.full_name if r.user else None,
        station_id=r.station_id,
        station_name=r.station.name if r.station else f"Station #{r.station_id}",
        station_location=r.station.location if r.station else "",
        slot_id=r.slot_id,
        slot_code=r.slot.slot_code if r.slot else f"Slot #{r.slot_id}",
        connector_type=r.slot.connector_type if r.slot else "",
        reservation_date=r.reservation_date,
        time_slot=r.time_slot,
        status=r.status,
        notes=r.notes,
        created_at=r.created_at,
    )


@router.get("", response_model=List[ReservationOut])
def list_user_reservations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(Reservation)
        .options(
            joinedload(Reservation.station),
            joinedload(Reservation.slot),
            joinedload(Reservation.user),
        )
        .filter(Reservation.user_id == current_user.id)
        .order_by(Reservation.created_at.desc(), Reservation.id.desc())
        .all()
    )
    return [_serialize_reservation(r) for r in rows]


@router.post("", response_model=ReservationOut, status_code=status.HTTP_201_CREATED)
def create_reservation(
    payload: ReservationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    station = db.query(ChargingStation).filter(ChargingStation.id == payload.station_id).first()
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")
    if station.operating_status == "Offline":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot reserve a slot at an offline station.",
        )

    slot = (
        db.query(ChargingSlot)
        .filter(ChargingSlot.id == payload.slot_id, ChargingSlot.station_id == payload.station_id)
        .first()
    )
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging slot not found at this station.")
    if slot.status == "offline":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected charging slot is offline.")

    # Prevent double booking for the same slot, date, and time window
    duplicate = (
        db.query(Reservation)
        .filter(
            Reservation.slot_id == payload.slot_id,
            Reservation.reservation_date == payload.reservation_date,
            Reservation.time_slot == payload.time_slot,
            Reservation.status.in_(["confirmed", "active"]),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Slot {slot.slot_code} is already reserved on {payload.reservation_date} for {payload.time_slot}. Please choose another slot or join the waiting list.",
        )

    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if payload.reservation_date == today_str and slot.status == "occupied":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Slot {slot.slot_code} is currently occupied today. Select an available slot or join the waiting list.",
        )

    reservation = Reservation(
        user_id=current_user.id,
        station_id=station.id,
        slot_id=slot.id,
        reservation_date=payload.reservation_date,
        time_slot=payload.time_slot,
        status="confirmed",
        notes=payload.notes,
    )
    db.add(reservation)

    if payload.reservation_date == today_str and slot.status == "available":
        slot.status = "reserved"

    create_user_notification(
        db=db,
        user_id=current_user.id,
        station_id=station.id,
        notif_type="reservation_confirmed",
        title=f"Reservation Confirmed — {station.name}",
        message=(
            f"Your charging slot {slot.slot_code} ({slot.connector_type}, {slot.power_kw} kW) "
            f"is reserved on {payload.reservation_date} for {payload.time_slot} at {station.location}."
        ),
        channel="in_app",
        delivery_status="sent",
    )

    db.commit()
    db.refresh(reservation)

    # Re-query with relationships loaded
    full = (
        db.query(Reservation)
        .options(joinedload(Reservation.station), joinedload(Reservation.slot), joinedload(Reservation.user))
        .filter(Reservation.id == reservation.id)
        .first()
    )
    return _serialize_reservation(full)


@router.patch("/{reservation_id}/cancel", response_model=ReservationOut)
def cancel_reservation(
    reservation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reservation = (
        db.query(Reservation)
        .options(
            joinedload(Reservation.station).joinedload(ChargingStation.slots),
            joinedload(Reservation.slot),
            joinedload(Reservation.user),
        )
        .filter(Reservation.id == reservation_id, Reservation.user_id == current_user.id)
        .first()
    )
    if not reservation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation not found.")
    if reservation.status in ("cancelled", "completed"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reservation is already closed.")

    reservation.status = "cancelled"
    if reservation.slot and reservation.slot.status == "reserved":
        reservation.slot.status = "available"
        db.flush()
        if reservation.station:
            dispatch_availability_notifications(db, reservation.station)

    create_user_notification(
        db=db,
        user_id=current_user.id,
        station_id=reservation.station_id,
        notif_type="reservation_reminder",
        title=f"Reservation Cancelled — {reservation.station.name if reservation.station else 'Station'}",
        message=f"Your reservation for slot {reservation.slot.slot_code if reservation.slot else ''} on {reservation.reservation_date} ({reservation.time_slot}) has been cancelled.",
        channel="in_app",
        delivery_status="sent",
    )

    db.commit()
    db.refresh(reservation)
    return _serialize_reservation(reservation)


@router.get("/sessions", response_model=List[ChargingSessionOut])
def list_user_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(ChargingSession)
        .options(joinedload(ChargingSession.station), joinedload(ChargingSession.slot))
        .filter(ChargingSession.user_id == current_user.id)
        .order_by(ChargingSession.start_time.desc())
        .all()
    )
    return [
        ChargingSessionOut(
            id=s.id,
            user_id=s.user_id,
            station_id=s.station_id,
            station_name=s.station.name if s.station else f"Station #{s.station_id}",
            slot_id=s.slot_id,
            slot_code=s.slot.slot_code if s.slot else f"Slot #{s.slot_id}",
            start_time=s.start_time,
            end_time=s.end_time,
            energy_kwh=float(s.energy_kwh),
            cost_total=float(s.cost_total),
            status=s.status,
            is_simulated=s.is_simulated,
        )
        for s in rows
    ]
