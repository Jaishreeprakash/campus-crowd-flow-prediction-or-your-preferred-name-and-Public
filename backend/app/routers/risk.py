import json
from datetime import datetime

from fastapi import APIRouter, HTTPException

from app.database import db_session
from app.schemas import RiskAssessmentRequest
from app.services.crowd_math import compute_congestion_risk

router = APIRouter(prefix="/api/risk", tags=["Module 2: Congestion-Risk Assessment"])


def _get_risk_thresholds() -> tuple[float, float]:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT key, value FROM app_settings WHERE key IN ('low_risk_max', 'moderate_risk_max')"
        ).fetchall()
        s = {r["key"]: float(r["value"]) for r in rows}
        return s.get("low_risk_max", 30.0), s.get("moderate_risk_max", 60.0)


@router.post("/assess")
def assess_congestion_risk(payload: RiskAssessmentRequest):
    low_max, mod_max = _get_risk_thresholds()
    try:
        result = compute_congestion_risk(
            capacity_ct=payload.capacity_ct,
            current_occupancy=payload.current_occupancy,
            lambda_per_minute=payload.lambda_per_minute,
            mu_per_minute=payload.mu_per_minute,
            interval_minutes=payload.interval_minutes,
            target_time_t_minutes=payload.target_time_t_minutes,
            historical_arrivals=payload.historical_arrivals,
            historical_departures=payload.historical_departures,
            horizon_intervals=payload.horizon_intervals,
            low_risk_max=low_max,
            moderate_risk_max=mod_max,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    result["event_id"] = payload.event_id
    result["event_name"] = payload.event_name

    if payload.save_history:
        now = datetime.utcnow().isoformat() + "Z"
        with db_session() as conn:
            cur = conn.execute(
                """
                INSERT INTO risk_assessments (
                    event_id, event_name, threshold_ct, current_occupancy,
                    lambda_per_minute, mu_per_minute, interval_minutes,
                    exceedance_prob, occupancy_exceedance_prob,
                    expected_inter_arrival_min, predicted_occupancy,
                    expected_peak_crowd, risk_percentage, risk_level,
                    results_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.event_id,
                    payload.event_name,
                    payload.capacity_ct,
                    payload.current_occupancy,
                    payload.lambda_per_minute,
                    payload.mu_per_minute,
                    payload.interval_minutes,
                    result["arrival_exceedance_prob"],
                    result["occupancy_exceedance_prob"],
                    result["expected_inter_arrival_min"],
                    result["predicted_occupancy"],
                    result["expected_peak_crowd"],
                    result["risk_percentage"],
                    result["risk_level"],
                    json.dumps(result),
                    now,
                ),
            )
            result["assessment_id"] = cur.lastrowid
            result["created_at"] = now

    return result


@router.get("/history")
def get_risk_history(limit: int = 20):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, event_id, event_name, threshold_ct, current_occupancy,
                   lambda_per_minute, mu_per_minute, interval_minutes,
                   exceedance_prob, occupancy_exceedance_prob,
                   expected_inter_arrival_min, predicted_occupancy,
                   expected_peak_crowd, risk_percentage, risk_level, created_at
            FROM risk_assessments
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
