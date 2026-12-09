# EV SmartCharge AI

**Project Title:** Predictive Analytics for EV Charging Demand in Smart Cities  
**Tagline:** *Predict. Locate. Charge. Stay Ahead.*

A full-stack, AI-powered EV charging demand prediction and smart station management platform built with **FastAPI**, **React 18**, **Tailwind CSS**, **Chart.js**, **Leaflet**, **SQLAlchemy**, **Scikit-learn**, and **XGBoost**.

---

## Key Features

- **Landing Page & Authentication:** Premium dark EV startup UI with secure `bcrypt` password hashing, JWT session management, registration validation, and role-based access control (`user` & `admin`).
- **Personalized EV Driver Dashboard:** Live telemetry cards for nearby stations, available/occupied/offline chargers, grid load (`kW`), upcoming reservations, and unread availability alerts.
- **Interactive EV Charging Station Finder:** Leaflet map with color-coded markers (**Green = Available**, **Red = Occupied**, **Gray = Offline**), search, location/connector/speed filters, distance calculation, and directions.
- **Smart Charging Availability Notification System:**
  - Live availability check (`"Good News! Charging slots are currently available."` vs `"All charging slots are currently occupied."`).
  - **"Notify Me When Available"** workflow storing requests in `waiting_list`.
  - Automatic notification dispatch (**In-App live**, plus **SMTP Email / Twilio SMS** when configured or clearly labelled **Simulated Demo** when credentials are absent).
- **Charging Slot Reservation & Waiting List:** Date/time/bay booking with strict backend double-booking prevention (`409 Conflict`), cancellation, session history, and waitlist fallback.
- **Machine Learning Predictive Analytics (`XGBoost` & `Random Forest`):**
  - Forecasts expected charging demand (`kWh`), session counts, peak hours, low-demand periods, and station-wise demand across **Next 1h**, **Next 6h**, **Next 24h**, and **Next 7 Days**.
  - Interactive Chart.js visualizations: Forecast Curve, Actual vs Predicted (Test Split), Station-wise Demand, Feature Importances, and Peak Hour Weekday vs Weekend comparisons.
  - Real evaluated metrics (**MAE**, **RMSE**, **R² Score**) computed on a chronological 20% held-out test split of the clearly labelled 120-day synthetic demonstration dataset.
- **Admin Dashboard & IoT Simulator:** Add/edit/delete stations, toggle individual bays, run one-click **Occupied → Available** transitions that automatically trigger alerts for waiting users, start/complete simulated charging sessions, view users/reservations/waitlists, and broadcast announcements.

---

## Project Structure

```text
ev-smartcharge-ai/
├── backend/
│   └── app/
│       ├── main.py                  # FastAPI entrypoint, CORS, lifespan seeding & static SPA serving
│       ├── config.py                # Environment & DB configuration
│       ├── database.py              # SQLAlchemy engine & session dependency
│       ├── models.py                # 8 relational ORM tables
│       ├── schemas.py               # Pydantic validation schemas
│       ├── auth.py                  # bcrypt hashing, JWT tokens & RBAC guards
│       ├── routers/
│       │   ├── auth.py              # Register, login, profile, logout
│       │   ├── dashboard.py         # User dashboard summary API
│       │   ├── stations.py          # Station search, filters & availability check
│       │   ├── notifications.py     # Waiting list & notification centre API
│       │   ├── reservations.py      # Slot booking, double-booking guard & history
│       │   ├── predictions.py       # ML forecast, metrics & peak-hour API
│       │   └── admin.py             # Admin CRUD, IoT simulator & announcements
│       └── services/
│           ├── ml_predictor.py      # Recursive multi-horizon ML forecasting service
│           ├── notifications.py     # Automatic availability alert dispatcher
│           └── seed.py              # Realistic smart-city demonstration seed data
├── database/
│   ├── schema_mysql.sql             # MySQL 8.0 DDL schema
│   └── schema_postgres.sql          # PostgreSQL DDL schema
├── ml/
│   ├── train_models.py              # Synthetic dataset generator + XGBoost/RF/Ridge training
│   ├── data/                        # Generated synthetic CSV dataset
│   └── models/                      # Saved .joblib models & feature_metadata.json
├── frontend/
│   ├── index.html                   # SPA HTML entry (local vendor assets included)
│   └── static/
│       ├── css/styles.css           # Dark EV startup styling & Leaflet overrides
│       ├── vendor/                  # Bundled React 18, Tailwind, Chart.js, Leaflet, Lucide
│       └── js/                      # Modular React components & pages
├── tests/
│   └── test_ev_smartcharge.py       # Automated pytest suite covering all 14 test cases
├── requirements.txt
├── .env.example
├── run.py
└── start.bat
```

---

## Installation & Running Locally

### 1. Create Virtual Environment & Install Dependencies
```powershell
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

### 2. Train Machine Learning Models (Optional — auto-runs if missing)
```powershell
python ml/train_models.py
```

### 3. Run the Application
```powershell
python run.py
```
Or double-click `start.bat` on Windows.

Open your browser at: **http://127.0.0.1:8000**

---

## Demo Accounts (Seeded Automatically)

| Role | Email | Password |
| :--- | :--- | :--- |
| **EV User (Driver)** | `aarav@evsmartcharge.ai` | `User@123` |
| **EV User 2** | `priya@evsmartcharge.ai` | `User@123` |
| **Administrator** | `admin@evsmartcharge.ai` | `Admin@123` |

---

## Demonstrating the Smart Availability Notification Workflow

1. Log in as **EV User** (`aarav@evsmartcharge.ai` / `User@123`).
2. Go to **Find Stations** and click on **MG Road Central SuperCharger** or **Electronic City Phase 1 Pod** (both start 100% occupied).
3. Click **Check Availability / Notify Me** → observe `"All charging slots are currently occupied."`
4. Click **Notify Me When Available** to save your alert request.
5. Log out and sign in as **Administrator** (`admin@evsmartcharge.ai` / `Admin@123`).
6. In **Admin Simulator**, click **Occupied → Available (Notify Waiting)** on that same station.
7. Observe the live dispatch banner, then log back in as the EV User and open **Notifications** to see the automated alert!

---

## Database Setup (SQLite Demo vs MySQL / PostgreSQL)

By default, the app uses a zero-config portable SQLite database (`ev_smartcharge.db`). To connect **MySQL 8.0** or **PostgreSQL**:

1. Create the schema using `database/schema_mysql.sql` or `database/schema_postgres.sql`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`:
   ```env
   DATABASE_URL=mysql+pymysql://root:your_password@localhost:3306/ev_smartcharge
   ```
   *(For PostgreSQL, install `psycopg[binary]` and set `postgresql://...`; the app selects the psycopg 3 driver.)*

---

## Running Automated Tests

```powershell
venv\Scripts\python.exe -m pytest tests/test_ev_smartcharge.py -v
```

---

## Deployment Notes

- Set a strong `SECRET_KEY` and `APP_ENV=production` in `.env`.
- Configure `DATABASE_URL` to managed PostgreSQL or MySQL.
- Optionally configure `SMTP_*` and `TWILIO_*` environment variables for live Email and SMS delivery.
- Run behind Uvicorn/Gunicorn + Nginx/Reverse Proxy with HTTPS:
  ```bash
  uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --workers 2
  ```

### Deploy to Render

The repository includes `render.yaml`, `runtime.txt`, and a PostgreSQL dependency for one-click Render deployment.

1. Install Git for Windows, then create a GitHub repository.
2. Upload this project to GitHub.
3. Sign in to Render and choose **New > Blueprint**.
4. Connect the GitHub repository.
5. Accept the proposed web service and PostgreSQL database.
6. Wait for deployment to finish. Render will provide a public HTTPS address such as `https://ev-smartcharge-ai.onrender.com`.
7. Open the `/api/health` address to verify the backend, for example:
   `https://ev-smartcharge-ai.onrender.com/api/health`
