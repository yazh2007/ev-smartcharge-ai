from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import PredictionResult
from ..services.ml_predictor import predictor_service

router = APIRouter(prefix="/api/predictions", tags=["ML Predictive Analytics"])


@router.get("/forecast")
def get_demand_forecast(
    horizon: str = Query("next_24h", pattern="^(next_1h|next_6h|next_24h|next_7d)$"),
    station_id: Optional[int] = Query(None),
    model_type: str = Query("xgboost", pattern="^(xgboost|random_forest)$"),
    temperature_c: float = Query(29.0, ge=-10, le=55),
    weather_condition: str = Query("Clear", pattern="^(Clear|Cloudy|Rain)$"),
    save: bool = Query(False),
    db: Session = Depends(get_db),
):
    return predictor_service.predict_horizon(
        db=db,
        horizon=horizon,
        station_id=station_id,
        model_type=model_type,
        temperature_c=temperature_c,
        weather_condition=weather_condition,
        save_to_db=save,
    )


@router.get("/metrics")
def get_model_metrics():
    predictor_service.ensure_loaded()
    return {
        "dataset_info": predictor_service.metadata.get("dataset_info", {}),
        "best_model": predictor_service.metadata.get("best_model", "XGBoost Regressor"),
        "models_comparison": predictor_service.metadata.get("models_comparison", []),
        "feature_importances": predictor_service.metadata.get("feature_importances", []),
        "actual_vs_predicted": predictor_service.metadata.get("actual_vs_predicted_test", []),
        "trained_at": predictor_service.metadata.get("trained_at"),
    }


@router.get("/peak-hours")
def get_peak_hours(db: Session = Depends(get_db)):
    return predictor_service.get_peak_hour_analysis(db=db)


@router.get("/history")
def get_saved_predictions(limit: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    rows = (
        db.query(PredictionResult)
        .order_by(PredictionResult.created_at.desc(), PredictionResult.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "station_id": r.station_id,
            "model_name": r.model_name,
            "horizon": r.horizon,
            "target_timestamp": r.target_timestamp,
            "predicted_demand_kwh": r.predicted_demand_kwh,
            "predicted_sessions": r.predicted_sessions,
            "confidence_lower": r.confidence_lower,
            "confidence_upper": r.confidence_upper,
            "is_simulated": r.is_simulated,
            "created_at": r.created_at,
        }
        for r in rows
    ]
