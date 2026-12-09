"""
EV SmartCharge AI - Machine Learning Training Pipeline
Generates a clearly labelled synthetic demonstration dataset for smart city EV
charging demand and trains Random Forest, XGBoost, and Ridge regression models.
"""

import json
from datetime import datetime, timedelta
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from xgboost import XGBRegressor

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "synthetic_ev_charging_demand.csv"
MODELS_DIR = BASE_DIR / "models"

STATIONS_PROFILE = [
    {"station_id": 1, "name": "Indiranagar Metro EV Hub", "zone": "commercial", "total_slots": 4, "max_kw": 120, "base_factor": 1.15},
    {"station_id": 2, "name": "MG Road Central SuperCharger", "zone": "cbd", "total_slots": 4, "max_kw": 150, "base_factor": 1.35},
    {"station_id": 3, "name": "Koramangala TechGrid Plaza", "zone": "tech_commercial", "total_slots": 4, "max_kw": 60, "base_factor": 1.05},
    {"station_id": 4, "name": "Whitefield ITPL Express Station", "zone": "tech_park", "total_slots": 5, "max_kw": 180, "base_factor": 1.40},
    {"station_id": 5, "name": "Electronic City Phase 1 Pod", "zone": "tech_park", "total_slots": 3, "max_kw": 60, "base_factor": 1.10},
    {"station_id": 6, "name": "Hebbal Ring Road SmartBay", "zone": "highway", "total_slots": 3, "max_kw": 90, "base_factor": 0.95},
    {"station_id": 7, "name": "Jayanagar 4th Block GreenPoint", "zone": "residential", "total_slots": 3, "max_kw": 22, "base_factor": 0.70},
    {"station_id": 8, "name": "Yeshwanthpur Transit Depot", "zone": "transit", "total_slots": 3, "max_kw": 60, "base_factor": 0.85},
    {"station_id": 9, "name": "HSR Layout Sector 2 VoltStation", "zone": "tech_commercial", "total_slots": 4, "max_kw": 120, "base_factor": 1.12},
    {"station_id": 10, "name": "Kempegowda Airport Corridor Hub", "zone": "airport", "total_slots": 4, "max_kw": 180, "base_factor": 1.30},
]

WEATHER_MAP = {"Clear": 0, "Cloudy": 1, "Rain": 2}
ZONE_MAP = {
    "commercial": 0,
    "cbd": 1,
    "tech_commercial": 2,
    "tech_park": 3,
    "highway": 4,
    "residential": 5,
    "transit": 6,
    "airport": 7,
}

FEATURE_COLS = [
    "station_id",
    "zone_code",
    "total_slots",
    "max_kw",
    "hour",
    "day_of_week",
    "month",
    "is_weekend",
    "temperature_c",
    "weather_code",
    "prev_hour_demand_kwh",
    "rolling_3h_demand_kwh",
    "prev_day_same_hour_kwh",
]


def _hourly_curve(hour: int, is_weekend: int, zone: str) -> float:
    # Base city diurnal curve: low 1-5 AM, morning peak 8-10 AM, strong evening peak 18-21
    morning = 0.55 * np.exp(-((hour - 9.0) ** 2) / 5.0)
    midday = 0.45 * np.exp(-((hour - 13.5) ** 2) / 8.0)
    evening = 0.95 * np.exp(-((hour - 19.3) ** 2) / 6.0)
    base = 0.14 + morning + midday + evening

    if is_weekend:
        if zone == "tech_park":
            base *= 0.55
        elif zone in ("commercial", "cbd"):
            base *= 1.15
            base += 0.20 * np.exp(-((hour - 15.0) ** 2) / 10.0)
        elif zone == "residential":
            base *= 1.18
    else:
        if zone == "tech_park":
            base += 0.25 * np.exp(-((hour - 10.5) ** 2) / 7.0)

    if zone == "airport":
        base += 0.22 * np.exp(-((hour - 5.5) ** 2) / 6.0) + 0.18 * np.exp(-((hour - 22.0) ** 2) / 6.0)

    return float(max(0.08, base))


def generate_synthetic_dataset(days: int = 120, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    end_dt = datetime(2026, 12, 8, 23, 0, 0)
    start_dt = end_dt - timedelta(days=days - 1)
    timestamps = pd.date_range(start=start_dt, end=end_dt, freq="1h")

    records = []
    # Pre-generate city-wide weather series per hour
    weather_choices = []
    temps = []
    for ts in timestamps:
        seasonal_temp = 26.0 + 3.5 * np.sin(2 * np.pi * (ts.month - 3) / 12.0)
        diurnal_temp = 4.5 * np.sin(2 * np.pi * (ts.hour - 9) / 24.0)
        temp = round(float(seasonal_temp + diurnal_temp + rng.normal(0, 1.2)), 1)
        p_weather = rng.random()
        if p_weather < 0.62:
            w = "Clear"
        elif p_weather < 0.86:
            w = "Cloudy"
        else:
            w = "Rain"
        temps.append(temp)
        weather_choices.append(w)

    for st in STATIONS_PROFILE:
        capacity_kwh = st["total_slots"] * min(st["max_kw"], 120) * 0.65
        prev_series = []
        for idx, ts in enumerate(timestamps):
            hour = int(ts.hour)
            dow = int(ts.dayofweek)
            month = int(ts.month)
            is_weekend = 1 if dow >= 5 else 0
            temp = temps[idx]
            weather = weather_choices[idx]
            weather_mult = 1.0 + (0.08 if weather == "Rain" else 0.03 if weather == "Cloudy" else 0.0)
            temp_mult = 1.0 + max(0.0, (temp - 30.0) * 0.012) + max(0.0, (18.0 - temp) * 0.01)

            curve = _hourly_curve(hour, is_weekend, st["zone"])
            trend = 1.0 + 0.06 * (idx / len(timestamps))  # mild EV adoption growth
            mean_demand = capacity_kwh * st["base_factor"] * curve * weather_mult * temp_mult * trend

            # Autoregressive smoothness from previous hour
            prev_1h = prev_series[-1] if len(prev_series) >= 1 else mean_demand
            rolling_3h = float(np.mean(prev_series[-3:])) if len(prev_series) >= 1 else mean_demand
            prev_24h = prev_series[-24] if len(prev_series) >= 24 else mean_demand

            demand_kwh = 0.72 * mean_demand + 0.28 * prev_1h + rng.normal(0, max(2.5, mean_demand * 0.09))
            demand_kwh = round(float(np.clip(demand_kwh, 2.0, st["total_slots"] * st["max_kw"] * 0.95)), 2)

            avg_session_kwh = 16.0 if st["max_kw"] >= 90 else 11.0
            sessions = int(np.clip(np.round(demand_kwh / avg_session_kwh + rng.normal(0, 0.35)), 0, st["total_slots"] * 3))

            prev_series.append(demand_kwh)
            records.append(
                {
                    "timestamp": ts.strftime("%Y-%m-%d %H:%M:%S"),
                    "station_id": st["station_id"],
                    "station_name": st["name"],
                    "zone": st["zone"],
                    "zone_code": ZONE_MAP[st["zone"]],
                    "total_slots": st["total_slots"],
                    "max_kw": st["max_kw"],
                    "hour": hour,
                    "day_of_week": dow,
                    "month": month,
                    "is_weekend": is_weekend,
                    "temperature_c": temp,
                    "weather_condition": weather,
                    "weather_code": WEATHER_MAP[weather],
                    "prev_hour_demand_kwh": round(float(prev_1h), 2),
                    "rolling_3h_demand_kwh": round(float(rolling_3h), 2),
                    "prev_day_same_hour_kwh": round(float(prev_24h), 2),
                    "demand_kwh": demand_kwh,
                    "charging_sessions": sessions,
                    "is_simulated": True,
                }
            )

    df = pd.DataFrame(records)
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(DATA_PATH, index=False)
    return df


def _evaluate(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "r2_score": round(r2, 4),
    }


def train_and_evaluate() -> dict:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_dataset(days=120, seed=42)
    df = df.sort_values(["timestamp", "station_id"]).reset_index(drop=True)

    # Chronological 80/20 split to avoid temporal data leakage
    unique_ts = df["timestamp"].unique()
    split_idx = int(len(unique_ts) * 0.8)
    train_ts = set(unique_ts[:split_idx])
    train_df = df[df["timestamp"].isin(train_ts)]
    test_df = df[~df["timestamp"].isin(train_ts)].copy()

    X_train = train_df[FEATURE_COLS]
    y_train_demand = train_df["demand_kwh"].values
    y_train_sessions = train_df["charging_sessions"].values

    X_test = test_df[FEATURE_COLS]
    y_test_demand = test_df["demand_kwh"].values
    y_test_sessions = test_df["charging_sessions"].values

    # 1. XGBoost Regressor
    xgb_demand = XGBRegressor(
        n_estimators=220,
        max_depth=6,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=-1,
    )
    xgb_demand.fit(X_train, y_train_demand)
    xgb_pred_demand = xgb_demand.predict(X_test)
    xgb_metrics = _evaluate(y_test_demand, xgb_pred_demand)

    xgb_sessions = XGBRegressor(
        n_estimators=180,
        max_depth=5,
        learning_rate=0.06,
        subsample=0.85,
        random_state=42,
        n_jobs=-1,
    )
    xgb_sessions.fit(X_train, y_train_sessions)
    xgb_sessions_metrics = _evaluate(y_test_sessions, xgb_sessions.predict(X_test))

    # 2. Random Forest Regressor
    rf_demand = RandomForestRegressor(
        n_estimators=140,
        max_depth=14,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=-1,
    )
    rf_demand.fit(X_train, y_train_demand)
    rf_pred_demand = rf_demand.predict(X_test)
    rf_metrics = _evaluate(y_test_demand, rf_pred_demand)

    rf_sessions = RandomForestRegressor(
        n_estimators=120,
        max_depth=12,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=-1,
    )
    rf_sessions.fit(X_train, y_train_sessions)

    # 3. Ridge Regression Baseline
    ridge_demand = make_pipeline(StandardScaler(), Ridge(alpha=1.0))
    ridge_demand.fit(X_train, y_train_demand)
    ridge_pred_demand = ridge_demand.predict(X_test)
    ridge_metrics = _evaluate(y_test_demand, ridge_pred_demand)

    # Save trained models
    joblib.dump(xgb_demand, MODELS_DIR / "demand_model_xgb.joblib")
    joblib.dump(xgb_sessions, MODELS_DIR / "sessions_model_xgb.joblib")
    joblib.dump(rf_demand, MODELS_DIR / "demand_model_rf.joblib")
    joblib.dump(rf_sessions, MODELS_DIR / "sessions_model_rf.joblib")

    # Feature importance from XGBoost
    importances = [
        {"feature": col, "importance": round(float(imp), 4)}
        for col, imp in sorted(
            zip(FEATURE_COLS, xgb_demand.feature_importances_),
            key=lambda x: x[1],
            reverse=True,
        )
    ]

    # Actual vs Predicted sample (last 48 hours aggregated across city on test set)
    test_df["xgb_pred"] = np.round(xgb_pred_demand, 2)
    test_df["rf_pred"] = np.round(rf_pred_demand, 2)
    city_test = (
        test_df.groupby("timestamp", as_index=False)[["demand_kwh", "xgb_pred", "rf_pred", "charging_sessions"]]
        .sum()
        .tail(48)
    )
    actual_vs_predicted = [
        {
            "timestamp": row["timestamp"][5:16],
            "actual_kwh": round(float(row["demand_kwh"]), 2),
            "xgb_predicted_kwh": round(float(row["xgb_pred"]), 2),
            "rf_predicted_kwh": round(float(row["rf_pred"]), 2),
        }
        for _, row in city_test.iterrows()
    ]

    # Peak & Low hour summary from historical synthetic dataset
    hourly_avg = df.groupby("hour")["demand_kwh"].mean().round(2)
    weekday_hourly = df[df["is_weekend"] == 0].groupby("hour")["demand_kwh"].mean().round(2)
    weekend_hourly = df[df["is_weekend"] == 1].groupby("hour")["demand_kwh"].mean().round(2)

    best_model = "XGBoost Regressor" if xgb_metrics["rmse"] <= rf_metrics["rmse"] else "Random Forest Regressor"

    metadata = {
        "dataset_info": {
            "source": "Synthetic Demonstration Dataset (ml/data/synthetic_ev_charging_demand.csv)",
            "is_simulated": True,
            "disclaimer": "Trained on a synthetic smart-city demonstration dataset simulating 120 days of hourly EV charging demand across 10 urban stations. Metrics below are genuinely computed on the chronological 20% held-out test split.",
            "total_rows": int(len(df)),
            "train_rows": int(len(train_df)),
            "test_rows": int(len(test_df)),
            "date_range": f"{df['timestamp'].min()} to {df['timestamp'].max()}",
        },
        "best_model": best_model,
        "models_comparison": [
            {
                "model": "XGBoost Regressor",
                "target": "Charging Demand (kWh)",
                **xgb_metrics,
                "sessions_r2": xgb_sessions_metrics["r2_score"],
            },
            {
                "model": "Random Forest Regressor",
                "target": "Charging Demand (kWh)",
                **rf_metrics,
            },
            {
                "model": "Ridge Regression (Linear Baseline)",
                "target": "Charging Demand (kWh)",
                **ridge_metrics,
            },
        ],
        "feature_importances": importances,
        "actual_vs_predicted_test": actual_vs_predicted,
        "hourly_profile": {
            "hours": list(range(24)),
            "all_days_avg_kwh": [float(hourly_avg.get(h, 0)) for h in range(24)],
            "weekday_avg_kwh": [float(weekday_hourly.get(h, 0)) for h in range(24)],
            "weekend_avg_kwh": [float(weekend_hourly.get(h, 0)) for h in range(24)],
        },
        "trained_at": datetime.now().isoformat(),
    }

    with open(MODELS_DIR / "feature_metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    return metadata


if __name__ == "__main__":
    result = train_and_evaluate()
    print("Training complete! Best model:", result["best_model"])
    for m in result["models_comparison"]:
        print(f" - {m['model']}: MAE={m['mae']}, RMSE={m['rmse']}, R2={m['r2_score']}")
