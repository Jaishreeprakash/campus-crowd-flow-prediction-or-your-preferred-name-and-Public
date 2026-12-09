import React, { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Info, Loader2, Play, Sparkles, XCircle } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';

const TECH_FEST_SERIES = '24, 38, 62, 89, 118, 134, 112, 85, 54, 34, 22, 15, 9, 6, 4, 2, 1, 0';
const STATIONARY_SERIES = '22, 35, 29, 38, 24, 31, 27, 36, 30, 21, 33, 28, 34, 25, 40, 29, 26, 32, 37, 23';

export function ComparativeAnalysis({ notify }) {
  const [events, setEvents] = useState([]);
  const [datasetName, setDatasetName] = useState('[Demo] Annual Tech Fest Keynote');
  const [arrivalsText, setArrivalsText] = useState(TECH_FEST_SERIES);
  const [intervalMinutes, setIntervalMinutes] = useState('5');
  const [alpha, setAlpha] = useState('0.05');
  const [timeLabels, setTimeLabels] = useState(null);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.listEvents().then(setEvents).catch(() => {});
    api.getSettings()
      .then((s) => {
        if (s?.significance_alpha) setAlpha(s.significance_alpha);
      })
      .catch(() => {});
    handleAnalyze(null, true);
  }, []);

  const parseArrivals = (txt) => {
    const tokens = txt
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length < 3) {
      throw new Error('Comparative analysis requires at least 3 observed intervals.');
    }
    return tokens.map((t, i) => {
      const n = Number(t);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
        throw new Error(`Invalid arrival count "${t}" at position ${i + 1}.`);
      }
      return n;
    });
  };

  const handleLoadEvent = async (evId) => {
    if (!evId) return;
    try {
      const ev = await api.getEvent(evId);
      setDatasetName(ev.name);
      setIntervalMinutes(String(ev.interval_minutes));
      if (ev.records?.length) {
        setArrivalsText(ev.records.map((r) => r.arrivals).join(', '));
        setTimeLabels(ev.records.map((r) => r.time_label));
      }
      notify('info', `Loaded "${ev.name}" for comparative analysis.`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleAnalyze = async (e, silent = false) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const observed = parseArrivals(arrivalsText);
      const dt = Number(intervalMinutes);
      const a = Number(alpha);
      if (!Number.isFinite(dt) || dt <= 0) throw new Error('Interval duration must be > 0.');
      const res = await api.runComparative({
        dataset_name: datasetName.trim() || 'Custom Dataset',
        observed_arrivals: observed,
        interval_minutes: dt,
        significance_alpha: a,
        time_labels: timeLabels,
        save_history: !silent,
      });
      setResult(res);
      if (!silent) notify('success', 'Comparative & statistical validation complete.');
    } catch (err) {
      if (!silent) notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const errorBarsData = result
    ? [
        {
          metric: 'MAE',
          Conventional: result.conventional.mae,
          Probabilistic: result.probabilistic.mae,
        },
        {
          metric: 'RMSE',
          Conventional: result.conventional.rmse,
          Probabilistic: result.probabilistic.rmse,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Comparative Analysis &amp; Statistical Validation
          </h2>
          <p className="text-sm text-slate-500">
            Benchmarks Conventional static estimation vs Probabilistic Poisson modeling via MAE, RMSE,
            Chi-square goodness-of-fit, and Kolmogorov-Smirnov tests.
          </p>
        </div>

        <select
          onChange={(e) => handleLoadEvent(e.target.value)}
          defaultValue=""
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800"
        >
          <option value="">Load Saved Event Dataset...</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
            </option>
          ))}
        </select>
      </div>

      {/* Input Panel */}
      <form
        onSubmit={(e) => handleAnalyze(e, false)}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dataset Name</label>
            <input
              type="text"
              value={datasetName}
              onChange={(e) => setDatasetName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Interval Duration (minutes)
            </label>
            <input
              type="number"
              step="0.5"
              min="0.1"
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Significance Level (α)
            </label>
            <select
              value={alpha}
              onChange={(e) => setAlpha(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="0.01">α = 0.01 (99% confidence)</option>
              <option value="0.05">α = 0.05 (95% confidence)</option>
              <option value="0.10">α = 0.10 (90% confidence)</option>
            </select>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-semibold text-slate-700">
              Observed Crowd Arrival Counts (comma-separated, min 3)
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setDatasetName('[Demo] Annual Tech Fest Keynote (Time-Varying)');
                  setArrivalsText(TECH_FEST_SERIES);
                  setIntervalMinutes('5');
                  setTimeLabels(null);
                }}
                className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Time-Varying Event
              </button>
              <button
                type="button"
                onClick={() => {
                  setDatasetName('[Demo] Gate A Stationary Stream (λ=30/min)');
                  setArrivalsText(STATIONARY_SERIES);
                  setIntervalMinutes('1');
                  setTimeLabels(null);
                }}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Stationary Poisson Stream
              </button>
            </div>
          </div>
          <textarea
            rows={2}
            value={arrivalsText}
            onChange={(e) => {
              setArrivalsText(e.target.value);
              setTimeLabels(null);
            }}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
            required
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-semibold shadow-sm transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run Comparative &amp; Statistical Validation
          </button>
        </div>
      </form>

      {result && (
        <>
          {/* Winner Summary Banner */}
          <div className="rounded-2xl bg-slate-900 text-white p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
                Empirical Comparison Outcome (Based on Computed MAE &amp; RMSE)
              </p>
              <h3 className="text-lg font-bold">{result.winner}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{result.summary_text}</p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <div className="rounded-xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-center">
                <p className="text-[11px] text-slate-400">Conventional MAE / RMSE</p>
                <p className="text-sm font-bold text-amber-300 mt-0.5">
                  {result.conventional.mae} / {result.conventional.rmse}
                </p>
              </div>
              <div className="rounded-xl bg-blue-600/20 border border-blue-500/40 px-4 py-2.5 text-center">
                <p className="text-[11px] text-blue-200">Probabilistic MAE / RMSE</p>
                <p className="text-sm font-bold text-white mt-0.5">
                  {result.probabilistic.mae} / {result.probabilistic.rmse}
                </p>
              </div>
            </div>
          </div>

          {/* Statistical Validation Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-slate-900">Chi-Square Goodness-of-Fit</h4>
                {result.chi_square.applicable ? (
                  result.chi_square.fits_at_alpha ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600" />
                  )
                ) : (
                  <Info className="w-5 h-5 text-slate-400" />
                )}
              </div>
              {result.chi_square.applicable ? (
                <div className="space-y-1 text-xs">
                  <p>
                    χ² Statistic: <strong className="font-mono">{result.chi_square.statistic}</strong> (df ={' '}
                    {result.chi_square.df})
                  </p>
                  <p>
                    p-value: <strong className="font-mono">{result.chi_square.p_value}</strong> vs α ={' '}
                    {result.significance_alpha}
                  </p>
                  <p
                    className={`font-semibold mt-1 ${
                      result.chi_square.fits_at_alpha ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {result.chi_square.fits_at_alpha
                      ? 'Consistent with stationary Poisson(λ̄)'
                      : 'Rejects constant-λ Poisson fit'}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">{result.chi_square.note}</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-slate-900">Kolmogorov-Smirnov Test</h4>
                {result.kolmogorov_smirnov.applicable ? (
                  result.kolmogorov_smirnov.fits_at_alpha ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600" />
                  )
                ) : (
                  <Info className="w-5 h-5 text-slate-400" />
                )}
              </div>
              {result.kolmogorov_smirnov.applicable ? (
                <div className="space-y-1 text-xs">
                  <p>
                    KS Statistic D:{' '}
                    <strong className="font-mono">{result.kolmogorov_smirnov.statistic}</strong>
                  </p>
                  <p>
                    Discrete Bootstrap p:{' '}
                    <strong className="font-mono">{result.kolmogorov_smirnov.p_value}</strong>
                  </p>
                  <p className="text-slate-500">
                    Asymptotic ref. p: {result.kolmogorov_smirnov.asymptotic_p_value}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">{result.kolmogorov_smirnov.note}</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-slate-900">Poisson Equidispersion Check</h4>
                <BarChart3 className="w-5 h-5 text-blue-600" />
              </div>
              <div className="space-y-1 text-xs">
                <p>
                  Sample Mean (λ̄): <strong className="font-mono">{result.mean_arrivals}</strong>
                </p>
                <p>
                  Sample Variance (s²):{' '}
                  <strong className="font-mono">{result.sample_variance}</strong>
                </p>
                <p>
                  Dispersion Index (s²/λ̄):{' '}
                  <strong className="font-mono">{result.dispersion_index}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-blue-50 border border-blue-200 px-5 py-3.5 text-xs text-blue-950 leading-relaxed">
            <strong>Statistical Interpretation (α = {result.significance_alpha}):</strong>{' '}
            {result.validation_explanation}
          </div>

          {/* Visualizations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Actual vs Conventional vs Probabilistic */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-1">
                Actual vs Conventional vs Probabilistic Prediction
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Comparing static average estimation against dynamic Poisson-Gamma intensity
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.comparison_series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="actual"
                      name="Actual Arrivals"
                      stroke="#0f172a"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="conventional_pred"
                      name="Conventional (Static Mean)"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="probabilistic_pred"
                      name="Probabilistic (Poisson)"
                      stroke="#2563eb"
                      strokeWidth={2.3}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* MAE & RMSE Comparison Chart */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-1">
                Error Metric Comparison (MAE &amp; RMSE)
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Lower MAE and RMSE indicate higher predictive accuracy on this dataset
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={errorBarsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="metric" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Conventional" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Probabilistic" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Model Validation Frequency Comparison */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Goodness-of-Fit: Observed vs Expected Poisson(λ̄) Frequencies
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Visual comparison used alongside Chi-square and Kolmogorov-Smirnov validation
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.frequency_comparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="observed_freq"
                    name="Observed Frequency"
                    fill="#0f172a"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expected_poisson_freq"
                    name="Expected Poisson Frequency"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
