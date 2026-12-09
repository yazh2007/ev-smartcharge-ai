import re
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    mobile_number: str = Field(..., min_length=8, max_length=20)
    password: str = Field(..., min_length=6, max_length=100)
    confirm_password: str = Field(..., min_length=6, max_length=100)
    city: str = Field(..., min_length=2, max_length=100)
    ev_model: str = Field(..., min_length=2, max_length=120)

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        cleaned = re.sub(r"[\s\-()]", "", v)
        if not re.match(r"^\+?\d{8,15}$", cleaned):
            raise ValueError("Enter a valid mobile number (8-15 digits, optional + prefix).")
        return v.strip()

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    mobile_number: str
    city: str
    ev_model: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class SlotOut(BaseModel):
    id: int
    station_id: int
    slot_code: str
    connector_type: str
    power_kw: int
    status: str
    updated_at: datetime

    model_config = {"from_attributes": True}


class StationBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    location: str = Field(..., min_length=2, max_length=255)
    city: str = Field(..., min_length=2, max_length=100)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    total_slots: int = Field(4, ge=1, le=50)
    charging_speed_kw: int = Field(50, ge=3, le=400)
    charging_speed_tier: str = Field("Fast DC")
    connector_types: str = Field("CCS2, Type 2")
    cost_per_kwh: float = Field(15.0, ge=0.0, le=500.0)
    operating_status: str = Field("Operational")


class StationCreate(StationBase):
    pass


class StationUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=160)
    location: Optional[str] = Field(None, min_length=2, max_length=255)
    city: Optional[str] = Field(None, min_length=2, max_length=100)
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    charging_speed_kw: Optional[int] = Field(None, ge=3, le=400)
    charging_speed_tier: Optional[str] = None
    connector_types: Optional[str] = None
    cost_per_kwh: Optional[float] = Field(None, ge=0.0, le=500.0)
    operating_status: Optional[str] = None


class StationOut(BaseModel):
    id: int
    name: str
    location: str
    city: str
    latitude: float
    longitude: float
    total_slots: int
    available_slots: int
    occupied_slots: int
    reserved_slots: int
    offline_slots: int
    availability_status: str
    status_color: str
    charging_speed_kw: int
    charging_speed_tier: str
    connector_types: str
    cost_per_kwh: float
    operating_status: str
    is_simulated: bool
    distance_km: Optional[float] = None
    slots: List[SlotOut] = []


class AvailabilityCheckOut(BaseModel):
    station_id: int
    station_name: str
    location: str
    operating_status: str
    available_slots: int
    occupied_slots: int
    total_slots: int
    has_available: bool
    message: str
    user_already_subscribed: bool = False
    is_simulated: bool = True


class NotificationRequestCreate(BaseModel):
    station_id: int
    request_type: str = "availability_alert"
    preferred_date: Optional[str] = None
    preferred_time: Optional[str] = None
    notify_in_app: bool = True
    notify_email: bool = True
    notify_sms: bool = False


class WaitingListOut(BaseModel):
    id: int
    user_id: int
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    station_id: int
    station_name: Optional[str] = None
    request_type: str
    preferred_date: Optional[str] = None
    preferred_time: Optional[str] = None
    notify_in_app: bool
    notify_email: bool
    notify_sms: bool
    status: str
    created_at: datetime
    notified_at: Optional[datetime] = None


class NotificationOut(BaseModel):
    id: int
    user_id: int
    station_id: Optional[int] = None
    type: str
    title: str
    message: str
    channel: str
    delivery_status: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ReservationCreate(BaseModel):
    station_id: int
    slot_id: int
    reservation_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: str = Field(..., min_length=3, max_length=30)
    notes: Optional[str] = Field(None, max_length=255)


class ReservationOut(BaseModel):
    id: int
    user_id: int
    user_name: Optional[str] = None
    station_id: int
    station_name: str
    station_location: str
    slot_id: int
    slot_code: str
    connector_type: str
    reservation_date: str
    time_slot: str
    status: str
    notes: Optional[str] = None
    created_at: datetime


class ChargingSessionOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    station_id: int
    station_name: str
    slot_id: int
    slot_code: str
    start_time: datetime
    end_time: Optional[datetime] = None
    energy_kwh: float
    cost_total: float
    status: str
    is_simulated: bool


class SlotStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(available|occupied|reserved|offline)$")


class StationBulkAvailabilityUpdate(BaseModel):
    target_state: str = Field(..., pattern="^(all_occupied|make_one_available|all_available|offline)$")


class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    message: str = Field(..., min_length=5, max_length=1000)


class DemandPredictionRequest(BaseModel):
    station_id: Optional[int] = None
    horizon: str = Field("next_24h", pattern="^(next_1h|next_6h|next_24h|next_7d)$")
    temperature_c: Optional[float] = Field(29.0, ge=-10, le=55)
    weather_condition: str = Field("Clear")
