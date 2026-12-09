import json
from datetime import datetime

from fastapi import APIRouter, File, HTTPException, Response, UploadFile

from app.database import db_session
from app.schemas import PredictionRequest
from app.services.crowd_math import compute_crowd_prediction
from app.services.csv_utils import parse_crowd_csv, rows_to_csv

router = APIRouter(prefix="/api/predictions", tags=["Module 1: Crowd-Flow Prediction"])


@router.post("/run")
def run_prediction(payload: PredictionRequest):
    try:
        result = compute_crowd_prediction(
            observed_arrivals=payload.observed_arrivals,
            interval_minutes=payload.interval_minutes,
            num_intervals=payload.num_intervals,
            venue_capacity=payload.venue_capacity,
            time_labels=payload.time_labels,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    result["event_name"] = payload.event_name
    result["venue_name"] = payload.venue_name
    result["event_date"] = payload.event_date
    result["event_id"] = payload.event_id

    if payload.save_history:
        now = datetime.utcnow().isoformat() + "Z"
        with db_session() as conn:
            cur = conn.execute(
                """
                INSERT INTO prediction_history (
                    event_id, event_name, venue_name, event_date, interval_minutes,
                    num_intervals, venue_capacity, total_arrivals, lambda_per_interval,
                    lambda_per_minute, predicted_peak_arrivals, results_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.event_id,
                    payload.event_name,
                    payload.venue_name,
                    payload.event_date,
                    payload.interval_minutes,
                    result["num_intervals"],
                    payload.venue_capacity,
                    result["total_observed_arrivals"],
                    result["lambda_per_interval"],
                    result["lambda_per_minute"],
                    result["predicted_peak_crowd"],
                    json.dumps(result),
                    now,
                ),
            )
            result["prediction_id"] = cur.lastrowid
            result["created_at"] = now

    return result


@router.post("/parse-csv")
async def parse_prediction_csv(file: UploadFile = File(...)):
    raw = await file.read()
    try:
        rows = parse_crowd_csv(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "row_count": len(rows),
        "observed_arrivals": [r["arrivals"] for r in rows],
        "time_labels": [r["time_label"] for r in rows],
        "departures": [r["departures"] for r in rows],
        "rows": rows,
    }


@router.get("/history")
def get_prediction_history(limit: int = 20):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, event_id, event_name, venue_name, event_date, interval_minutes,
                   num_intervals, venue_capacity, total_arrivals, lambda_per_interval,
                   lambda_per_minute, predicted_peak_arrivals, created_at
            FROM prediction_history
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.get("/{prediction_id}")
def get_prediction_by_id(prediction_id: int):
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM prediction_history WHERE id = ?", (prediction_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Prediction record not found.")
        data = json.loads(row["results_json"])
        data["prediction_id"] = row["id"]
        data["created_at"] = row["created_at"]
        return data


@router.get("/{prediction_id}/csv")
def export_prediction_csv(prediction_id: int):
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM prediction_history WHERE id = ?", (prediction_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Prediction record not found.")
        data = json.loads(row["results_json"])

    headers = [
        "interval_index",
        "time_label",
        "observed_arrivals",
        "predicted_poisson_homogeneous",
        "predicted_adaptive_poisson",
        "ci_lower_95",
        "ci_upper_95",
        "pmf_at_observed",
        "prob_exceed_capacity",
        "residual",
        "is_forecast",
    ]
    rows = [
        [
            r["interval_index"],
            r["time_label"],
            r["observed_arrivals"] if r["observed_arrivals"] is not None else "",
            r["predicted_poisson"],
            r["predicted_adaptive"],
            r["ci_lower_95"],
            r["ci_upper_95"],
            r["pmf_at_observed"] if r["pmf_at_observed"] is not None else "",
            r["prob_exceed_capacity"],
            r["residual"] if r["residual"] is not None else "",
            r["is_forecast"],
        ]
        for r in data["interval_predictions"]
    ]
    csv_text = rows_to_csv(headers, rows)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="prediction_{prediction_id}.csv"'},
    )
