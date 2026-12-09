import math
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from ..auth import get_optional_user
from ..database import get_db
from ..models import ChargingStation, User, WaitingList
from ..schemas import AvailabilityCheckOut, SlotOut, StationOut

router = APIRouter(prefix="/api/stations", tags=["Charging Stations"])


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def serialize_station(
    station: ChargingStation,
    user_lat: Optional[float] = 12.9716,
    user_lng: Optional[float] = 77.5946,
) -> StationOut:
    slots = sorted(station.slots, key=lambda s: s.slot_code)
    if station.operating_status == "Offline":
        avail = 0
        occ = 0
        res = 0
        off = len(slots)
        avail_status = "Offline"
        color = "gray"
    else:
        avail = sum(1 for s in slots if s.status == "available")
        occ = sum(1 for s in slots if s.status == "occupied")
        res = sum(1 for s in slots if s.status == "reserved")
        off = sum(1 for s in slots if s.status == "offline")
        if avail > 0:
            avail_status = "Available"
            color = "green"
        elif off == len(slots) and len(slots) > 0:
            avail_status = "Offline"
            color = "gray"
        else:
            avail_status = "Occupied"
            color = "red"

    dist = (
        _haversine_km(user_lat, user_lng, station.latitude, station.longitude)
        if user_lat is not None and user_lng is not None
        else None
    )

    return StationOut(
        id=station.id,
        name=station.name,
        location=station.location,
        city=station.city,
        latitude=station.latitude,
        longitude=station.longitude,
        total_slots=len(slots) if slots else station.total_slots,
        available_slots=avail,
        occupied_slots=occ,
        reserved_slots=res,
        offline_slots=off,
        availability_status=avail_status,
        status_color=color,
        charging_speed_kw=station.charging_speed_kw,
        charging_speed_tier=station.charging_speed_tier,
        connector_types=station.connector_types,
        cost_per_kwh=float(station.cost_per_kwh),
        operating_status=station.operating_status,
        is_simulated=station.is_simulated,
        distance_km=dist,
        slots=[SlotOut.model_validate(s) for s in slots],
    )


@router.get("", response_model=List[StationOut])
def list_stations(
    search: Optional[str] = Query(None),
    city: Optional[str] = Query(None),
    connector: Optional[str] = Query(None),
    speed_tier: Optional[str] = Query(None),
    availability: Optional[str] = Query(None),
    user_lat: Optional[float] = Query(12.9716),
    user_lng: Optional[float] = Query(77.5946),
    db: Session = Depends(get_db),
):
    stations = db.query(ChargingStation).options(joinedload(ChargingStation.slots)).all()
    results: List[StationOut] = []
    for st in stations:
        if search:
            q = search.lower().strip()
            if (
                q not in st.name.lower()
                and q not in st.location.lower()
                and q not in st.city.lower()
                and q not in st.connector_types.lower()
            ):
                continue
        if city and city.lower() != "all" and st.city.lower() != city.lower():
            continue
        if connector and connector.lower() != "all" and connector.lower() not in st.connector_types.lower():
            continue
        if speed_tier and speed_tier.lower() != "all" and st.charging_speed_tier.lower() != speed_tier.lower():
            continue

        out = serialize_station(st, user_lat=user_lat, user_lng=user_lng)
        if availability and availability.lower() != "all":
            if out.availability_status.lower() != availability.lower():
                continue
        results.append(out)

    results.sort(key=lambda item: (item.distance_km if item.distance_km is not None else 9999.0))
    return results


@router.get("/{station_id}", response_model=StationOut)
def get_station(
    station_id: int,
    user_lat: Optional[float] = Query(12.9716),
    user_lng: Optional[float] = Query(77.5946),
    db: Session = Depends(get_db),
):
    station = (
        db.query(ChargingStation)
        .options(joinedload(ChargingStation.slots))
        .filter(ChargingStation.id == station_id)
        .first()
    )
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")
    return serialize_station(station, user_lat=user_lat, user_lng=user_lng)


@router.get("/{station_id}/availability", response_model=AvailabilityCheckOut)
def check_station_availability(
    station_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    station = (
        db.query(ChargingStation)
        .options(joinedload(ChargingStation.slots))
        .filter(ChargingStation.id == station_id)
        .first()
    )
    if not station:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Charging station not found.")

    serialized = serialize_station(station)
    if station.operating_status == "Offline":
        has_avail = False
        msg = "This station is currently offline for maintenance."
    elif serialized.available_slots > 0:
        has_avail = True
        msg = "Good News! Charging slots are currently available."
    else:
        has_avail = False
        msg = "All charging slots are currently occupied."

    already_subscribed = False
    if current_user:
        already_subscribed = (
            db.query(WaitingList)
            .filter(
                WaitingList.user_id == current_user.id,
                WaitingList.station_id == station.id,
                WaitingList.status == "waiting",
            )
            .first()
            is not None
        )

    return AvailabilityCheckOut(
        station_id=station.id,
        station_name=station.name,
        location=station.location,
        operating_status=station.operating_status,
        available_slots=serialized.available_slots,
        occupied_slots=serialized.occupied_slots,
        total_slots=serialized.total_slots,
        has_available=has_avail,
        message=msg,
        user_already_subscribed=already_subscribed,
        is_simulated=station.is_simulated,
    )
