import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { RiskBadge } from '../components/RiskBadge';
import { StatCard } from '../components/StatCard';

export function ReportsAnalytics({ notify }) {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadReport = async (evId) => {
    if (!evId) return;
    setLoading(true);
    try {
      const data = await api.getEventReport(evId);
      setReport(data);
    } catch (err) {
      setReport(null);
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.listEvents()
      .then((list) => {
        setEvents(list);
        const valid = list.find((e) => e.record_count >= 3) || list[0];
        if (valid) {
          setSelectedEventId(String(valid.id));
          loadReport(valid.id);
        }
      })
      .catch((err) => notify('error', err.message));
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reports &amp; Analytics</h2>
          <p className="text-sm text-slate-500">
            Generate event-wise analytical reports with arrival rate, predicted crowd, congestion risk,
            MAE, RMSE, and statistical validation. Export as PDF or CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedEventId}
            onChange={(e) => {
              setSelectedEventId(e.target.value);
              loadReport(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name} ({ev.record_count} intervals)
              </option>
            ))}
          </select>

          {selectedEventId && report && (
            <>
              <a
                href={api.getEventPdfUrl(selectedEventId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold shadow-sm"
              >
                <FileText className="w-4 h-4" />
                Export PDF Report
              </a>
              <a
                href={api.getEventAnalyticsCsvUrl(selectedEventId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold shadow-sm"
              >
                <Download className="w-4 h-4" />
                Export CSV Dataset
              </a>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : report ? (
        <>
          {/* Summary Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{report.event.name}</h3>
                <p className="text-xs text-slate-500">
                  Venue: {report.event.venue} · Date: {report.event.event_date} · Capacity:{' '}
                  {report.event.capacity} · Interval: {report.event.interval_minutes} min
                </p>
              </div>
              <RiskBadge level={report.risk.risk_level} color={report.risk.risk_color} size="lg" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <StatCard
                title="Arrival Rate (λ)"
                value={`${report.prediction.lambda_per_minute} /min`}
                subtitle={`Mean ${report.prediction.lambda_per_interval} / interval`}
                accent="blue"
              />
              <StatCard
                title="Predicted Peak Crowd"
                value={`${report.prediction.predicted_peak_crowd}`}
                subtitle={`Observed peak occupancy: ${report.peak_occupancy}`}
                accent="navy"
              />
              <StatCard
                title="Peak Congestion Risk"
                value={`${report.risk.risk_percentage}%`}
                subtitle={`P(O > Ct) = ${(report.risk.occupancy_exceedance_prob * 100).toFixed(2)}%`}
                accent={report.risk.risk_color}
              />
              <StatCard
                title="Probabilistic MAE / RMSE"
                value={`${report.comparative.probabilistic.mae} / ${report.comparative.probabilistic.rmse}`}
                subtitle={`Conv.: ${report.comparative.conventional.mae} / ${report.comparative.conventional.rmse}`}
                accent="blue"
              />
            </div>
          </div>

          {/* Trend & Occupancy Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h4 className="text-base font-bold text-slate-900 mb-3">
                Crowd Arrival Trends (Actual vs Probabilistic)
              </h4>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.comparative.comparison_series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="actual"
                      name="Observed Arrivals"
                      stroke="#0f172a"
                      strokeWidth={2.3}
                    />
                    <Line
                      type="monotone"
                      dataKey="probabilistic_pred"
                      name="Probabilistic Pred."
                      stroke="#2563eb"
                      strokeWidth={2.2}
                    />
                    <Line
                      type="monotone"
                      dataKey="conventional_pred"
                      name="Conventional Pred."
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeWidth={1.8}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h4 className="text-base font-bold text-slate-900 mb-3">
                Recorded Venue Occupancy Profile
              </h4>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={report.records}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="occupancy"
                      name="Occupancy"
                      stroke="#1d4ed8"
                      fill="#dbeafe"
                      strokeWidth={2.3}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Statistical Validation Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              Statistical Validation &amp; Risk Recommendation
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">Comparative &amp; GoF Findings</p>
                <p className="text-slate-700">{report.comparative.summary_text}</p>
                <p className="text-slate-600">{report.comparative.validation_explanation}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">Congestion Risk &amp; Action Plan</p>
                <p className="text-slate-700">
                  Expected Inter-Arrival Time: <strong>{report.risk.expected_inter_arrival_min} min</strong> (
                  {report.risk.expected_inter_arrival_sec} sec)
                </p>
                <p className="text-slate-700">
                  <strong>Action:</strong> {report.risk.recommended_action}
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Select an event with at least 3 recorded intervals to generate its analytical report.
        </div>
      )}
    </div>
  );
}
