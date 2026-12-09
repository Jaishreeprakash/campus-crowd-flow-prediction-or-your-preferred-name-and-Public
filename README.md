# Campus Crowd Flow Prediction and Congestion Risk Monitoring System

**Capstone Project Title:** *Addressing Campus Event Crowd Congestion Through Probabilistic Crowd-Flow Prediction*

A full-stack probabilistic analytics web application built with **React, Vite, Tailwind CSS, Recharts, Python FastAPI, NumPy, Pandas, SciPy, ReportLab, and SQLite**.

---

## Architecture & Directory Structure

```text
probability/
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint, CORS, lifespan seeding
│   │   ├── database.py             # SQLite schema & clearly labeled demo datasets
│   │   ├── schemas.py              # Pydantic request/validation schemas
│   │   ├── services/
│   │   │   ├── crowd_math.py       # Poisson, Skellam, Exponential, MAE/RMSE, Chi2, KS
│   │   │   ├── csv_utils.py        # CSV upload validation & export helpers
│   │   │   └── pdf_report.py       # ReportLab PDF report generator
│   │   └── routers/
│   │       ├── dashboard.py        # Dashboard KPIs, charts, flow cycle, alerts
│   │       ├── predictions.py      # Module 1: Crowd-Flow Prediction + CSV export
│   │       ├── risk.py             # Module 2: Congestion-Risk Assessment
│   │       ├── comparative.py      # Module 3: Comparative Analysis & GoF Validation
│   │       ├── events.py           # Event & Crowd Data Management + Settings
│   │       └── reports.py          # Event-wise PDF & CSV report exports
│   └── tests/
│       └── test_math_and_api.py    # Automated math & API test suite
└── frontend/
    ├── package.json
    ├── vite.config.js              # Proxies /api to http://127.0.0.1:8000
    ├── tailwind.config.js
    └── src/
        ├── api/client.js
        ├── components/             # Layout, StatCard, RiskGauge, FlowCycle, Toast
        └── pages/                  # All 8 navigation pages
```

---

## Mathematical & Statistical Implementation

1. **Crowd-Flow Prediction (Module 1)**
   - Estimates interval mean $\hat{\lambda}_{\Delta t} = \frac{\sum A_i}{n}$ and consistent rate $\hat{\lambda} = \frac{\hat{\lambda}_{\Delta t}}{\Delta t}$ (people/minute).
   - Computes exact Poisson PMF $P(X = x) = \frac{e^{-\lambda_{\Delta t}}\lambda_{\Delta t}^x}{x!}$, CDF, 95% bounds, and dispersion index $s^2 / \bar{x}$.
   - Tracks time-varying intensity $\lambda(t)$ using a causal 1-step-ahead Poisson-Gamma filter alongside stationary Poisson.

2. **Congestion-Risk Assessment (Module 2)**
   - Explicitly separates **interval arrivals** from **venue occupancy**.
   - Single-interval arrival exceedance: $P(X > C_t) = 1 - P(X \le C_t)$.
   - Next-interval occupancy exceedance from current occupancy $O_0$: $P(O_0 + A - D > C_t)$ evaluated exactly via **Skellam** ($\mu > 0$) or **Poisson** ($\mu = 0$).
   - Inter-arrival distribution: Exponential $f(t) = \lambda e^{-\lambda t}$, expected inter-arrival time $E[T] = 1/\lambda$, and survival probability $P(T > t) = e^{-\lambda t}$.
   - Risk classification: **0–30% Low Risk (Green)**, **31–60% Moderate Risk (Orange)**, **61–100% High Risk (Red)**.

3. **Comparative Analysis & Statistical Validation (Module 3)**
   - Compares Conventional static average estimation against Probabilistic Poisson-Gamma modeling using **MAE** and **RMSE**.
   - Performs **Chi-square Goodness-of-Fit** (with dynamic bin merging and $df = k - 2$) and **Kolmogorov-Smirnov** (with discrete parametric bootstrap p-values) at selectable significance $\alpha$.
   - Reports conclusions strictly from computed metrics without hardcoded bias.

---

## Setup & Execution Instructions

### 1. Backend (FastAPI + SQLite)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
The API will be available at `http://127.0.0.1:8000` (interactive docs at `http://127.0.0.1:8000/docs`).
On first startup, SQLite (`backend/crowd_analytics.db`) is automatically initialized and seeded with 3 clearly labeled **Demo / Simulated** datasets, including the benchmark $\lambda = 30$ people/min, 1-minute interval, $C_t = 120$ dataset.

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 3. Run Automated Tests
```bash
python -m pytest backend/tests/test_math_and_api.py -v
```
