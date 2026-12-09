from fastapi import APIRouter, HTTPException, Response

from app.database import db_session
from app.services.crowd_math import (
    compute_comparative_analysis,
    compute_congestion_risk,
    compute_crowd_prediction,
)
from app.services.csv_utils import rows_to_csv
from app.services.pdf_report import generate_event_pdf_report

router = APIRouter(prefix="/api/reports", tags=["Reports & Analytics"])


def _build_event_report_payload(event_id: int) -> dict:
    with db_session() as conn:
        ev = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Event not found.")
        records = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM crowd_records WHERE event_id = ? ORDER BY interval_index ASC, id ASC",
                (event_id,),
            ).fetchall()
        ]
        settings_rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
        settings = {r["key"]: r["value"] for r in settings_rows}

    if len(records) < 3:
        raise HTTPException(
            status_code=400,
            detail="Selected event needs at least 3 crowd interval records to generate an analytical report.",
        )

    ev_dict = dict(ev)
    arrivals = [r["arrivals"] for r in records]
    departures = [r["departures"] for r in records]
    occupancies = [r["occupancy"] for r in records]
    labels = [r["time_label"] for r in records]
    interval_min = float(ev_dict["interval_minutes"])
    capacity = int(ev_dict["capacity"])
    alpha = float(settings.get("significance_alpha", 0.05))
    low_max = float(settings.get("low_risk_max", 30))
    mod_max = float(settings.get("moderate_risk_max", 60))

    prediction = compute_crowd_prediction(
        observed_arrivals=arrivals,
        interval_minutes=interval_min,
        num_intervals=len(arrivals),
        venue_capacity=capacity,
        time_labels=labels,
    )

    peak_occ = max(occupancies)
    avg_dep_min = (sum(departures) / len(departures)) / interval_min
    risk = compute_congestion_risk(
        capacity_ct=capacity,
        current_occupancy=peak_occ,
        lambda_per_minute=prediction["lambda_per_minute"],
        mu_per_minute=avg_dep_min,
        interval_minutes=interval_min,
        historical_arrivals=arrivals,
        historical_departures=departures,
        horizon_intervals=6,
        low_risk_max=low_max,
        moderate_risk_max=mod_max,
    )

    comparative = compute_comparative_analysis(
        observed_arrivals=arrivals,
        interval_minutes=interval_min,
        significance_alpha=alpha,
        time_labels=labels,
    )

    return {
        "event": ev_dict,
        "records": records,
        "peak_occupancy": peak_occ,
        "latest_occupancy": occupancies[-1],
        "prediction": prediction,
        "risk": risk,
        "comparative": comparative,
    }


@router.get("/event/{event_id}")
def get_event_report(event_id: int):
    return _build_event_report_payload(event_id)


@router.get("/event/{event_id}/pdf")
def download_event_pdf(event_id: int):
    payload = _build_event_report_payload(event_id)
    pdf_bytes = generate_event_pdf_report(payload)
    safe_name = f"campus_crowd_report_event_{event_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@router.get("/event/{event_id}/csv")
def download_event_report_csv(event_id: int):
    payload = _build_event_report_payload(event_id)
    pred_map = {r["interval_index"]: r for r in payload["prediction"]["interval_predictions"]}
    comp_map = {r["interval_index"]: r for r in payload["comparative"]["comparison_series"]}

    headers = [
        "interval_index",
        "time_label",
        "observed_arrivals",
        "departures",
        "occupancy",
        "phase",
        "poisson_expected",
        "adaptive_poisson_pred",
        "conventional_pred",
        "ci_lower_95",
        "ci_upper_95",
    ]
    rows = []
    for rec in payload["records"]:
        idx = rec["interval_index"]
        pr = pred_map.get(idx, {})
        cr = comp_map.get(idx, {})
        rows.append(
            [
                idx,
                rec["time_label"],
                rec["arrivals"],
                rec["departures"],
                rec["occupancy"],
                rec["phase"],
                pr.get("predicted_poisson", ""),
                pr.get("predicted_adaptive", ""),
                cr.get("conventional_pred", ""),
                pr.get("ci_lower_95", ""),
                pr.get("ci_upper_95", ""),
            ]
        )

    csv_text = rows_to_csv(headers, rows)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="event_{event_id}_analytics.csv"'},
    )
