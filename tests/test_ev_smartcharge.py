import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    db_file = tmp_path_factory.mktemp("db") / "test_ev_smartcharge.db"
    os.environ["DATABASE_URL"] = f"sqlite:///{db_file.as_posix()}"

    # Import after setting DATABASE_URL so engine binds to isolated test DB
    from backend.app.main import app

    with TestClient(app) as test_client:
        yield test_client


def _auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_01_new_user_registration(client):
    resp = client.post(
        "/api/auth/register",
        json={
            "full_name": "Kiran Patel",
            "email": "kiran.test@evsmartcharge.ai",
            "mobile_number": "+919900112233",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
            "city": "Bengaluru",
            "ev_model": "Tata Nexon EV",
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["access_token"]
    assert data["user"]["email"] == "kiran.test@evsmartcharge.ai"
    assert data["user"]["role"] == "user"


def test_02_existing_user_login(client):
    resp = client.post(
        "/api/auth/login",
        json={"email": "kiran.test@evsmartcharge.ai", "password": "StrongPassword123"},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["access_token"]


def test_03_invalid_login(client):
    resp = client.post(
        "/api/auth/login",
        json={"email": "kiran.test@evsmartcharge.ai", "password": "WrongPassword!"},
    )
    assert resp.status_code == 401


def test_04_charging_station_search_and_filters(client):
    resp = client.get("/api/stations", params={"search": "Indiranagar", "connector": "CCS2"})
    assert resp.status_code == 200
    stations = resp.json()
    assert len(stations) >= 1
    assert "Indiranagar" in stations[0]["name"]


def test_05_station_availability_display(client):
    stations = client.get("/api/stations").json()
    available_st = next(s for s in stations if s["available_slots"] > 0)
    occupied_st = next(s for s in stations if s["available_slots"] == 0 and s["operating_status"] == "Operational")

    avail_resp = client.get(f"/api/stations/{available_st['id']}/availability").json()
    assert avail_resp["has_available"] is True
    assert avail_resp["message"] == "Good News! Charging slots are currently available."

    occ_resp = client.get(f"/api/stations/{occupied_st['id']}/availability").json()
    assert occ_resp["has_available"] is False
    assert occ_resp["message"] == "All charging slots are currently occupied."


def test_06_07_08_notification_request_and_occupied_to_available_auto_alert(client):
    # Login as newly registered user
    user_token = client.post(
        "/api/auth/login",
        json={"email": "kiran.test@evsmartcharge.ai", "password": "StrongPassword123"},
    ).json()["access_token"]

    # Login as seeded admin
    admin_token = client.post(
        "/api/auth/login",
        json={"email": "admin@evsmartcharge.ai", "password": "Admin@123"},
    ).json()["access_token"]

    # Find an occupied station (e.g., Electronic City Phase 1 Pod)
    stations = client.get("/api/stations").json()
    occupied_st = next(s for s in stations if s["available_slots"] == 0 and s["operating_status"] == "Operational")

    # STEP 5: User clicks "Notify Me When Available"
    req_resp = client.post(
        "/api/notifications/request",
        headers=_auth_headers(user_token),
        json={
            "station_id": occupied_st["id"],
            "request_type": "availability_alert",
            "notify_in_app": True,
            "notify_email": True,
            "notify_sms": True,
        },
    )
    assert req_resp.status_code == 201, req_resp.text
    assert req_resp.json()["status"] == "waiting"

    # STEP 6 & 7: Admin triggers Occupied -> Available transition in simulator
    sim_resp = client.post(
        f"/api/admin/stations/{occupied_st['id']}/simulate-availability",
        headers=_auth_headers(admin_token),
        json={"target_state": "make_one_available"},
    )
    assert sim_resp.status_code == 200, sim_resp.text
    sim_data = sim_resp.json()
    assert sim_data["notified_users_count"] >= 1
    assert any(u["email"] == "kiran.test@evsmartcharge.ai" for u in sim_data["notified_users"])

    # STEP 8: Verify automatic notification stored for user with expected text
    notifs = client.get("/api/notifications", headers=_auth_headers(user_token)).json()
    avail_notifs = [n for n in notifs if n["type"] == "availability_alert" and n["station_id"] == occupied_st["id"]]
    assert len(avail_notifs) >= 1
    assert "EV SmartCharge AI Alert!" in avail_notifs[0]["message"]
    assert occupied_st["name"] in avail_notifs[0]["message"]


def test_09_10_charging_reservation_and_duplicate_prevention(client):
    user_token = client.post(
        "/api/auth/login",
        json={"email": "kiran.test@evsmartcharge.ai", "password": "StrongPassword123"},
    ).json()["access_token"]

    stations = client.get("/api/stations").json()
    station = next(s for s in stations if s["available_slots"] > 0)
    avail_slot = next(sl for sl in station["slots"] if sl["status"] == "available")

    payload = {
        "station_id": station["id"],
        "slot_id": avail_slot["id"],
        "reservation_date": "2026-12-20",
        "time_slot": "14:00-15:00",
        "notes": "Pytest booking",
    }

    # Create reservation
    r1 = client.post("/api/reservations", headers=_auth_headers(user_token), json=payload)
    assert r1.status_code == 201, r1.text
    res_id = r1.json()["id"]

    # Attempt duplicate booking on same slot + date + time
    r2 = client.post("/api/reservations", headers=_auth_headers(user_token), json=payload)
    assert r2.status_code == 409

    # Cancel reservation cleanly
    r_cancel = client.patch(f"/api/reservations/{res_id}/cancel", headers=_auth_headers(user_token))
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "cancelled"


def test_11_machine_learning_prediction_and_peak_hours(client):
    for horizon in ("next_1h", "next_6h", "next_24h", "next_7d"):
        resp = client.get("/api/predictions/forecast", params={"horizon": horizon, "model_type": "xgboost"})
        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["is_simulated"] is True
        assert data["summary"]["total_expected_demand_kwh"] > 0
        assert len(data["model_metrics"]) >= 2

    peak_resp = client.get("/api/predictions/peak-hours")
    assert peak_resp.status_code == 200
    peak_data = peak_resp.json()
    assert len(peak_data["weekday_avg_kwh"]) == 24
    assert len(peak_data["weekend_avg_kwh"]) == 24
    assert len(peak_data["busiest_hours"]) > 0


def test_12_admin_station_management_and_rbac(client):
    user_token = client.post(
        "/api/auth/login",
        json={"email": "kiran.test@evsmartcharge.ai", "password": "StrongPassword123"},
    ).json()["access_token"]
    admin_token = client.post(
        "/api/auth/login",
        json={"email": "admin@evsmartcharge.ai", "password": "Admin@123"},
    ).json()["access_token"]

    # Regular user must be blocked from admin endpoints
    forbidden = client.get("/api/admin/overview", headers=_auth_headers(user_token))
    assert forbidden.status_code == 403

    # Admin creates a station
    create_resp = client.post(
        "/api/admin/stations",
        headers=_auth_headers(admin_token),
        json={
            "name": "Malleshwaram Test Charger",
            "location": "Sampige Road, Malleshwaram, Bengaluru",
            "city": "Bengaluru",
            "latitude": 13.0031,
            "longitude": 77.5643,
            "total_slots": 2,
            "charging_speed_kw": 60,
            "charging_speed_tier": "Fast DC",
            "connector_types": "CCS2, Type 2",
            "cost_per_kwh": 16.0,
            "operating_status": "Operational",
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    new_id = create_resp.json()["id"]
    assert create_resp.json()["total_slots"] == 2

    # Admin deletes the test station
    del_resp = client.delete(f"/api/admin/stations/{new_id}", headers=_auth_headers(admin_token))
    assert del_resp.status_code == 200


def test_13_14_dashboard_updates_and_logout(client):
    user_token = client.post(
        "/api/auth/login",
        json={"email": "kiran.test@evsmartcharge.ai", "password": "StrongPassword123"},
    ).json()["access_token"]

    dash = client.get("/api/dashboard/summary", headers=_auth_headers(user_token))
    assert dash.status_code == 200
    metrics = dash.json()["metrics"]
    assert metrics["total_stations"] >= 10
    assert metrics["available_chargers"] >= 1

    logout_resp = client.post("/api/auth/logout", headers=_auth_headers(user_token))
    assert logout_resp.status_code == 200
