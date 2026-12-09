from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from ..auth import hash_password
from ..models import (
    ChargingSession,
    ChargingSlot,
    ChargingStation,
    Notification,
    Reservation,
    User,
    WaitingList,
)


def seed_initial_data(db: Session) -> None:
    if db.query(User).count() > 0 or db.query(ChargingStation).count() > 0:
        return

    # 1. Seed Users (EV Drivers & Administrator)
    admin = User(
        full_name="Dr. Vikram Rao (Admin)",
        email="admin@evsmartcharge.ai",
        mobile_number="+919845000100",
        password_hash=hash_password("Admin@123"),
        city="Bengaluru",
        ev_model="Hyundai IONIQ 5",
        role="admin",
    )
    user1 = User(
        full_name="Aarav Sharma",
        email="aarav@evsmartcharge.ai",
        mobile_number="+919845012345",
        password_hash=hash_password("User@123"),
        city="Bengaluru",
        ev_model="Tata Nexon EV Max",
        role="user",
    )
    user2 = User(
        full_name="Priya Nair",
        email="priya@evsmartcharge.ai",
        mobile_number="+919845067890",
        password_hash=hash_password("User@123"),
        city="Bengaluru",
        ev_model="MG ZS EV",
        role="user",
    )
    db.add_all([admin, user1, user2])
    db.flush()

    # 2. Seed Smart City Charging Stations (Simulated Demonstration Network)
    stations_spec = [
        {
            "name": "Indiranagar Metro EV Hub",
            "location": "100 Feet Road, Indiranagar, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.9784,
            "longitude": 77.6408,
            "charging_speed_kw": 120,
            "charging_speed_tier": "Ultra-Fast",
            "connector_types": "CCS2, CHAdeMO, Type 2",
            "cost_per_kwh": 18.50,
            "operating_status": "Operational",
            "slots": [
                ("IND-A1", "CCS2", 120, "available"),
                ("IND-A2", "CCS2", 120, "available"),
                ("IND-B1", "CHAdeMO", 60, "occupied"),
                ("IND-B2", "Type 2", 22, "available"),
            ],
        },
        {
            "name": "MG Road Central SuperCharger",
            "location": "Mahatma Gandhi Road, Craig Park Layout, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "charging_speed_kw": 150,
            "charging_speed_tier": "Ultra-Fast",
            "connector_types": "CCS2, Type 2",
            "cost_per_kwh": 20.00,
            "operating_status": "Operational",
            "slots": [
                ("MGR-01", "CCS2", 150, "occupied"),
                ("MGR-02", "CCS2", 150, "occupied"),
                ("MGR-03", "CCS2", 120, "occupied"),
                ("MGR-04", "Type 2", 22, "occupied"),
            ],
        },
        {
            "name": "Koramangala TechGrid Plaza",
            "location": "80 Feet Road, 4th Block Koramangala, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.9352,
            "longitude": 77.6245,
            "charging_speed_kw": 60,
            "charging_speed_tier": "Fast DC",
            "connector_types": "CCS2, Type 2",
            "cost_per_kwh": 16.00,
            "operating_status": "Operational",
            "slots": [
                ("KOR-01", "CCS2", 60, "available"),
                ("KOR-02", "CCS2", 60, "occupied"),
                ("KOR-03", "Type 2", 22, "available"),
                ("KOR-04", "Type 2", 22, "reserved"),
            ],
        },
        {
            "name": "Whitefield ITPL Express Station",
            "location": "ITPL Main Road, Whitefield, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.9850,
            "longitude": 77.7365,
            "charging_speed_kw": 180,
            "charging_speed_tier": "Ultra-Fast",
            "connector_types": "CCS2, CHAdeMO",
            "cost_per_kwh": 19.00,
            "operating_status": "Operational",
            "slots": [
                ("WHT-01", "CCS2", 180, "available"),
                ("WHT-02", "CCS2", 180, "occupied"),
                ("WHT-03", "CHAdeMO", 60, "occupied"),
                ("WHT-04", "CCS2", 120, "available"),
                ("WHT-05", "CCS2", 120, "available"),
            ],
        },
        {
            "name": "Electronic City Phase 1 Pod",
            "location": "Hosur Road, Electronic City Phase 1, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.8452,
            "longitude": 77.6602,
            "charging_speed_kw": 60,
            "charging_speed_tier": "Fast DC",
            "connector_types": "CCS2, GB/T",
            "cost_per_kwh": 15.50,
            "operating_status": "Operational",
            "slots": [
                ("ELC-01", "CCS2", 60, "occupied"),
                ("ELC-02", "CCS2", 60, "occupied"),
                ("ELC-03", "GB/T", 60, "occupied"),
            ],
        },
        {
            "name": "Hebbal Ring Road SmartBay",
            "location": "Outer Ring Road Junction, Hebbal, Bengaluru",
            "city": "Bengaluru",
            "latitude": 13.0358,
            "longitude": 77.5970,
            "charging_speed_kw": 90,
            "charging_speed_tier": "Fast DC",
            "connector_types": "CCS2, Type 2",
            "cost_per_kwh": 17.00,
            "operating_status": "Operational",
            "slots": [
                ("HEB-01", "CCS2", 90, "available"),
                ("HEB-02", "CCS2", 90, "available"),
                ("HEB-03", "Type 2", 22, "occupied"),
            ],
        },
        {
            "name": "Jayanagar 4th Block GreenPoint",
            "location": "11th Main Road, Jayanagar, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.9299,
            "longitude": 77.5838,
            "charging_speed_kw": 22,
            "charging_speed_tier": "Standard AC",
            "connector_types": "Type 2",
            "cost_per_kwh": 12.00,
            "operating_status": "Operational",
            "slots": [
                ("JAY-01", "Type 2", 22, "available"),
                ("JAY-02", "Type 2", 22, "available"),
                ("JAY-03", "Type 2", 22, "occupied"),
            ],
        },
        {
            "name": "Yeshwanthpur Transit Depot",
            "location": "Tumkur Road, Yeshwanthpur, Bengaluru",
            "city": "Bengaluru",
            "latitude": 13.0250,
            "longitude": 77.5340,
            "charging_speed_kw": 60,
            "charging_speed_tier": "Fast DC",
            "connector_types": "CCS2, CHAdeMO",
            "cost_per_kwh": 16.50,
            "operating_status": "Offline",
            "slots": [
                ("YPR-01", "CCS2", 60, "offline"),
                ("YPR-02", "CCS2", 60, "offline"),
                ("YPR-03", "CHAdeMO", 50, "offline"),
            ],
        },
        {
            "name": "HSR Layout Sector 2 VoltStation",
            "location": "27th Main Road, HSR Layout, Bengaluru",
            "city": "Bengaluru",
            "latitude": 12.9121,
            "longitude": 77.6446,
            "charging_speed_kw": 120,
            "charging_speed_tier": "Ultra-Fast",
            "connector_types": "CCS2, Type 2",
            "cost_per_kwh": 18.00,
            "operating_status": "Operational",
            "slots": [
                ("HSR-01", "CCS2", 120, "available"),
                ("HSR-02", "CCS2", 120, "occupied"),
                ("HSR-03", "Type 2", 22, "available"),
                ("HSR-04", "CCS2", 120, "occupied"),
            ],
        },
        {
            "name": "Kempegowda Airport Corridor Hub",
            "location": "NH 44 Bellary Road, Yelahanka, Bengaluru",
            "city": "Bengaluru",
            "latitude": 13.1007,
            "longitude": 77.5963,
            "charging_speed_kw": 180,
            "charging_speed_tier": "Ultra-Fast",
            "connector_types": "CCS2, CHAdeMO, Type 2",
            "cost_per_kwh": 21.00,
            "operating_status": "Operational",
            "slots": [
                ("KIA-01", "CCS2", 180, "available"),
                ("KIA-02", "CCS2", 180, "available"),
                ("KIA-03", "CHAdeMO", 60, "occupied"),
                ("KIA-04", "Type 2", 22, "available"),
            ],
        },
    ]

    created_stations = []
    for spec in stations_spec:
        slots_data = spec.pop("slots")
        station = ChargingStation(
            **spec,
            total_slots=len(slots_data),
            is_simulated=True,
        )
        db.add(station)
        db.flush()
        for code, conn, kw, st in slots_data:
            db.add(
                ChargingSlot(
                    station_id=station.id,
                    slot_code=code,
                    connector_type=conn,
                    power_kw=kw,
                    status=st,
                )
            )
        created_stations.append(station)
    db.flush()

    # 3. Seed Sample Reservations
    tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%d")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    koramangala = created_stations[2]
    kor_slots = db.query(ChargingSlot).filter(ChargingSlot.station_id == koramangala.id).all()
    indiranagar = created_stations[0]
    ind_slots = db.query(ChargingSlot).filter(ChargingSlot.station_id == indiranagar.id).all()

    db.add_all(
        [
            Reservation(
                user_id=user1.id,
                station_id=koramangala.id,
                slot_id=kor_slots[3].id,
                reservation_date=tomorrow,
                time_slot="10:00-11:00",
                status="confirmed",
                notes="Routine top-up before office commute",
            ),
            Reservation(
                user_id=user1.id,
                station_id=indiranagar.id,
                slot_id=ind_slots[0].id,
                reservation_date=today,
                time_slot="08:00-09:00",
                status="completed",
                notes="Fast morning DC charge",
            ),
        ]
    )

    # 4. Seed Sample Charging Sessions (Past & Active Simulated Sessions)
    now = datetime.now(timezone.utc)
    mg_road = created_stations[1]
    mg_slots = db.query(ChargingSlot).filter(ChargingSlot.station_id == mg_road.id).all()

    db.add_all(
        [
            ChargingSession(
                user_id=user1.id,
                station_id=indiranagar.id,
                slot_id=ind_slots[0].id,
                start_time=now - timedelta(days=2, hours=3),
                end_time=now - timedelta(days=2, hours=2, minutes=15),
                energy_kwh=34.8,
                cost_total=643.80,
                status="completed",
                is_simulated=True,
            ),
            ChargingSession(
                user_id=user1.id,
                station_id=koramangala.id,
                slot_id=kor_slots[0].id,
                start_time=now - timedelta(days=5, hours=1),
                end_time=now - timedelta(days=5, minutes=10),
                energy_kwh=26.4,
                cost_total=422.40,
                status="completed",
                is_simulated=True,
            ),
            ChargingSession(
                user_id=user2.id,
                station_id=mg_road.id,
                slot_id=mg_slots[0].id,
                start_time=now - timedelta(minutes=25),
                energy_kwh=18.2,
                cost_total=364.00,
                status="active",
                is_simulated=True,
            ),
        ]
    )

    # 5. Seed Sample Waiting List Entry (on MG Road SuperCharger which is 100% occupied)
    db.add(
        WaitingList(
            user_id=user2.id,
            station_id=mg_road.id,
            request_type="availability_alert",
            notify_in_app=True,
            notify_email=True,
            notify_sms=True,
            status="waiting",
        )
    )

    # 6. Seed Sample Notifications
    db.add_all(
        [
            Notification(
                user_id=user1.id,
                station_id=koramangala.id,
                type="reservation_confirmed",
                title="Reservation Confirmed — Koramangala TechGrid Plaza",
                message=f"Your charging slot KOR-04 is confirmed for {tomorrow} at 10:00-11:00.",
                channel="in_app",
                delivery_status="sent",
                is_read=False,
            ),
            Notification(
                user_id=user1.id,
                station_id=None,
                type="demand_alert",
                title="Peak Charging Demand Forecast (6 PM – 9 PM)",
                message="High charging demand is expected between 6 PM and 9 PM across Central Bengaluru hubs. Consider charging during low-demand hours (11 AM – 3 PM).",
                channel="in_app",
                delivery_status="sent",
                is_read=False,
            ),
            Notification(
                user_id=user1.id,
                station_id=created_stations[7].id,
                type="station_offline",
                title="Station Maintenance Notice — Yeshwanthpur Transit Depot",
                message="Yeshwanthpur Transit Depot is currently offline for grid transformer inspection. Nearby Hebbal SmartBay has available slots.",
                channel="in_app",
                delivery_status="sent",
                is_read=True,
            ),
        ]
    )
    db.commit()
