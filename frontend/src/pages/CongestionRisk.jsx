import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { RiskBadge } from '../components/RiskBadge';
import { RiskGauge } from '../components/RiskGauge';
import { StatCard } from '../components/StatCard';

export function CongestionRisk({ notify }) {
  const [events, setEvents] = useState([]);
  const [history, setHistory] = useState([]);

  const [eventName, setEventName] = useState('Gate A Benchmark Scenario (λ=30/min, Ct=120)');
  const [capacityCt, setCapacityCt] = useState('120');
  const [currentOccupancy, setCurrentOccupancy] = useState('90');
  const [lambdaPerMin, setLambdaPerMin] = useState('30');
  const [muPerMin, setMuPerMin] = useState('15');
  const [intervalMinutes, setIntervalMinutes] = useState('1');
  const [targetTimeT, setTargetTimeT] = useState('0.05');
  const [historicalArrText, setHistoricalArrText] = useState(
    '22, 35, 29, 38, 24, 31, 27, 36, 30, 21'
  );
  const [historicalDepText, setHistoricalDepText] = useState(
    '5, 8, 12, 16, 20, 22, 24, 25, 26, 24'
  );

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const fetchMeta = async () => {
    try {
      const [evs, hist] = await Promise.all([api.listEvents(), api.getRiskHistory(10)]);
      setEvents(evs);
      setHistory(hist);
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    fetchMeta();
    handleCalculate(null, true);
  }, []);

  const parseOptionalInts = (txt) => {
    if (!txt.trim()) return null;
    return txt
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((t) => {
        const n = Number(t);
        if (!Number.isFinite(n) || n < 0) throw new Error(`Invalid historical count "${t}".`);
        return Math.round(n);
      });
  };

  const handleLoadEvent = async (evId) => {
    if (!evId) return;
    try {
      const ev = await api.getEvent(evId);
      setEventName(ev.name);
      setCapacityCt(String(ev.capacity));
      setIntervalMinutes(String(ev.interval_minutes));
      if (ev.records?.length) {
        const arr = ev.records.map((r) => r.arrivals);
        const dep = ev.records.map((r) => r.departures);
        const lastOcc = ev.records[ev.records.length - 1].occupancy;
        const avgArrMin =
          arr.reduce((a, b) => a + b, 0) / (arr.length * Number(ev.interval_minutes));
        const avgDepMin =
          dep.reduce((a, b) => a + b, 0) / (dep.length * Number(ev.interval_minutes));
        setCurrentOccupancy(String(lastOcc));
        setLambdaPerMin(avgArrMin.toFixed(2));
        setMuPerMin(avgDepMin.toFixed(2));
        setHistoricalArrText(arr.join(', '));
        setHistoricalDepText(dep.join(', '));
      }
      notify('info', `Loaded parameters from "${ev.name}".`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleCalculate = async (e, silent = false) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const ct = Number(capacityCt);
      const occ = Number(currentOccupancy);
      const lam = Number(lambdaPerMin);
      const mu = Number(muPerMin || 0);
      const dt = Number(intervalMinutes);
      const tVal = targetTimeT.trim() ? Number(targetTimeT) : null;

      if (!Number.isFinite(ct) || ct <= 0) throw new Error('Capacity Ct must be > 0.');
      if (!Number.isFinite(occ) || occ < 0) throw new Error('Current occupancy must be >= 0.');
      if (!Number.isFinite(lam) || lam < 0) throw new Error('Arrival rate λ must be >= 0.');
      if (!Number.isFinite(mu) || mu < 0) throw new Error('Departure rate μ must be >= 0.');
      if (!Number.isFinite(dt) || dt <= 0) throw new Error('Time interval must be > 0.');

      const histArr = parseOptionalInts(historicalArrText);
      const histDep = parseOptionalInts(historicalDepText);

      const res = await api.assessRisk({
        event_name: eventName.trim() || 'Congestion Risk Scenario',
        capacity_ct: Math.round(ct),
        current_occupancy: Math.round(occ),
        lambda_per_minute: lam,
        mu_per_minute: mu,
        interval_minutes: dt,
        target_time_t_minutes: tVal,
        historical_arrivals: histArr,
        historical_departures: histDep,
        horizon_intervals: 12,
        save_history: !silent,
      });
      setResult(res);
      if (!silent) {
        notify('success', 'Congestion risk calculated and stored.');
        fetchMeta();
      }
    } catch (err) {
      if (!silent) notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Congestion-Risk Assessment
          </h2>
          <p className="text-sm text-slate-500">
            Computes exceedance probability{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-xs">
              P(X &gt; Ct) = 1 - P(X ≤ Ct)
            </code>
            , net Skellam occupancy risk, and Exponential inter-arrival survival{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-xs">
              P(T &gt; t) = e^(-λt)
            </code>
            .
          </p>
        </div>

        <select
          onChange={(e) => handleLoadEvent(e.target.value)}
          defaultValue=""
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800"
        >
          <option value="">Load from Saved Event...</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
            </option>
          ))}
        </select>
      </div>

      {/* Form */}
      <form
        onSubmit={(e) => handleCalculate(e, false)}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Scenario / Event Name</label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Venue Capacity / Threshold (Ct)
            </label>
            <input
              type="number"
              min="1"
              value={capacityCt}
              onChange={(e) => setCapacityCt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Current Occupancy (O₀)
            </label>
            <input
              type="number"
              min="0"
              value={currentOccupancy}
              onChange={(e) => setCurrentOccupancy(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Arrival Rate λ (people / min)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={lambdaPerMin}
              onChange={(e) => setLambdaPerMin(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Departure Rate μ (people / min)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={muPerMin}
              onChange={(e) => setMuPerMin(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Interval Δt (minutes)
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
              Inter-arrival Target t (min)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={targetTimeT}
              onChange={(e) => setTargetTimeT(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Historical Arrivals (optional, comma-separated)
            </label>
            <input
              type="text"
              value={historicalArrText}
              onChange={(e) => setHistoricalArrText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Historical Departures (optional, comma-separated)
            </label>
            <input
              type="text"
              value={historicalDepText}
              onChange={(e) => setHistoricalDepText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              setEventName('Gate A Benchmark Scenario (λ=30/min, Ct=120)');
              setCapacityCt('120');
              setCurrentOccupancy('90');
              setLambdaPerMin('30');
              setMuPerMin('15');
              setIntervalMinutes('1');
              setTargetTimeT('0.05');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Benchmark (λ=30/min, Δt=1m, Ct=120)
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-semibold shadow-sm transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
            Calculate Congestion Risk
          </button>
        </div>
      </form>

      {result && (
        <>
          {/* Gauge + Key Probability Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Congestion Risk Gauge</h3>
                <p className="text-xs text-slate-500">Immediate next-interval risk assessment</p>
              </div>
              <RiskGauge
                percentage={result.risk_percentage}
                level={result.risk_level}
                color={result.risk_color}
              />
              <div
                className={`mt-3 rounded-xl border p-3 text-xs ${
                  result.risk_color === 'red'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : result.risk_color === 'orange'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <p className="font-bold">Suggested Action:</p>
                <p className="mt-0.5">{result.recommended_action}</p>
              </div>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <StatCard
                title="P(Occupancy > Ct) Next Interval"
                value={`${(result.occupancy_exceedance_prob * 100).toFixed(2)}%`}
                subtitle={`Exact Skellam/Poisson probability of exceeding Ct=${result.capacity_ct} from O₀=${result.current_occupancy}`}
                icon={ShieldAlert}
                accent={result.occupancy_exceedance_prob > 0.5 ? 'red' : 'blue'}
              />
              <StatCard
                title="Single-Interval Arrival P(X > Ct)"
                value={`${(result.arrival_exceedance_prob * 100).toFixed(4)}%`}
                subtitle={`Poisson(${result.lambda_per_interval}) arrival surge exceeding Ct=${result.capacity_ct}`}
                icon={Users}
                accent="navy"
              />
              <StatCard
                title="Expected Inter-Arrival Time (1/λ)"
                value={`${result.expected_inter_arrival_min} min`}
                subtitle={`≈ ${result.expected_inter_arrival_sec} sec | Survival P(T > ${result.target_time_t_minutes}m) = ${(result.survival_prob_t * 100).toFixed(2)}%`}
                icon={Clock}
                accent="blue"
              />
              <StatCard
                title="Predicted Next / Peak Crowd"
                value={`${result.predicted_occupancy} → ${result.expected_peak_crowd}`}
                subtitle={
                  result.time_to_capacity_min !== null
                    ? `Estimated time to capacity Ct: ${result.time_to_capacity_min} min`
                    : 'Net outflow (μ ≥ λ): occupancy is stable/decreasing'
                }
                icon={ShieldCheck}
                accent={result.horizon_peak_risk_percentage > 60 ? 'red' : 'green'}
              />
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Predicted Occupancy Trajectory */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  Predicted Occupancy Trajectory (Next 12 Intervals)
                </h3>
                <p className="text-xs text-slate-500">
                  Mean projected occupancy with 95% confidence bounds vs Threshold Ct = {result.capacity_ct}
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={result.projected_intervals}>
                    <defs>
                      <linearGradient id="projBand" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <ReferenceLine
                      y={result.capacity_ct}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: `Threshold Ct (${result.capacity_ct})`, fill: '#dc2626', fontSize: 11 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="ci_upper_95"
                      name="Upper 95% Bound"
                      stroke="#93c5fd"
                      fill="url(#projBand)"
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted_occupancy"
                      name="Predicted Occupancy"
                      stroke="#1d4ed8"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Exponential Inter-Arrival Survival Curve */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  Exponential Inter-Arrival Survival P(T &gt; t) = e^(-λt)
                </h3>
                <p className="text-xs text-slate-500">
                  Probability that time gap T between consecutive arrivals exceeds t minutes
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.exponential_curve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="t_seconds" unit="s" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="survival_prob"
                      name="Survival P(T > t)"
                      stroke="#0f172a"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* High-Risk Time Intervals Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                Projected Horizon Intervals &amp; High-Risk Windows ({result.high_risk_intervals.length}{' '}
                high-risk)
              </h3>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Horizon</th>
                    <th className="py-2.5 px-3">Predicted Occ.</th>
                    <th className="py-2.5 px-3">95% Band</th>
                    <th className="py-2.5 px-3">Utilization</th>
                    <th className="py-2.5 px-3">P(O &gt; Ct)</th>
                    <th className="py-2.5 px-3">Risk (%)</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.projected_intervals.map((row) => (
                    <tr
                      key={row.step}
                      className={row.risk_color === 'red' ? 'bg-red-50/50' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2 px-3 font-semibold text-slate-900">{row.time_label}</td>
                      <td className="py-2 px-3 font-bold">{row.predicted_occupancy}</td>
                      <td className="py-2 px-3 text-slate-500">
                        [{row.ci_lower_95}, {row.ci_upper_95}]
                      </td>
                      <td className="py-2 px-3">{row.utilization_pct}%</td>
                      <td className="py-2 px-3 font-mono">
                        {(row.exceedance_prob * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 px-3 font-bold">{row.risk_percentage}%</td>
                      <td className="py-2 px-3">
                        <RiskBadge level={row.risk_level} color={row.risk_color} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {history.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 mb-3">Recent Risk Assessments</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-2 px-3">Scenario</th>
                  <th className="py-2 px-3">Ct / Occ.</th>
                  <th className="py-2 px-3">λ / μ (/min)</th>
                  <th className="py-2 px-3">Risk (%)</th>
                  <th className="py-2 px-3">Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900">{h.event_name}</td>
                    <td className="py-2 px-3">
                      {h.threshold_ct} / {h.current_occupancy}
                    </td>
                    <td className="py-2 px-3 font-mono">
                      {h.lambda_per_minute} / {h.mu_per_minute}
                    </td>
                    <td className="py-2 px-3 font-bold">{h.risk_percentage}%</td>
                    <td className="py-2 px-3">
                      <RiskBadge level={h.risk_level} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
