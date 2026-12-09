import json
from datetime import datetime

from fastapi import APIRouter, HTTPException

from app.database import db_session
from app.schemas import ComparativeRequest
from app.services.crowd_math import compute_comparative_analysis

router = APIRouter(prefix="/api/comparative", tags=["Module 3: Comparative Analysis"])


@router.post("/analyze")
def run_comparative_analysis(payload: ComparativeRequest):
    try:
        result = compute_comparative_analysis(
            observed_arrivals=payload.observed_arrivals,
            interval_minutes=payload.interval_minutes,
            significance_alpha=payload.significance_alpha,
            conventional_estimates=payload.conventional_estimates,
            time_labels=payload.time_labels,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    result["event_id"] = payload.event_id
    result["dataset_name"] = payload.dataset_name

    if payload.save_history:
        now = datetime.utcnow().isoformat() + "Z"
        with db_session() as conn:
            cur = conn.execute(
                """
                INSERT INTO comparative_analyses (
                    event_id, dataset_name, significance_alpha,
                    conventional_mae, conventional_rmse,
                    probabilistic_mae, probabilistic_rmse,
                    chi2_stat, chi2_pvalue, ks_stat, ks_pvalue,
                    winner, results_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.event_id,
                    payload.dataset_name,
                    payload.significance_alpha,
                    result["conventional"]["mae"],
                    result["conventional"]["rmse"],
                    result["probabilistic"]["mae"],
                    result["probabilistic"]["rmse"],
                    result["chi_square"]["statistic"],
                    result["chi_square"]["p_value"],
                    result["kolmogorov_smirnov"]["statistic"],
                    result["kolmogorov_smirnov"]["p_value"],
                    result["winner"],
                    json.dumps(result),
                    now,
                ),
            )
            result["analysis_id"] = cur.lastrowid
            result["created_at"] = now

    return result


@router.get("/history")
def get_comparative_history(limit: int = 20):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, event_id, dataset_name, significance_alpha,
                   conventional_mae, conventional_rmse,
                   probabilistic_mae, probabilistic_rmse,
                   chi2_stat, chi2_pvalue, ks_stat, ks_pvalue,
                   winner, created_at
            FROM comparative_analyses
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
