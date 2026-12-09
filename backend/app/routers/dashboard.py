from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query

from app.database import db_session
from app.services.crowd_math import classify_risk, compute_congestion_risk, compute_crowd_prediction

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])

FLOW_STAGES = [
    "Arrival",
    "Entry",
    "Movement",
    "Peak Congestion",
    "Dissipation",
    "Cleared",
]


@router.get("/summary")
def get_dashboard_summary(event_id: Optional[int] = Query(default=None)):
    with db_session() as conn:
        settings_rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
        settings = {r["key"]: r["value"] for r in settings_rows}
        low_max = float(settings.get("low_risk_max", 30))
        mod_max = float(settings.get("moderate_risk_max", 60))

        events = conn.execute(
            """
            SELECT e.*, COUNT(r.id) AS record_count, COALESCE(SUM(r.arrivals), 0) AS total_arrivals
            FROM events e
            LEFT JOIN crowd_records r ON r.event_id = e.id
            GROUP BY e.id
            ORDER BY e.is_demo ASC, e.id DESC
            """
        ).fetchall()
        events_list = [dict(e) for e in events]

        if not events_list:
            return {
                "has_data": False,
                "events": [],
                "selected_event": None,
            }

        selected = None
        if event_id is not None:
            selected = next((e for e in events_list if e["id"] == event_id), None)
            if not selected:
                raise HTTPException(status_code=404, detail="Event not found.")
        else:
            # Prefer an event that has crowd records
            selected = next((e for e in events_list if e["record_count"] > 0), events_list[0])

        records = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM crowd_records WHERE event_id = ? ORDER BY interval_index ASC, id ASC",
                (selected["id"],),
            ).fetchall()
        ]

        recent_predictions = [
            dict(r)
            for r in conn.execute(
                "SELECT id, event_name, venue_name, lambda_per_minute, predicted_peak_arrivals, created_at FROM prediction_history ORDER BY id DESC LIMIT 5"
            ).fetchall()
        ]
        recent_risks = [
            dict(r)
            for r in conn.execute(
                "SELECT id, event_name, risk_percentage, risk_level, threshold_ct, created_at FROM risk_assessments ORDER BY id DESC LIMIT 5"
            ).fetchall()
        ]

    if not records:
        return {
            "has_data": False,
            "events": events_list,
            "selected_event": selected,
            "recent_predictions": recent_predictions,
            "recent_risks": recent_risks,
        }

    arrivals = [r["arrivals"] for r in records]
    departures = [r["departures"] for r in records]
    occupancies = [r["occupancy"] for r in records]
    labels = [r["time_label"] for r in records]
    interval_min = float(selected["interval_minutes"])
    capacity = int(selected["capacity"])

    pred = compute_crowd_prediction(
        observed_arrivals=arrivals,
        interval_minutes=interval_min,
        num_intervals=len(arrivals),
        venue_capacity=capacity,
        time_labels=labels,
    )

    latest_occ = occupancies[-1]
    peak_occ = max(occupancies)
    avg_dep_per_min = (sum(departures) / len(departures)) / interval_min if departures else 0.0

    # Risk computed on current latest occupancy and observed rates
    risk = compute_congestion_risk(
        capacity_ct=capacity,
        current_occupancy=latest_occ,
        lambda_per_minute=pred["lambda_per_minute"],
        mu_per_minute=avg_dep_per_min,
        interval_minutes=interval_min,
        historical_arrivals=arrivals,
        historical_departures=departures,
        horizon_intervals=6,
        low_risk_max=low_max,
        moderate_risk_max=mod_max,
    )

    # Build combined interval series for dashboard charts
    pred_map = {r["interval_index"]: r for r in pred["interval_predictions"]}
    time_series: List[Dict[str, Any]] = []
    high_risk_alerts: List[Dict[str, Any]] = []

    for rec in records:
        idx = rec["interval_index"]
        pr = pred_map.get(idx, {})
        occ_val = rec["occupancy"]
        util_ratio = min(1.0, occ_val / capacity)
        # Per-interval historical congestion risk %
        arr_prob = pr.get("prob_exceed_capacity", 0.0)
        interval_risk = min(100.0, round(100.0 * (0.65 * util_ratio + 0.35 * (1.0 if occ_val >= capacity else arr_prob)), 2))
        cls = classify_risk(interval_risk, low_max, mod_max)

        row = {
            "interval_index": idx,
            "time_label": rec["time_label"],
            "observed_arrivals": rec["arrivals"],
            "predicted_poisson": pr.get("predicted_poisson", pred["lambda_per_interval"]),
            "predicted_adaptive": pr.get("predicted_adaptive", pred["lambda_per_interval"]),
            "departures": rec["departures"],
            "occupancy": occ_val,
            "capacity": capacity,
            "risk_percentage": interval_risk,
            "risk_level": cls["level"],
            "risk_color": cls["color"],
            "phase": rec.get("phase") or "Movement",
        }
        time_series.append(row)

        if interval_risk > mod_max or occ_val >= 0.85 * capacity:
            high_risk_alerts.append(
                {
                    "time_label": rec["time_label"],
                    "occupancy": occ_val,
                    "capacity": capacity,
                    "arrivals": rec["arrivals"],
                    "risk_percentage": interval_risk,
                    "risk_level": cls["level"],
                    "reason": (
                        f"Occupancy ({occ_val}) exceeded capacity ({capacity})"
                        if occ_val > capacity
                        else f"High congestion risk ({interval_risk}%) during {row['phase']}"
                    ),
                }
            )

    # Also compute overall event peak risk using peak observed occupancy for accurate event risk card
    peak_risk_info = compute_congestion_risk(
        capacity_ct=capacity,
        current_occupancy=peak_occ,
        lambda_per_minute=pred["lambda_per_minute"],
        mu_per_minute=avg_dep_per_min,
        interval_minutes=interval_min,
        horizon_intervals=4,
        low_risk_max=low_max,
        moderate_risk_max=mod_max,
    )

    # Flow cycle summary across the 6 canonical stages
    latest_phase = records[-1].get("phase") or (
        "Cleared" if latest_occ < 0.1 * capacity and len(records) > 3 else "Peak Congestion" if latest_occ >= 0.75 * capacity else "Movement"
    )
    flow_cycle = []
    for stage in FLOW_STAGES:
        stage_recs = [r for r in time_series if (r["phase"] or "").lower() == stage.lower()]
        flow_cycle.append(
            {
                "stage": stage,
                "active": stage.lower() == latest_phase.lower(),
                "interval_count": len(stage_recs),
                "avg_arrivals": round(sum(r["observed_arrivals"] for r in stage_recs) / len(stage_recs), 1) if stage_recs else 0,
                "peak_occupancy": max((r["occupancy"] for r in stage_recs), default=0),
            }
        )

    current_status_cls = classify_risk(risk["risk_percentage"], low_max, mod_max)

    return {
        "has_data": True,
        "is_demo": bool(selected["is_demo"]),
        "events": events_list,
        "selected_event": selected,
        "kpis": {
            "total_crowd_count": pred["total_observed_arrivals"],
            "avg_arrival_rate_per_min": pred["lambda_per_minute"],
            "avg_arrival_rate_per_interval": pred["lambda_per_interval"],
            "predicted_peak_crowd": pred["predicted_peak_crowd"],
            "peak_observed_occupancy": peak_occ,
            "current_occupancy": latest_occ,
            "congestion_risk_pct": risk["risk_percentage"],
            "congestion_risk_level": current_status_cls["level"],
            "congestion_risk_color": current_status_cls["color"],
            "peak_event_risk_pct": peak_risk_info["risk_percentage"],
            "peak_event_risk_level": peak_risk_info["risk_level"],
        },
        "current_status": {
            "latest_time_label": records[-1]["time_label"],
            "latest_arrivals": records[-1]["arrivals"],
            "latest_departures": records[-1]["departures"],
            "latest_occupancy": latest_occ,
            "capacity": capacity,
            "utilization_pct": round((latest_occ / capacity) * 100.0, 1),
            "risk_level": current_status_cls["level"],
            "risk_color": current_status_cls["color"],
            "recommended_action": risk["recommended_action"],
            "latest_phase": latest_phase,
        },
        "time_series": time_series,
        "flow_cycle": flow_cycle,
        "high_risk_alerts": high_risk_alerts[:8],
        "recent_predictions": recent_predictions,
        "recent_risks": recent_risks,
    }
