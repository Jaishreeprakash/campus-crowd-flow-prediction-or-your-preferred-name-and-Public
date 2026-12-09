import math
import os
import sys

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import DB_PATH, init_db, seed_demo_data
from app.main import app
from app.services.crowd_math import (
    compute_comparative_analysis,
    compute_congestion_risk,
    compute_crowd_prediction,
)


@pytest.fixture(scope="module")
def client():
    init_db()
    seed_demo_data(force=True)
    with TestClient(app) as c:
        yield c


def test_poisson_prediction_benchmark_lambda_30():
    # Sum = 600 across 20 intervals of 1 min => lambda = 30 people/min
    arrivals = [22, 35, 29, 38, 24, 31, 27, 36, 30, 21, 33, 28, 34, 25, 40, 29, 26, 32, 37, 23]
    res = compute_crowd_prediction(
        observed_arrivals=arrivals,
        interval_minutes=1.0,
        num_intervals=22,
        venue_capacity=120,
    )
    assert res["total_observed_arrivals"] == 600
    assert res["lambda_per_interval"] == pytest.approx(30.0)
    assert res["lambda_per_minute"] == pytest.approx(30.0)
    assert res["num_intervals"] == 22
    assert len(res["interval_predictions"]) == 22
    assert res["interval_predictions"][20]["is_forecast"] is True
    # Check exact Poisson PMF at x=30 for lambda=30: e^-30 * 30^30 / 30! ~ 0.072635
    row_30 = next(r for r in res["probability_distribution"] if r["x"] == 30)
    assert row_30["pmf"] == pytest.approx(0.072635, abs=1e-4)


def test_congestion_risk_exceedance_and_exponential():
    # Benchmark: lambda = 30/min, interval = 1 min, Ct = 120
    # Case 1: Current occupancy = 95, mu = 0 => headroom = 25 => P(A > 25) for Poisson(30) ~ 0.7916
    res = compute_congestion_risk(
        capacity_ct=120,
        current_occupancy=95,
        lambda_per_minute=30.0,
        mu_per_minute=0.0,
        interval_minutes=1.0,
        target_time_t_minutes=1 / 30.0,
    )
    assert res["expected_inter_arrival_min"] == pytest.approx(1 / 30.0, abs=1e-4)
    assert res["expected_inter_arrival_sec"] == pytest.approx(2.0, abs=1e-2)
    assert res["survival_prob_t"] == pytest.approx(math.exp(-1.0), abs=1e-4)
    assert res["occupancy_exceedance_prob"] > 0.75
    assert res["risk_level"] == "High Risk"

    # Case 2: Low occupancy, moderate departure rate
    low_res = compute_congestion_risk(
        capacity_ct=120,
        current_occupancy=10,
        lambda_per_minute=10.0,
        mu_per_minute=8.0,
        interval_minutes=1.0,
    )
    assert low_res["risk_level"] == "Low Risk"
    assert low_res["risk_percentage"] <= 30.0


def test_comparative_analysis_non_stationary_vs_stationary():
    # Time-varying event: adaptive probabilistic should beat static mean
    varying = [10, 15, 25, 45, 75, 110, 125, 100, 65, 35, 18, 8]
    res_var = compute_comparative_analysis(varying, interval_minutes=5.0, significance_alpha=0.05)
    assert res_var["probabilistic"]["mae"] < res_var["conventional"]["mae"]
    assert res_var["winner"] == "Probabilistic Prediction Method"
    assert res_var["dispersion_index"] > 1.5

    # Stationary Poisson sample: chi-square and KS should not reject
    stationary = [22, 35, 29, 38, 24, 31, 27, 36, 30, 21, 33, 28, 34, 25, 40, 29, 26, 32, 37, 23]
    res_stat = compute_comparative_analysis(stationary, interval_minutes=1.0, significance_alpha=0.05)
    assert 0.5 <= res_stat["dispersion_index"] <= 1.5
    if res_stat["chi_square"]["applicable"]:
        assert res_stat["chi_square"]["p_value"] >= 0.05
    assert res_stat["kolmogorov_smirnov"]["p_value"] >= 0.05


def test_api_end_to_end(client: TestClient):
    # Health & dashboard
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    dash = client.get("/api/dashboard/summary")
    assert dash.status_code == 200
    d_json = dash.json()
    assert d_json["has_data"] is True
    assert d_json["is_demo"] is True
    assert len(d_json["flow_cycle"]) == 6

    # Run prediction & export CSV
    pred_resp = client.post(
        "/api/predictions/run",
        json={
            "event_name": "Test Seminar Entry",
            "venue_name": "Lecture Hall 1",
            "event_date": "2026-12-01",
            "interval_minutes": 1.0,
            "observed_arrivals": [28, 30, 32, 29, 31, 30],
            "num_intervals": 8,
            "venue_capacity": 120,
        },
    )
    assert pred_resp.status_code == 200
    pred_id = pred_resp.json()["prediction_id"]

    csv_resp = client.get(f"/api/predictions/{pred_id}/csv")
    assert csv_resp.status_code == 200
    assert "predicted_poisson_homogeneous" in csv_resp.text

    # Run risk assessment
    risk_resp = client.post(
        "/api/risk/assess",
        json={
            "event_name": "Test Gate Risk",
            "capacity_ct": 120,
            "current_occupancy": 90,
            "lambda_per_minute": 30.0,
            "mu_per_minute": 5.0,
            "interval_minutes": 1.0,
        },
    )
    assert risk_resp.status_code == 200
    assert "risk_percentage" in risk_resp.json()

    # Run comparative analysis
    comp_resp = client.post(
        "/api/comparative/analyze",
        json={
            "dataset_name": "Tech Fest Series",
            "observed_arrivals": [24, 38, 62, 89, 118, 134, 112, 85, 54, 34, 22, 15],
            "interval_minutes": 5.0,
            "significance_alpha": 0.05,
        },
    )
    assert comp_resp.status_code == 200
    assert comp_resp.json()["winner"] == "Probabilistic Prediction Method"

    # Event CRUD + PDF Report
    events = client.get("/api/events").json()
    ev_id = events[0]["id"]
    pdf_resp = client.get(f"/api/reports/event/{ev_id}/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content[:4] == b"%PDF"

    # CSV upload event
    csv_bytes = b"time_label,arrivals,departures,phase\n10:00,15,2,Arrival\n10:05,28,4,Entry\n10:10,40,8,Peak Congestion\n"
    up_resp = client.post(
        "/api/events/upload-csv",
        data={
            "name": "Uploaded Test Event",
            "venue": "Lab Block",
            "event_date": "2026-12-05",
            "interval_minutes": "5",
            "capacity": "100",
        },
        files={"file": ("sample.csv", csv_bytes, "text/csv")},
    )
    assert up_resp.status_code == 201
    new_ev_id = up_resp.json()["id"]
    assert len(up_resp.json()["records"]) == 3

    del_resp = client.delete(f"/api/events/{new_ev_id}")
    assert del_resp.status_code == 200

    # Settings persistence & report CSV
    settings_resp = client.get("/api/settings")
    assert settings_resp.status_code == 200
    assert settings_resp.json()["significance_alpha"] == "0.05"
    upd_settings = client.put("/api/settings", json={"settings": {"significance_alpha": "0.01"}})
    assert upd_settings.status_code == 200
    assert upd_settings.json()["significance_alpha"] == "0.01"
    client.put("/api/settings", json={"settings": {"significance_alpha": "0.05"}})

    rep_csv = client.get(f"/api/reports/event/{ev_id}/csv")
    assert rep_csv.status_code == 200
    assert "poisson_expected" in rep_csv.text
