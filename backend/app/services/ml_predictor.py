import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from ..config import PROJECT_ROOT
from ..models import ChargingStation, PredictionResult

ML_DIR = PROJECT_ROOT / "ml"
MODELS_DIR = ML_DIR / "models"
DATA_PATH = ML_DIR / "data" / "synthetic_ev_charging_demand.csv"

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


class DemandPredictorService:
    def __init__(self) -> None:
        self._loaded = False
        self.xgb_demand = None
        self.xgb_sessions = None
        self.rf_demand = None
        self.rf_sessions = None
        self.metadata: Dict[str, Any] = {}
        self.history_df: Optional[pd.DataFrame] = None

    def ensure_loaded(self) -> None:
        if self._loaded:
            return
        if not (MODELS_DIR / "demand_model_xgb.joblib").exists():
            from ml.train_models import train_and_evaluate
            train_and_evaluate()

        self.xgb_demand = joblib.load(MODELS_DIR / "demand_model_xgb.joblib")
        self.xgb_sessions = joblib.load(MODELS_DIR / "sessions_model_xgb.joblib")
        self.rf_demand = joblib.load(MODELS_DIR / "demand_model_rf.joblib")
        self.rf_sessions = joblib.load(MODELS_DIR / "sessions_model_rf.joblib")
        for mdl in (self.xgb_demand, self.xgb_sessions, self.rf_demand, self.rf_sessions):
            if hasattr(mdl, "n_jobs"):
                mdl.n_jobs = 1
        with open(MODELS_DIR / "feature_metadata.json", "r", encoding="utf-8") as f:
            self.metadata = json.load(f)
        if DATA_PATH.exists():
            self.history_df = pd.read_csv(DATA_PATH)
        self._loaded = True

    def _station_meta(self, station_id: int, db: Optional[Session] = None) -> Dict[str, Any]:
        # Try matching historical station metadata first, otherwise derive from DB station
        if self.history_df is not None:
            sub = self.history_df[self.history_df["station_id"] == station_id]
            if not sub.empty:
                last_24 = sub.tail(24)
                return {
                    "station_id": int(station_id),
                    "station_name": str(last_24.iloc[-1]["station_name"]),
                    "zone_code": int(last_24.iloc[-1]["zone_code"]),
                    "total_slots": int(last_24.iloc[-1]["total_slots"]),
                    "max_kw": int(last_24.iloc[-1]["max_kw"]),
                    "recent_24h": last_24["demand_kwh"].tolist(),
                }
        if db is not None:
            st = db.query(ChargingStation).filter(ChargingStation.id == station_id).first()
            if st:
                base = float(st.total_slots * min(st.charging_speed_kw, 120) * 0.25)
                return {
                    "station_id": st.id,
                    "station_name": st.name,
                    "zone_code": 2,
                    "total_slots": st.total_slots,
                    "max_kw": st.charging_speed_kw,
                    "recent_24h": [base] * 24,
                }
        return {
            "station_id": station_id,
            "station_name": f"Station #{station_id}",
            "zone_code": 2,
            "total_slots": 4,
            "max_kw": 60,
            "recent_24h": [40.0] * 24,
        }

    def predict_horizon(
        self,
        db: Session,
        horizon: str = "next_24h",
        station_id: Optional[int] = None,
        model_type: str = "xgboost",
        temperature_c: float = 29.0,
        weather_condition: str = "Clear",
        save_to_db: bool = False,
    ) -> Dict[str, Any]:
        self.ensure_loaded()

        hours_map = {"next_1h": 1, "next_6h": 6, "next_24h": 24, "next_7d": 168}
        steps = hours_map.get(horizon, 24)
        weather_code = WEATHER_MAP.get(weather_condition, 0)

        demand_model = self.rf_demand if model_type == "random_forest" else self.xgb_demand
        sessions_model = self.rf_sessions if model_type == "random_forest" else self.xgb_sessions
        model_label = "Random Forest Regressor" if model_type == "random_forest" else "XGBoost Regressor"

        all_stations = db.query(ChargingStation).all()
        target_station_ids = [station_id] if station_id else [s.id for s in all_stations]
        if not target_station_ids:
            target_station_ids = [1]

        now = datetime.now().replace(minute=0, second=0, microsecond=0)

        # Track recursive autoregressive state per station
        station_states: Dict[int, Dict[str, Any]] = {}
        for sid in target_station_ids:
            meta = self._station_meta(sid, db=db)
            station_states[sid] = {
                **meta,
                "series": list(meta["recent_24h"]),
                "total_kwh": 0.0,
                "total_sessions": 0,
            }

        hourly_series: List[Dict[str, Any]] = []
        for step in range(1, steps + 1):
            ts = now + timedelta(hours=step)
            hour = ts.hour
            dow = ts.weekday()
            month = ts.month
            is_weekend = 1 if dow >= 5 else 0

            # Mild diurnal temperature variation around user's selected temperature
            step_temp = round(float(temperature_c + 2.5 * np.sin(2 * np.pi * (hour - 10) / 24.0)), 1)

            rows = []
            sids_order = []
            for sid, state in station_states.items():
                series = state["series"]
                prev_1h = series[-1] if series else 40.0
                rolling_3h = float(np.mean(series[-3:])) if series else 40.0
                prev_24h = series[-24] if len(series) >= 24 else prev_1h
                rows.append(
                    {
                        "station_id": min(sid, 10),
                        "zone_code": state["zone_code"],
                        "total_slots": state["total_slots"],
                        "max_kw": state["max_kw"],
                        "hour": hour,
                        "day_of_week": dow,
                        "month": month,
                        "is_weekend": is_weekend,
                        "temperature_c": step_temp,
                        "weather_code": weather_code,
                        "prev_hour_demand_kwh": round(float(prev_1h), 2),
                        "rolling_3h_demand_kwh": round(float(rolling_3h), 2),
                        "prev_day_same_hour_kwh": round(float(prev_24h), 2),
                    }
                )
                sids_order.append(sid)

            X_step = pd.DataFrame(rows)[FEATURE_COLS]
            preds_kwh = np.maximum(1.5, demand_model.predict(X_step))
            preds_sess = np.maximum(0, np.round(sessions_model.predict(X_step))).astype(int)

            step_total_kwh = 0.0
            step_total_sess = 0
            for idx, sid in enumerate(sids_order):
                val_kwh = float(preds_kwh[idx])
                val_sess = int(preds_sess[idx])
                station_states[sid]["series"].append(val_kwh)
                station_states[sid]["total_kwh"] += val_kwh
                station_states[sid]["total_sessions"] += val_sess
                step_total_kwh += val_kwh
                step_total_sess += val_sess

            hourly_series.append(
                {
                    "timestamp": ts.strftime("%Y-%m-%d %H:%M"),
                    "label": ts.strftime("%a %H:%M") if horizon == "next_7d" else ts.strftime("%H:%M"),
                    "date": ts.strftime("%Y-%m-%d"),
                    "hour": hour,
                    "predicted_demand_kwh": round(step_total_kwh, 2),
                    "predicted_sessions": int(step_total_sess),
                    "confidence_lower": round(step_total_kwh * 0.90, 2),
                    "confidence_upper": round(step_total_kwh * 1.10, 2),
                }
            )

        # Daily breakdown (especially useful for 7d, also clean for 24h)
        daily_map: Dict[str, Dict[str, Any]] = {}
        for pt in hourly_series:
            d = pt["date"]
            if d not in daily_map:
                daily_map[d] = {"date": d, "demand_kwh": 0.0, "sessions": 0, "peak_kwh": 0.0, "peak_hour": ""}
            daily_map[d]["demand_kwh"] += pt["predicted_demand_kwh"]
            daily_map[d]["sessions"] += pt["predicted_sessions"]
            if pt["predicted_demand_kwh"] >= daily_map[d]["peak_kwh"]:
                daily_map[d]["peak_kwh"] = pt["predicted_demand_kwh"]
                daily_map[d]["peak_hour"] = f"{pt['hour']:02d}:00"
        daily_breakdown = [
            {
                "date": v["date"],
                "predicted_demand_kwh": round(v["demand_kwh"], 2),
                "predicted_sessions": v["sessions"],
                "peak_hour": v["peak_hour"],
            }
            for v in daily_map.values()
        ]

        # Station-wise demand for the chosen horizon
        station_wise = sorted(
            [
                {
                    "station_id": sid,
                    "station_name": st["station_name"],
                    "predicted_demand_kwh": round(st["total_kwh"], 2),
                    "predicted_sessions": st["total_sessions"],
                    "capacity_slots": st["total_slots"],
                }
                for sid, st in station_states.items()
            ],
            key=lambda x: x["predicted_demand_kwh"],
            reverse=True,
        )

        # Peak and low demand hours within horizon
        sorted_by_demand = sorted(hourly_series, key=lambda x: x["predicted_demand_kwh"], reverse=True)
        peak_point = sorted_by_demand[0]
        low_point = sorted_by_demand[-1]

        total_demand = round(sum(p["predicted_demand_kwh"] for p in hourly_series), 2)
        total_sessions = sum(p["predicted_sessions"] for p in hourly_series)
        avg_hourly_kwh = round(total_demand / len(hourly_series), 2)

        if save_to_db:
            # Persist top summary forecast points into prediction_results table
            for pt in hourly_series[:24]:
                db.add(
                    PredictionResult(
                        station_id=station_id,
                        model_name=model_label,
                        horizon=horizon,
                        target_timestamp=pt["timestamp"],
                        predicted_demand_kwh=pt["predicted_demand_kwh"],
                        predicted_sessions=pt["predicted_sessions"],
                        confidence_lower=pt["confidence_lower"],
                        confidence_upper=pt["confidence_upper"],
                        is_simulated=True,
                    )
                )
            db.commit()

        # Chart series: if 7d, return daily + sampled 6-hour points so charts stay crisp
        chart_series = hourly_series
        if horizon == "next_7d":
            chart_series = hourly_series[::3]

        return {
            "horizon": horizon,
            "model_used": model_label,
            "station_id": station_id,
            "weather_condition": weather_condition,
            "temperature_c": temperature_c,
            "is_simulated": True,
            "simulation_notice": self.metadata.get("dataset_info", {}).get("disclaimer", ""),
            "summary": {
                "total_expected_demand_kwh": total_demand,
                "avg_hourly_demand_kwh": avg_hourly_kwh,
                "expected_charging_sessions": total_sessions,
                "peak_timestamp": peak_point["timestamp"],
                "peak_demand_kwh": peak_point["predicted_demand_kwh"],
                "low_timestamp": low_point["timestamp"],
                "low_demand_kwh": low_point["predicted_demand_kwh"],
                "recommended_chargers_needed": int(np.ceil(peak_point["predicted_demand_kwh"] / 45.0)),
            },
            "hourly_forecast": chart_series,
            "daily_forecast": daily_breakdown,
            "station_wise_demand": station_wise,
            "model_metrics": self.metadata.get("models_comparison", []),
            "feature_importances": self.metadata.get("feature_importances", []),
            "actual_vs_predicted": self.metadata.get("actual_vs_predicted_test", []),
        }

    def get_peak_hour_analysis(self, db: Session) -> Dict[str, Any]:
        self.ensure_loaded()
        profile = self.metadata.get("hourly_profile", {})
        hours = profile.get("hours", list(range(24)))
        all_avg = profile.get("all_days_avg_kwh", [0] * 24)
        weekday_avg = profile.get("weekday_avg_kwh", [0] * 24)
        weekend_avg = profile.get("weekend_avg_kwh", [0] * 24)

        hour_pairs = [{"hour": h, "label": f"{h:02d}:00", "avg_kwh": all_avg[h]} for h in range(24)]
        busiest = sorted(hour_pairs, key=lambda x: x["avg_kwh"], reverse=True)[:5]
        least_busy = sorted(hour_pairs, key=lambda x: x["avg_kwh"])[:5]

        # Run next_24h forecast for future peak-hour predictions
        future_24h = self.predict_horizon(db=db, horizon="next_24h", save_to_db=False)
        future_peaks = sorted(
            future_24h["hourly_forecast"], key=lambda x: x["predicted_demand_kwh"], reverse=True
        )[:4]

        recommendations = [
            "High charging demand is expected between 6 PM and 9 PM.",
            "Consider charging your vehicle during low-demand hours (12 AM – 5 AM or 2 PM – 4 PM) for faster bay availability.",
            "Weekday demand surges around IT corridors (Whitefield & Electronic City) between 9 AM – 11 AM and 6 PM – 8 PM.",
            "Weekend demand shifts toward central commercial hubs (MG Road & Indiranagar) from 1 PM to 8 PM.",
        ]

        return {
            "is_simulated": True,
            "dataset_note": "Derived from the 120-day synthetic smart-city EV charging dataset and XGBoost 24-hour forecast.",
            "hours_labels": [f"{h:02d}:00" for h in hours],
            "all_days_avg_kwh": all_avg,
            "weekday_avg_kwh": weekday_avg,
            "weekend_avg_kwh": weekend_avg,
            "busiest_hours": busiest,
            "least_busy_hours": least_busy,
            "future_peak_predictions": future_peaks,
            "recommendations": recommendations,
        }


predictor_service = DemandPredictorService()
