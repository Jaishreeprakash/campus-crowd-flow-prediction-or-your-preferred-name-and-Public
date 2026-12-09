import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  FlaskConical,
  Loader2,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { FlowCycle } from '../components/FlowCycle';
import { RiskBadge } from '../components/RiskBadge';
import { StatCard } from '../components/StatCard';

export function Dashboard({ onNavigate, onAlertsChange, notify }) {
  const [data, setData] = useState(null);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async (eventId = null) => {
    setLoading(true);
    try {
      const res = await api.getDashboardSummary(eventId);
      setData(res);
      if (res?.selected_event?.id) {
        setSelectedEventId(res.selected_event.id);
      }
      onAlertsChange?.(res?.high_risk_alerts || []);
    } catch (err) {
      notify('error', err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-72">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const events = data?.events || [];
  const selectedEvent = data?.selected_event;
  const kpis = data?.kpis;
  const status = data?.current_status;
  const series = data?.time_series || [];

  return (
    <div className="space-y-6">
      {/* Header Row & Dataset Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900">Campus Crowd Analytics Overview</h2>
            {selectedEvent && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  data?.is_demo
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                {data?.is_demo
                  ? 'Sample / Simulated Demo Dataset (Not Live Sensors)'
                  : 'User Recorded Event Dataset'}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Real-time probabilistic flow modeling, interval risk scoring, and event lifecycle monitoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {events.length > 0 && (
            <select
              value={selectedEventId || ''}
              onChange={(e) => {
                const id = Number(e.target.value);
                setSelectedEventId(id);
                loadDashboard(id);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.record_count} intervals)
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => onNavigate('prediction')}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-semibold shadow-sm transition-colors"
          >
            Start New Prediction
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!data?.has_data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <p className="text-slate-600 font-medium">
            No crowd interval data found for this event. Add records in Event &amp; Data Management.
          </p>
          <button
            onClick={() => onNavigate('data')}
            className="mt-4 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm font-semibold"
          >
            Go to Data Management
          </button>
        </div>
      ) : (
        <>
          {/* Top 4 KPI Statistic Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Total Crowd Count"
              value={kpis.total_crowd_count.toLocaleString()}
              subtitle={`Across ${series.length} intervals (${selectedEvent.interval_minutes} min each)`}
              icon={Users}
              accent="navy"
            />
            <StatCard
              title="Average Arrival Rate (λ)"
              value={`${kpis.avg_arrival_rate_per_min} /min`}
              subtitle={`Mean ${kpis.avg_arrival_rate_per_interval} arrivals per ${selectedEvent.interval_minutes}-min interval`}
              icon={Activity}
              accent="blue"
            />
            <StatCard
              title="Predicted Peak Crowd"
              value={`${kpis.predicted_peak_crowd} arr/int`}
              subtitle={`Peak observed occupancy: ${kpis.peak_observed_occupancy} / ${selectedEvent.capacity} cap`}
              icon={TrendingUp}
              accent="blue"
            />
            <StatCard
              title="Congestion Risk (%)"
              value={`${kpis.congestion_risk_pct}%`}
              subtitle={`Peak event risk: ${kpis.peak_event_risk_pct}% (${kpis.peak_event_risk_level})`}
              icon={ShieldAlert}
              accent={kpis.congestion_risk_color}
              badge={
                <RiskBadge
                  level={kpis.congestion_risk_level}
                  color={kpis.congestion_risk_color}
                />
              }
            />
          </div>

          {/* Current Crowd Status Banner + High-Risk Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Current Crowd Status (Latest Interval: {status.latest_time_label})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedEvent.venue} · {selectedEvent.event_date} · Stage: {status.latest_phase}
                  </p>
                </div>
                <RiskBadge level={status.risk_level} color={status.risk_color} size="lg" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">Latest Arrivals</p>
                  <p className="text-lg font-bold text-slate-900 mt-1">{status.latest_arrivals}</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">Latest Departures</p>
                  <p className="text-lg font-bold text-slate-900 mt-1">{status.latest_departures}</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">Latest Occupancy</p>
                  <p className="text-lg font-bold text-slate-900 mt-1">
                    {status.latest_occupancy} <span className="text-xs font-normal text-slate-500">/ {status.capacity}</span>
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">Capacity Util.</p>
                  <p className="text-lg font-bold text-slate-900 mt-1">{status.utilization_pct}%</p>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-slate-900 text-slate-100 px-4 py-3 text-xs flex items-center justify-between gap-3">
                <span>
                  <strong className="text-blue-300">Operational Guidance:</strong>{' '}
                  {status.recommended_action}
                </span>
                <button
                  onClick={() => onNavigate('risk')}
                  className="shrink-0 text-blue-300 hover:text-white font-semibold underline"
                >
                  Open Risk Module
                </button>
              </div>
            </div>

            {/* High-Risk Time Interval Alerts */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  High-Risk Interval Alerts
                </h3>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {data.high_risk_alerts.length}
                </span>
              </div>
              <div className="flex-1 space-y-2.5 max-h-52 overflow-y-auto pr-1">
                {data.high_risk_alerts.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-xs text-slate-500 py-6">
                    All recorded intervals remained within safe capacity limits.
                  </div>
                ) : (
                  data.high_risk_alerts.map((alert, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold text-red-900">
                        <span>Interval {alert.time_label}</span>
                        <span>{alert.risk_percentage}%</span>
                      </div>
                      <p className="text-red-700 mt-1">{alert.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Crowd Flow Cycle Visualization */}
          <FlowCycle stages={data.flow_cycle} />

          {/* 4 Interactive Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1. Crowd Arrivals Over Time */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">Crowd Arrivals Over Time</h3>
                <p className="text-xs text-slate-500">Observed interval arrivals across event timeline</p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="observed_arrivals"
                      name="Observed Arrivals"
                      stroke="#1d4ed8"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="departures"
                      name="Departures"
                      stroke="#64748b"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 2. Predicted vs Observed Crowd Count */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  Predicted vs Observed Crowd Count
                </h3>
                <p className="text-xs text-slate-500">
                  Stationary Poisson (λ̄) and Adaptive Poisson-Gamma λ(t) vs actual arrivals
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="observed_arrivals"
                      name="Observed"
                      stroke="#0f172a"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted_adaptive"
                      name="Probabilistic λ(t)"
                      stroke="#2563eb"
                      strokeWidth={2.2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted_poisson"
                      name="Mean Poisson λ̄"
                      stroke="#f59e0b"
                      strokeWidth={1.8}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Crowd Occupancy Distribution (Area Chart) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  Crowd Occupancy Distribution
                </h3>
                <p className="text-xs text-slate-500">
                  Cumulative venue occupancy vs threshold capacity (Ct = {selectedEvent.capacity})
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series}>
                    <defs>
                      <linearGradient id="occGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <ReferenceLine
                      y={selectedEvent.capacity}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: `Capacity (${selectedEvent.capacity})`, fill: '#dc2626', fontSize: 11 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="occupancy"
                      name="Venue Occupancy"
                      stroke="#1d4ed8"
                      strokeWidth={2.5}
                      fill="url(#occGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 4. Congestion Risk Over Time (Bar Chart) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  Congestion Risk Over Time (%)
                </h3>
                <p className="text-xs text-slate-500">
                  Green: Low (0–30%) · Orange: Moderate (31–60%) · Red: High (61–100%)
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="risk_percentage" name="Risk (%)" radius={[6, 6, 0, 0]}>
                      {series.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.risk_color === 'red'
                              ? '#dc2626'
                              : entry.risk_color === 'orange'
                              ? '#f59e0b'
                              : '#10b981'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent Event & Prediction Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  Recent Prediction Runs
                </h3>
                <button
                  onClick={() => onNavigate('prediction')}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Run New →
                </button>
              </div>
              {data.recent_predictions?.length ? (
                <div className="divide-y divide-slate-100">
                  {data.recent_predictions.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{p.event_name}</p>
                        <p className="text-slate-500">{p.venue_name}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-blue-700">λ = {p.lambda_per_minute}/min</p>
                        <p className="text-slate-500">Peak: {p.predicted_peak_arrivals}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4">
                  No prediction runs saved yet. Use Crowd-Flow Prediction to run and store predictions.
                </p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  Recent Risk Assessments
                </h3>
                <button
                  onClick={() => onNavigate('risk')}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Assess Risk →
                </button>
              </div>
              {data.recent_risks?.length ? (
                <div className="divide-y divide-slate-100">
                  {data.recent_risks.map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{r.event_name}</p>
                        <p className="text-slate-500">Threshold Ct = {r.threshold_ct}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{r.risk_percentage}%</span>
                        <RiskBadge level={r.risk_level} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4">
                  No risk assessments saved yet. Use Congestion-Risk Assessment to evaluate congestion risk.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
