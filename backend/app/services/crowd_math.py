import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy import stats


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (TypeError, ValueError):
        return default


def classify_risk(risk_pct: float, low_max: float = 30.0, moderate_max: float = 60.0) -> Dict[str, str]:
    if risk_pct <= low_max:
        return {
            "level": "Low Risk",
            "color": "green",
            "action": "Continue normal monitoring.",
        }
    elif risk_pct <= moderate_max:
        return {
            "level": "Moderate Risk",
            "color": "orange",
            "action": "Monitor entry points and prepare additional staff.",
        }
    else:
        return {
            "level": "High Risk",
            "color": "red",
            "action": "Consider controlled entry, alternate routes, and crowd-management intervention.",
        }


def _causal_poisson_gamma_forecast(arrivals: List[int], decay: float = 0.6) -> List[float]:
    """
    Dynamic Poisson-Gamma (Harvey-Fernandes) 1-step-ahead causal intensity forecast.
    At t=0, uses global/initial weakly-informative prior centered at first observation.
    For t >= 1, forecasts E[A_t | A_0..A_{t-1}] = alpha_t / beta_t with forgetting factor `decay`.
    """
    n = len(arrivals)
    if n == 0:
        return []
    if n == 1:
        return [float(arrivals[0])]

    preds: List[float] = []
    # Weak prior anchored to initial interval so step 0 is non-degenerate
    alpha = max(1.0, float(arrivals[0]))
    beta = 1.0
    for i in range(n):
        preds.append(round(alpha / beta, 4))
        alpha = decay * alpha + float(arrivals[i])
        beta = decay * beta + 1.0
    return preds


def compute_crowd_prediction(
    observed_arrivals: List[int],
    interval_minutes: float,
    num_intervals: Optional[int] = None,
    venue_capacity: int = 120,
    time_labels: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Module 1: Poisson Crowd-Flow Prediction.
    - Estimates lambda per interval = sum(observed) / n_obs
    - Estimates lambda per minute = lambda_per_interval / interval_minutes
    - Computes exact Poisson PMF, CDF, 95% prediction bounds, exceedance probabilities,
      and time-varying (adaptive Poisson-Gamma) expected trajectory.
    """
    if not observed_arrivals:
        raise ValueError("At least one observed crowd arrival value is required.")
    if interval_minutes <= 0:
        raise ValueError("Time interval duration must be greater than 0 minutes.")
    if venue_capacity <= 0:
        raise ValueError("Venue capacity must be greater than 0.")

    n_obs = len(observed_arrivals)
    total_intervals = num_intervals if (num_intervals and num_intervals >= n_obs) else n_obs
    arr = np.array(observed_arrivals, dtype=float)

    total_arrivals = int(np.sum(arr))
    lambda_interval = float(total_arrivals / n_obs)
    lambda_per_minute = float(lambda_interval / interval_minutes)
    sample_var = float(np.var(arr, ddof=1)) if n_obs > 1 else 0.0
    dispersion_index = float(sample_var / lambda_interval) if lambda_interval > 0 else 1.0

    # 95% Poisson prediction interval for stationary Poisson(lambda_interval)
    if lambda_interval > 0:
        ci_low = int(stats.poisson.ppf(0.025, lambda_interval))
        ci_high = int(stats.poisson.ppf(0.975, lambda_interval))
        p95_peak = int(stats.poisson.ppf(0.95, lambda_interval))
        p99_peak = int(stats.poisson.ppf(0.99, lambda_interval))
    else:
        ci_low = ci_high = p95_peak = p99_peak = 0

    adaptive_preds = _causal_poisson_gamma_forecast(observed_arrivals)

    interval_rows: List[Dict[str, Any]] = []
    for idx in range(total_intervals):
        is_forecast = idx >= n_obs
        label = (
            time_labels[idx]
            if (time_labels and idx < len(time_labels))
            else f"T+{idx * interval_minutes:g}m"
        )
        obs_val = int(observed_arrivals[idx]) if not is_forecast else None
        tv_expected = (
            adaptive_preds[idx]
            if not is_forecast
            else adaptive_preds[-1]
        )

        if not is_forecast and lambda_interval > 0:
            pmf_obs = float(stats.poisson.pmf(obs_val, lambda_interval))
            residual = round(obs_val - lambda_interval, 3)
        elif not is_forecast:
            pmf_obs = 1.0 if obs_val == 0 else 0.0
            residual = 0.0
        else:
            pmf_obs = None
            residual = None

        exceed_cap_prob = (
            float(stats.poisson.sf(venue_capacity, lambda_interval))
            if lambda_interval > 0
            else 0.0
        )

        interval_rows.append(
            {
                "interval_index": idx + 1,
                "time_label": label,
                "observed_arrivals": obs_val,
                "predicted_poisson": round(lambda_interval, 3),
                "predicted_adaptive": round(tv_expected, 3),
                "ci_lower_95": ci_low,
                "ci_upper_95": ci_high,
                "pmf_at_observed": round(pmf_obs, 6) if pmf_obs is not None else None,
                "prob_exceed_capacity": round(exceed_cap_prob, 6),
                "residual": residual,
                "is_forecast": is_forecast,
            }
        )

    # Probability distribution across representative arrival counts x
    std_est = math.sqrt(lambda_interval) if lambda_interval > 0 else 1.0
    x_min = max(0, int(math.floor(lambda_interval - 3.5 * std_est)))
    x_max = max(x_min + 10, int(math.ceil(lambda_interval + 3.5 * std_est)))
    span = x_max - x_min + 1
    step = max(1, span // 35)
    x_values = list(range(x_min, x_max + 1, step))
    if int(round(lambda_interval)) not in x_values:
        x_values.append(int(round(lambda_interval)))
        x_values.sort()

    distribution: List[Dict[str, Any]] = []
    for x in x_values:
        if lambda_interval > 0:
            pmf = float(stats.poisson.pmf(x, lambda_interval))
            cdf = float(stats.poisson.cdf(x, lambda_interval))
            sf = float(stats.poisson.sf(x, lambda_interval))
        else:
            pmf = 1.0 if x == 0 else 0.0
            cdf = 1.0
            sf = 0.0
        distribution.append(
            {
                "x": x,
                "pmf": round(pmf, 6),
                "cdf": round(cdf, 6),
                "exceedance_prob": round(sf, 6),
                "percentage": round(pmf * 100.0, 3),
            }
        )

    predicted_peak = max(
        float(lambda_interval),
        max((r["predicted_adaptive"] for r in interval_rows), default=lambda_interval),
    )

    assumptions_note = (
        f"Stationarity check: Dispersion index (s²/λ̄) = {dispersion_index:.3f}. "
        + (
            "Close to 1.0 — homogeneous Poisson arrival rate is well-supported."
            if 0.6 <= dispersion_index <= 1.5
            else (
                "Greater than 1.5 (overdispersed) — arrival rate varies across event phases; "
                "time-varying Poisson intensity λ(t) is also provided."
                if dispersion_index > 1.5
                else "Less than 0.6 (underdispersed) — arrivals are more regular than a pure Poisson process."
            )
        )
    )

    return {
        "total_observed_arrivals": total_arrivals,
        "observed_intervals": n_obs,
        "num_intervals": total_intervals,
        "interval_minutes": interval_minutes,
        "venue_capacity": venue_capacity,
        "lambda_per_interval": round(lambda_interval, 4),
        "lambda_per_minute": round(lambda_per_minute, 4),
        "sample_variance": round(sample_var, 4),
        "dispersion_index": round(dispersion_index, 4),
        "predicted_peak_crowd": round(predicted_peak, 2),
        "poisson_p95_bound": p95_peak,
        "poisson_p99_bound": p99_peak,
        "ci_95_range": [ci_low, ci_high],
        "assumptions_note": assumptions_note,
        "interval_predictions": interval_rows,
        "probability_distribution": distribution,
    }


def _skellam_or_poisson_exceedance(headroom: int, lam_mu: float, dep_mu: float) -> float:
    """
    Exact probability P(A - D > headroom), where A ~ Poisson(lam_mu) and D ~ Poisson(dep_mu).
    Uses Skellam distribution when dep_mu > 0, and Poisson survival when dep_mu == 0.
    """
    if lam_mu <= 0 and dep_mu <= 0:
        return 1.0 if headroom < 0 else 0.0
    if dep_mu <= 0:
        if headroom < 0:
            return 1.0
        return float(stats.poisson.sf(headroom, lam_mu))
    if lam_mu <= 0:
        # 0 - D > headroom  <=> D < -headroom
        if headroom >= 0:
            return 0.0
        return float(stats.poisson.cdf(-headroom - 1, dep_mu))
    return float(stats.skellam.sf(headroom, lam_mu, dep_mu))


def compute_congestion_risk(
    capacity_ct: int,
    current_occupancy: int,
    lambda_per_minute: float,
    mu_per_minute: float = 0.0,
    interval_minutes: float = 1.0,
    target_time_t_minutes: Optional[float] = None,
    historical_arrivals: Optional[List[int]] = None,
    historical_departures: Optional[List[int]] = None,
    horizon_intervals: int = 12,
    low_risk_max: float = 30.0,
    moderate_risk_max: float = 60.0,
) -> Dict[str, Any]:
    """
    Module 2: Congestion-Risk Assessment.
    Distinguishes arrival counts from total venue occupancy:
    - Arrival threshold exceedance: P(X_interval > Ct) = 1 - P(X_interval <= Ct)
    - Occupancy exceedance in next interval: P(O_0 + A - D > Ct) via Skellam/Poisson
    - Multi-step occupancy projection with 95% bands & high-risk time intervals
    - Exponential inter-arrival model: f(t) = lambda * exp(-lambda * t), P(T > t) = exp(-lambda * t)
    """
    if capacity_ct <= 0:
        raise ValueError("Venue capacity / threshold (Ct) must be positive.")
    if current_occupancy < 0:
        raise ValueError("Current occupancy cannot be negative.")
    if lambda_per_minute < 0 or mu_per_minute < 0:
        raise ValueError("Arrival and departure rates cannot be negative.")
    if interval_minutes <= 0:
        raise ValueError("Time interval must be greater than 0 minutes.")

    lambda_int = lambda_per_minute * interval_minutes
    mu_int = mu_per_minute * interval_minutes

    # 1. Pure arrival exceedance over Ct in one interval: P(X > Ct)
    arrival_exceedance_prob = (
        float(stats.poisson.sf(capacity_ct, lambda_int)) if lambda_int > 0 else 0.0
    )

    # 2. Next-interval occupancy exceedance: P(O_0 + A - D > Ct)
    headroom = capacity_ct - current_occupancy
    occupancy_exceedance_prob = _skellam_or_poisson_exceedance(headroom, lambda_int, mu_int)

    # 3. Exponential inter-arrival metrics (using rate per minute)
    if lambda_per_minute > 0:
        expected_inter_arrival_min = 1.0 / lambda_per_minute
        expected_inter_arrival_sec = 60.0 / lambda_per_minute
        t_eval = (
            target_time_t_minutes
            if (target_time_t_minutes is not None and target_time_t_minutes >= 0)
            else expected_inter_arrival_min
        )
        survival_prob = float(math.exp(-lambda_per_minute * t_eval))
        pdf_at_t = float(lambda_per_minute * survival_prob)
        max_t = max(t_eval * 1.5, 5.0 * expected_inter_arrival_min)
        t_grid = np.linspace(0.0, max_t, 25)
        exp_curve = [
            {
                "t_minutes": round(float(t), 4),
                "t_seconds": round(float(t * 60.0), 2),
                "pdf": round(float(lambda_per_minute * math.exp(-lambda_per_minute * t)), 4),
                "survival_prob": round(float(math.exp(-lambda_per_minute * t)), 4),
            }
            for t in t_grid
        ]
    else:
        expected_inter_arrival_min = 0.0
        expected_inter_arrival_sec = 0.0
        t_eval = 0.0
        survival_prob = 1.0
        pdf_at_t = 0.0
        exp_curve = []

    # 4. Next-interval predicted occupancy & overall immediate risk percentage
    net_per_interval = lambda_int - mu_int
    predicted_next_occupancy = max(0.0, current_occupancy + net_per_interval)
    next_util_ratio = min(1.0, predicted_next_occupancy / capacity_ct)

    if current_occupancy >= capacity_ct:
        immediate_risk_pct = max(80.0, min(100.0, 65.0 + 35.0 * occupancy_exceedance_prob))
    else:
        immediate_risk_pct = min(
            100.0,
            max(0.0, 100.0 * (0.60 * occupancy_exceedance_prob + 0.40 * next_util_ratio)),
        )

    # 5. Multi-step occupancy trajectory & high-risk time intervals
    projected_intervals: List[Dict[str, Any]] = []
    high_risk_intervals: List[Dict[str, Any]] = []
    expected_peak_crowd = float(current_occupancy)

    for k in range(1, horizon_intervals + 1):
        mean_occ = max(0.0, current_occupancy + k * net_per_interval)
        var_occ = k * (lambda_int + mu_int)
        sd_occ = math.sqrt(var_occ) if var_occ > 0 else 0.0
        lower_95 = max(0.0, mean_occ - 1.96 * sd_occ)
        upper_95 = mean_occ + 1.96 * sd_occ
        expected_peak_crowd = max(expected_peak_crowd, mean_occ)

        p_exc_k = _skellam_or_poisson_exceedance(headroom, k * lambda_int, k * mu_int)
        util_k = min(1.0, mean_occ / capacity_ct)
        if current_occupancy >= capacity_ct and mean_occ >= capacity_ct:
            risk_k = max(80.0, min(100.0, 65.0 + 35.0 * p_exc_k))
        else:
            risk_k = min(100.0, max(0.0, 100.0 * (0.60 * p_exc_k + 0.40 * util_k)))

        cls_k = classify_risk(risk_k, low_risk_max, moderate_risk_max)
        elapsed_min = round(k * interval_minutes, 2)
        row = {
            "step": k,
            "time_label": f"+{elapsed_min:g} min",
            "elapsed_minutes": elapsed_min,
            "predicted_occupancy": round(mean_occ, 2),
            "ci_lower_95": round(lower_95, 2),
            "ci_upper_95": round(upper_95, 2),
            "capacity_ct": capacity_ct,
            "exceedance_prob": round(p_exc_k, 6),
            "utilization_pct": round((mean_occ / capacity_ct) * 100.0, 2),
            "risk_percentage": round(risk_k, 2),
            "risk_level": cls_k["level"],
            "risk_color": cls_k["color"],
        }
        projected_intervals.append(row)
        if risk_k > moderate_risk_max:
            high_risk_intervals.append(row)

    # 6. Historical crowd series evaluation if provided
    historical_series: List[Dict[str, Any]] = []
    if historical_arrivals:
        occ_hist = 0
        for idx, arr_val in enumerate(historical_arrivals):
            dep_val = (
                historical_departures[idx]
                if (historical_departures and idx < len(historical_departures))
                else 0
            )
            occ_hist = max(0, occ_hist + arr_val - dep_val)
            expected_peak_crowd = max(expected_peak_crowd, float(occ_hist))
            p_arr_exc = (
                float(stats.poisson.sf(capacity_ct, lambda_int)) if lambda_int > 0 else 0.0
            )
            hist_util = min(1.0, occ_hist / capacity_ct)
            hist_risk = min(100.0, 100.0 * (0.5 * hist_util + 0.5 * (1.0 if occ_hist > capacity_ct else p_arr_exc)))
            hist_cls = classify_risk(hist_risk, low_risk_max, moderate_risk_max)
            historical_series.append(
                {
                    "interval_index": idx + 1,
                    "time_label": f"T+{(idx + 1) * interval_minutes:g}m",
                    "arrivals": arr_val,
                    "departures": dep_val,
                    "occupancy": occ_hist,
                    "risk_percentage": round(hist_risk, 2),
                    "risk_level": hist_cls["level"],
                }
            )

    # Time to capacity if net inflow is positive and currently below Ct
    if net_per_interval > 0 and current_occupancy < capacity_ct:
        time_to_capacity_min = round((capacity_ct - current_occupancy) / (lambda_per_minute - mu_per_minute), 2)
    elif current_occupancy >= capacity_ct:
        time_to_capacity_min = 0.0
    else:
        time_to_capacity_min = None

    # Use immediate risk for status badge, and also expose peak horizon risk
    peak_horizon_risk = max((r["risk_percentage"] for r in projected_intervals), default=immediate_risk_pct)
    classification = classify_risk(immediate_risk_pct, low_risk_max, moderate_risk_max)
    horizon_classification = classify_risk(peak_horizon_risk, low_risk_max, moderate_risk_max)

    return {
        "capacity_ct": capacity_ct,
        "current_occupancy": current_occupancy,
        "lambda_per_minute": round(lambda_per_minute, 4),
        "mu_per_minute": round(mu_per_minute, 4),
        "interval_minutes": interval_minutes,
        "lambda_per_interval": round(lambda_int, 4),
        "mu_per_interval": round(mu_int, 4),
        "arrival_exceedance_prob": round(arrival_exceedance_prob, 6),
        "occupancy_exceedance_prob": round(occupancy_exceedance_prob, 6),
        "expected_inter_arrival_min": round(expected_inter_arrival_min, 4),
        "expected_inter_arrival_sec": round(expected_inter_arrival_sec, 2),
        "target_time_t_minutes": round(t_eval, 4),
        "survival_prob_t": round(survival_prob, 6),
        "exponential_pdf_t": round(pdf_at_t, 6),
        "predicted_occupancy": round(predicted_next_occupancy, 2),
        "expected_peak_crowd": round(expected_peak_crowd, 2),
        "time_to_capacity_min": time_to_capacity_min,
        "risk_percentage": round(immediate_risk_pct, 2),
        "risk_level": classification["level"],
        "risk_color": classification["color"],
        "recommended_action": classification["action"],
        "horizon_peak_risk_percentage": round(peak_horizon_risk, 2),
        "horizon_risk_level": horizon_classification["level"],
        "horizon_recommended_action": horizon_classification["action"],
        "projected_intervals": projected_intervals,
        "high_risk_intervals": high_risk_intervals,
        "exponential_curve": exp_curve,
        "historical_series": historical_series,
    }


def _chi_square_poisson_gof(arrivals: List[int], lam: float) -> Dict[str, Any]:
    """
    Chi-square goodness-of-fit test for Poisson(lambda) with dynamic bin merging
    so expected counts >= 5 whenever possible. Subtracts 1 df for estimated lambda.
    """
    n = len(arrivals)
    if n < 5 or lam <= 0:
        return {
            "applicable": False,
            "statistic": None,
            "p_value": None,
            "df": 0,
            "bins": [],
            "note": "Insufficient sample size (n < 5) or zero arrival rate for Chi-square test.",
        }

    min_k = min(arrivals)
    max_k = max(arrivals)
    # Build initial integer support buckets from min_k to max_k plus tail buckets
    counts_map: Dict[int, int] = {}
    for a in arrivals:
        counts_map[a] = counts_map.get(a, 0) + 1

    # Construct raw bins covering [0 .. max_k] and tail >= max_k + 1
    raw_bins: List[Tuple[str, float, int]] = []
    # Lower tail [0 .. min_k] if min_k > 0
    if min_k > 0:
        exp_low = float(stats.poisson.cdf(min_k, lam) * n)
        obs_low = counts_map.get(min_k, 0)
        raw_bins.append((f"≤{min_k}", exp_low, obs_low))
        start_k = min_k + 1
    else:
        start_k = 0

    for k in range(start_k, max_k + 1):
        exp_k = float(stats.poisson.pmf(k, lam) * n)
        obs_k = counts_map.get(k, 0)
        raw_bins.append((str(k), exp_k, obs_k))

    exp_tail = float(stats.poisson.sf(max_k, lam) * n)
    if exp_tail > 0.001:
        raw_bins.append((f"≥{max_k + 1}", exp_tail, 0))

    # Merge adjacent bins from left to right until expected >= 5 (or >= 2 for small n)
    min_expected = 5.0 if n >= 25 else 2.0
    merged: List[Tuple[str, float, int]] = []
    cur_labels: List[str] = []
    cur_exp = 0.0
    cur_obs = 0

    for lbl, exp_v, obs_v in raw_bins:
        cur_labels.append(lbl)
        cur_exp += exp_v
        cur_obs += obs_v
        if cur_exp >= min_expected:
            label = cur_labels[0] if len(cur_labels) == 1 else f"{cur_labels[0]}..{cur_labels[-1]}"
            merged.append((label, cur_exp, cur_obs))
            cur_labels, cur_exp, cur_obs = [], 0.0, 0

    if cur_labels:
        if merged:
            prev_lbl, prev_exp, prev_obs = merged.pop()
            merged.append((f"{prev_lbl} + {cur_labels[0]}..{cur_labels[-1]}" if len(cur_labels) > 1 else f"{prev_lbl}, {cur_labels[0]}", prev_exp + cur_exp, prev_obs + cur_obs))
        else:
            merged.append((f"{cur_labels[0]}..{cur_labels[-1]}", cur_exp, cur_obs))

    k_bins = len(merged)
    if k_bins < 3:
        return {
            "applicable": False,
            "statistic": None,
            "p_value": None,
            "df": max(0, k_bins - 2),
            "bins": [
                {"bin": b[0], "expected": round(b[1], 3), "observed": b[2]}
                for b in merged
            ],
            "note": (
                f"Only {k_bins} merged bins with expected count ≥ {min_expected:g}; "
                "Chi-square requires ≥ 3 bins (df ≥ 1) when λ is estimated from data."
            ),
        }

    chi2_stat = sum(((obs - exp) ** 2) / exp for _, exp, obs in merged if exp > 0)
    df = k_bins - 2  # -1 for sum=n, -1 for estimated parameter lambda
    p_val = float(stats.chi2.sf(chi2_stat, df))

    return {
        "applicable": True,
        "statistic": round(float(chi2_stat), 4),
        "p_value": round(p_val, 6),
        "df": df,
        "bins": [
            {"bin": b[0], "expected": round(b[1], 3), "observed": b[2]}
            for b in merged
        ],
        "note": f"Computed across {k_bins} merged frequency bins (df = {df}, λ estimated from sample).",
    }


def _discrete_ks_poisson_test(arrivals: List[int], lam: float, n_boot: int = 400) -> Dict[str, Any]:
    """
    Computes exact empirical vs Poisson(lam) KS statistic D and both:
    - Asymptotic scipy kstest p-value (reference)
    - Parametric bootstrap p-value accounting for discrete support & estimated lambda
    """
    n = len(arrivals)
    if n < 3 or lam <= 0:
        return {
            "applicable": False,
            "statistic": None,
            "p_value": None,
            "asymptotic_p_value": None,
            "note": "Insufficient data for Kolmogorov-Smirnov test.",
        }

    arr = np.sort(np.array(arrivals, dtype=int))
    unique_vals = np.unique(arr)
    # Discrete KS D = max(|F_emp(x) - F_pois(x)|, |F_emp(x-) - F_pois(x)|)
    d_obs = 0.0
    for val in unique_vals:
        f_emp_right = float(np.mean(arr <= val))
        f_emp_left = float(np.mean(arr < val))
        f_theo = float(stats.poisson.cdf(val, lam))
        d_obs = max(d_obs, abs(f_emp_right - f_theo), abs(f_emp_left - f_theo))

    # Reference asymptotic KS via scipy
    ks_res = stats.kstest(arr, "poisson", args=(lam,))

    # Parametric bootstrap for discrete Poisson with estimated lambda
    rng = np.random.default_rng(42)
    exceed_count = 0
    for _ in range(n_boot):
        sim = rng.poisson(lam, size=n)
        lam_sim = float(np.mean(sim))
        if lam_sim <= 0:
            continue
        sim_u = np.unique(sim)
        d_sim = 0.0
        for val in sim_u:
            f_e_r = float(np.mean(sim <= val))
            f_e_l = float(np.mean(sim < val))
            f_t = float(stats.poisson.cdf(val, lam_sim))
            d_sim = max(d_sim, abs(f_e_r - f_t), abs(f_e_l - f_t))
        if d_sim >= d_obs - 1e-12:
            exceed_count += 1

    boot_p = exceed_count / n_boot
    return {
        "applicable": True,
        "statistic": round(float(d_obs), 4),
        "p_value": round(float(boot_p), 6),
        "asymptotic_p_value": round(float(ks_res.pvalue), 6),
        "note": (
            "Discrete parametric bootstrap p-value (400 resamples) reported as primary p-value "
            "because standard continuous KS p-values are conservative on discrete Poisson counts."
        ),
    }


def compute_comparative_analysis(
    observed_arrivals: List[int],
    interval_minutes: float = 1.0,
    significance_alpha: float = 0.05,
    conventional_estimates: Optional[List[float]] = None,
    time_labels: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Module 3: Comparative Analysis & Statistical Validation.
    Compares:
    - Method A (Conventional): Static fixed average observed crowd count (or user-supplied baseline).
    - Method B (Probabilistic): Causal adaptive Poisson-Gamma model λ(t) for dynamic crowd flow,
      plus Stationary Poisson(λ_bar) distributional validation.
    Calculates MAE, RMSE, Chi-square goodness-of-fit, and Kolmogorov-Smirnov test honestly.
    """
    if len(observed_arrivals) < 3:
        raise ValueError("At least 3 observed interval counts are required for comparative analysis.")
    if not (0.001 <= significance_alpha <= 0.25):
        raise ValueError("Significance level α must be between 0.001 and 0.25.")

    n = len(observed_arrivals)
    actual = np.array(observed_arrivals, dtype=float)
    mean_arr = float(np.mean(actual))
    var_arr = float(np.var(actual, ddof=1))
    dispersion = float(var_arr / mean_arr) if mean_arr > 0 else 1.0

    # Conventional Estimation: static average observed count (unless custom baseline supplied)
    if conventional_estimates and len(conventional_estimates) == n:
        conv_preds = np.array(conventional_estimates, dtype=float)
        conv_method_desc = "User-supplied conventional fixed estimates"
    else:
        conv_preds = np.full(n, mean_arr, dtype=float)
        conv_method_desc = f"Static average observed crowd count (mean = {mean_arr:.2f} per interval)"

    # Probabilistic Prediction: causal 1-step-ahead Poisson-Gamma intensity
    prob_preds = np.array(_causal_poisson_gamma_forecast(observed_arrivals, decay=0.6), dtype=float)

    conv_err = actual - conv_preds
    prob_err = actual - prob_preds

    conv_mae = float(np.mean(np.abs(conv_err)))
    conv_rmse = float(np.sqrt(np.mean(conv_err ** 2)))
    prob_mae = float(np.mean(np.abs(prob_err)))
    prob_rmse = float(np.sqrt(np.mean(prob_err ** 2)))

    # Determine winner strictly from computed metrics
    if prob_mae < conv_mae and prob_rmse < conv_rmse:
        winner = "Probabilistic Prediction Method"
        summary_text = (
            f"On this dataset, the Probabilistic Prediction Method outperformed the Conventional "
            f"Method on both error metrics (MAE: {prob_mae:.3f} vs {conv_mae:.3f}; "
            f"RMSE: {prob_rmse:.3f} vs {conv_rmse:.3f})."
        )
    elif conv_mae < prob_mae and conv_rmse < prob_rmse:
        winner = "Conventional Estimation Method"
        summary_text = (
            f"On this dataset, the Conventional Estimation Method achieved lower error than the "
            f"adaptive Probabilistic Method (MAE: {conv_mae:.3f} vs {prob_mae:.3f}; "
            f"RMSE: {conv_rmse:.3f} vs {prob_rmse:.3f}). Note: when arrival rates are nearly stationary, "
            f"a constant global mean minimizes in-sample variance."
        )
    else:
        # Split decision across MAE vs RMSE
        better_mae = "Probabilistic" if prob_mae <= conv_mae else "Conventional"
        better_rmse = "Probabilistic" if prob_rmse <= conv_rmse else "Conventional"
        winner = "Mixed / Comparable"
        summary_text = (
            f"Results are split across metrics: {better_mae} achieved lower MAE "
            f"({min(prob_mae, conv_mae):.3f} vs {max(prob_mae, conv_mae):.3f}), while "
            f"{better_rmse} achieved lower RMSE "
            f"({min(prob_rmse, conv_rmse):.3f} vs {max(prob_rmse, conv_rmse):.3f})."
        )

    # Statistical validation of stationary Poisson(lambda_hat)
    chi2_res = _chi_square_poisson_gof(observed_arrivals, mean_arr)
    ks_res = _discrete_ks_poisson_test(observed_arrivals, mean_arr)

    # Interpret goodness-of-fit against significance_alpha
    chi2_fits: Optional[bool] = None
    if chi2_res["applicable"] and chi2_res["p_value"] is not None:
        chi2_fits = chi2_res["p_value"] >= significance_alpha

    ks_fits: Optional[bool] = None
    if ks_res["applicable"] and ks_res["p_value"] is not None:
        ks_fits = ks_res["p_value"] >= significance_alpha

    equidispersion_ok = 0.6 <= dispersion <= 1.5
    fit_explanations: List[str] = []
    if not equidispersion_ok:
        fit_explanations.append(
            f"Dispersion index (s²/x̄ = {dispersion:.3f}) indicates "
            f"{'overdispersion (time-varying arrival rates across event stages)' if dispersion > 1.5 else 'underdispersion'}."
        )
    else:
        fit_explanations.append(
            f"Dispersion index (s²/x̄ = {dispersion:.3f}) supports the Poisson variance-equals-mean assumption."
        )

    if chi2_fits is True:
        fit_explanations.append(
            f"Chi-square test (χ² = {chi2_res['statistic']}, p = {chi2_res['p_value']:.4f} ≥ α={significance_alpha}) "
            "does NOT reject the Poisson null hypothesis — stationary Poisson fits the observed frequency distribution."
        )
    elif chi2_fits is False:
        fit_explanations.append(
            f"Chi-square test (χ² = {chi2_res['statistic']}, p = {chi2_res['p_value']:.4f} < α={significance_alpha}) "
            "rejects a single homogeneous Poisson fit, consistent with varying arrival intensity over time."
        )

    if ks_fits is True:
        fit_explanations.append(
            f"Kolmogorov-Smirnov test (D = {ks_res['statistic']}, p = {ks_res['p_value']:.4f} ≥ α={significance_alpha}) "
            "shows no statistically significant deviation from the fitted Poisson CDF."
        )
    elif ks_fits is False:
        fit_explanations.append(
            f"Kolmogorov-Smirnov test (D = {ks_res['statistic']}, p = {ks_res['p_value']:.4f} < α={significance_alpha}) "
            "detects significant deviation from a single constant-λ Poisson CDF."
        )

    comparison_series: List[Dict[str, Any]] = []
    for idx in range(n):
        lbl = (
            time_labels[idx]
            if (time_labels and idx < len(time_labels))
            else f"T+{(idx + 1) * interval_minutes:g}m"
        )
        comparison_series.append(
            {
                "interval_index": idx + 1,
                "time_label": lbl,
                "actual": int(observed_arrivals[idx]),
                "conventional_pred": round(float(conv_preds[idx]), 2),
                "probabilistic_pred": round(float(prob_preds[idx]), 2),
                "conventional_abs_err": round(float(abs(conv_err[idx])), 2),
                "probabilistic_abs_err": round(float(abs(prob_err[idx])), 2),
            }
        )

    # Observed vs Theoretical Poisson histogram for visual validation
    hist_min = min(observed_arrivals)
    hist_max = max(observed_arrivals)
    hist_step = max(1, (hist_max - hist_min + 1) // 15)
    freq_comparison: List[Dict[str, Any]] = []
    for val in range(hist_min, hist_max + 1, hist_step):
        hi = val + hist_step - 1
        obs_cnt = sum(1 for a in observed_arrivals if val <= a <= hi)
        exp_cnt = sum(float(stats.poisson.pmf(k, mean_arr) * n) for k in range(val, hi + 1)) if mean_arr > 0 else 0.0
        freq_comparison.append(
            {
                "bucket": str(val) if hist_step == 1 else f"{val}-{hi}",
                "observed_freq": obs_cnt,
                "expected_poisson_freq": round(exp_cnt, 2),
            }
        )

    return {
        "sample_size": n,
        "interval_minutes": interval_minutes,
        "significance_alpha": significance_alpha,
        "mean_arrivals": round(mean_arr, 4),
        "lambda_per_minute": round(mean_arr / interval_minutes, 4),
        "sample_variance": round(var_arr, 4),
        "dispersion_index": round(dispersion, 4),
        "equidispersion_supported": equidispersion_ok,
        "conventional": {
            "method_description": conv_method_desc,
            "mae": round(conv_mae, 4),
            "rmse": round(conv_rmse, 4),
        },
        "probabilistic": {
            "method_description": "Dynamic Poisson-Gamma probabilistic intensity λ(t) with Poisson(λ) distribution validation",
            "mae": round(prob_mae, 4),
            "rmse": round(prob_rmse, 4),
        },
        "chi_square": {**chi2_res, "fits_at_alpha": chi2_fits},
        "kolmogorov_smirnov": {**ks_res, "fits_at_alpha": ks_fits},
        "winner": winner,
        "summary_text": summary_text,
        "validation_explanation": " ".join(fit_explanations),
        "comparison_series": comparison_series,
        "frequency_comparison": freq_comparison,
    }
