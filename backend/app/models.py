from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    mobile_number = Column(String(30), nullable=False)
    password_hash = Column(String(255), nullable=False)
    city = Column(String(100), nullable=False)
    ev_model = Column(String(120), nullable=False)
    role = Column(String(20), default="user", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    reservations = relationship("Reservation", back_populates="user", cascade="all, delete-orphan")
    sessions = relationship("ChargingSession", back_populates="user")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    waiting_entries = relationship("WaitingList", back_populates="user", cascade="all, delete-orphan")


class ChargingStation(Base):
    __tablename__ = "charging_stations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    location = Column(String(255), nullable=False)
    city = Column(String(100), index=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    total_slots = Column(Integer, default=4, nullable=False)
    charging_speed_kw = Column(Integer, default=50, nullable=False)
    charging_speed_tier = Column(String(40), default="Fast DC", nullable=False)
    connector_types = Column(String(180), nullable=False)
    cost_per_kwh = Column(Float, default=15.0, nullable=False)
    operating_status = Column(String(30), default="Operational", nullable=False)
    is_simulated = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    slots = relationship("ChargingSlot", back_populates="station", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="station", cascade="all, delete-orphan")
    sessions = relationship("ChargingSession", back_populates="station", cascade="all, delete-orphan")
    waiting_entries = relationship("WaitingList", back_populates="station", cascade="all, delete-orphan")
    predictions = relationship("PredictionResult", back_populates="station", cascade="all, delete-orphan")


class ChargingSlot(Base):
    __tablename__ = "charging_slots"

    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(Integer, ForeignKey("charging_stations.id", ondelete="CASCADE"), nullable=False, index=True)
    slot_code = Column(String(30), nullable=False)
    connector_type = Column(String(50), nullable=False)
    power_kw = Column(Integer, default=50, nullable=False)
    status = Column(String(30), default="available", nullable=False)  # available | occupied | reserved | offline
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    station = relationship("ChargingStation", back_populates="slots")
    reservations = relationship("Reservation", back_populates="slot", cascade="all, delete-orphan")
    sessions = relationship("ChargingSession", back_populates="slot", cascade="all, delete-orphan")


class Reservation(Base):
    __tablename__ = "reservations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    station_id = Column(Integer, ForeignKey("charging_stations.id", ondelete="CASCADE"), nullable=False, index=True)
    slot_id = Column(Integer, ForeignKey("charging_slots.id", ondelete="CASCADE"), nullable=False, index=True)
    reservation_date = Column(String(20), nullable=False)
    time_slot = Column(String(30), nullable=False)
    status = Column(String(30), default="confirmed", nullable=False)  # confirmed | active | completed | cancelled
    notes = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="reservations")
    station = relationship("ChargingStation", back_populates="reservations")
    slot = relationship("ChargingSlot", back_populates="reservations")


class ChargingSession(Base):
    __tablename__ = "charging_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    station_id = Column(Integer, ForeignKey("charging_stations.id", ondelete="CASCADE"), nullable=False, index=True)
    slot_id = Column(Integer, ForeignKey("charging_slots.id", ondelete="CASCADE"), nullable=False, index=True)
    start_time = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    end_time = Column(DateTime(timezone=True), nullable=True)
    energy_kwh = Column(Float, default=0.0, nullable=False)
    cost_total = Column(Float, default=0.0, nullable=False)
    status = Column(String(30), default="active", nullable=False)  # active | completed
    is_simulated = Column(Boolean, default=True, nullable=False)

    user = relationship("User", back_populates="sessions")
    station = relationship("ChargingStation", back_populates="sessions")
    slot = relationship("ChargingSlot", back_populates="sessions")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    station_id = Column(Integer, ForeignKey("charging_stations.id", ondelete="SET NULL"), nullable=True)
    type = Column(String(50), nullable=False)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    channel = Column(String(40), default="in_app", nullable=False)
    delivery_status = Column(String(50), default="sent", nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="notifications")


class WaitingList(Base):
    __tablename__ = "waiting_list"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    station_id = Column(Integer, ForeignKey("charging_stations.id", ondelete="CASCADE"), nullable=False, index=True)
    request_type = Column(String(40), default="availability_alert", nullable=False)  # availability_alert | reservation_waitlist
    preferred_date = Column(String(20), nullable=True)
    preferred_time = Column(String(30), nullable=True)
    notify_in_app = Column(Boolean, default=True, nullable=False)
    notify_email = Column(Boolean, default=True, nullable=False)
    notify_sms = Column(Boolean, default=False, nullable=False)
    status = Column(String(30), default="waiting", nullable=False)  # waiting | notified | cancelled
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    notified_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="waiting_entries")
    station = relationship("ChargingStation", back_populates="waiting_entries")


class PredictionResult(Base):
    __tablename__ = "prediction_results"

    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(Integer, ForeignKey("charging_stations.id", ondelete="CASCADE"), nullable=True, index=True)
    model_name = Column(String(80), nullable=False)
    horizon = Column(String(30), nullable=False)
    target_timestamp = Column(String(40), nullable=False)
    predicted_demand_kwh = Column(Float, nullable=False)
    predicted_sessions = Column(Integer, nullable=False)
    confidence_lower = Column(Float, nullable=False)
    confidence_upper = Column(Float, nullable=False)
    is_simulated = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    station = relationship("ChargingStation", back_populates="predictions")
