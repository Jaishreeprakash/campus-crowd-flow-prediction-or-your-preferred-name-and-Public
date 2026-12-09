import React, { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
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
import { StatCard } from '../components/StatCard';

const SAMPLE_ARRIVALS_TEXT = '22, 35, 29, 38, 24, 31, 27, 36, 30, 21, 33, 28, 34, 25, 40, 29, 26, 32, 37, 23';

export function CrowdPrediction({ notify }) {
  const [events, setEvents] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');

  const [eventName, setEventName] = useState('[Demo] Gate A Benchmark Arrival Stream');
  const [venueName, setVenueName] = useState('Main Auditorium Entrance Gate A');
  const [eventDate, setEventDate] = useState('2026-10-15');
  const [intervalMinutes, setIntervalMinutes] = useState('1');
  const [numIntervals, setNumIntervals] = useState('24');
  const [venueCapacity, setVenueCapacity] = useState('120');
  const [arrivalsText, setArrivalsText] = useState(SAMPLE_ARRIVALS_TEXT);
  const [timeLabels, setTimeLabels] = useState(null);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const fetchMeta = async () => {
    try {
      const [evs, hist] = await Promise.all([api.listEvents(), api.getPredictionHistory(10)]);
      setEvents(evs);
      setHistory(hist);
    } catch {
      // handled silently on init
    }
  };

  useEffect(() => {
    fetchMeta();
    // Run benchmark calculation on initial mount so user immediately sees live output
    handleRunPrediction(null, true);
  }, []);

  const parseArrivals = (txt) => {
    const tokens = txt
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!tokens.length) {
      throw new Error('Please enter at least one observed crowd arrival count.');
    }
    const nums = tokens.map((t, idx) => {
      const val = Number(t);
      if (!Number.isFinite(val) || !Number.isInteger(val) || val < 0) {
        throw new Error(`Invalid arrival count "${t}" at position ${idx + 1}. Use non-negative integers.`);
      }
      return val;
    });
    return nums;
  };

  const handleLoadFromEvent = async (evId) => {
    setSelectedEventId(evId);
    if (!evId) return;
    try {
      const ev = await api.getEvent(evId);
      setEventName(ev.name);
      setVenueName(ev.venue);
      setEventDate(ev.event_date);
      setIntervalMinutes(String(ev.interval_minutes));
      setVenueCapacity(String(ev.capacity));
      if (ev.records?.length) {
        setArrivalsText(ev.records.map((r) => r.arrivals).join(', '));
        setNumIntervals(String(ev.records.length));
        setTimeLabels(ev.records.map((r) => r.time_label));
      } else {
        setTimeLabels(null);
      }
      notify('info', `Loaded "${ev.name}" into prediction form.`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const parsed = await api.parsePredictionCsv(form);
      setArrivalsText(parsed.observed_arrivals.join(', '));
      setNumIntervals(String(parsed.row_count));
      setTimeLabels(parsed.time_labels);
      notify('success', `Imported ${parsed.row_count} intervals from ${file.name}.`);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRunPrediction = async (e, silent = false) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const observed = parseArrivals(arrivalsText);
      const intMin = Number(intervalMinutes);
      const cap = Number(venueCapacity);
      const nInt = Number(numIntervals);

      if (!eventName.trim() || !venueName.trim()) {
        throw new Error('Event name and venue name are required.');
      }
      if (!Number.isFinite(intMin) || intMin <= 0) {
        throw new Error('Time interval must be greater than 0 minutes.');
      }
      if (!Number.isFinite(cap) || cap <= 0) {
        throw new Error('Venue capacity must be a positive integer.');
      }
      if (!Number.isFinite(nInt) || nInt < observed.length) {
        throw new Error(
          `Number of time intervals (${nInt}) must be at least the number of observed intervals (${observed.length}).`
        );
      }

      const res = await api.runPrediction({
        event_id: selectedEventId ? Number(selectedEventId) : null,
        event_name: eventName.trim(),
        venue_name: venueName.trim(),
        event_date: eventDate,
        interval_minutes: intMin,
        observed_arrivals: observed,
        num_intervals: nInt,
        venue_capacity: cap,
        time_labels: timeLabels,
        save_history: !silent,
      });
      setResult(res);
      if (!silent) {
        notify('success', 'Poisson crowd-flow prediction generated and saved.');
        fetchMeta();
      }
    } catch (err) {
      if (!silent) notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadHistoryItem = async (id) => {
    try {
      const res = await api.getPredictionById(id);
      setResult(res);
      notify('info', `Loaded saved prediction #${id}.`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Probabilistic Crowd-Flow Prediction
          </h2>
          <p className="text-sm text-slate-500">
            Models interval arrivals using the Poisson distribution{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-xs">
              P(X = x) = (e^-λ · λ^x) / x!
            </code>{' '}
            with rate estimation in consistent people/minute units.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedEventId}
            onChange={(e) => handleLoadFromEvent(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="">Load Saved Event Dataset...</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors">
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload CSV
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => handleRunPrediction(e, false)}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Event Name</label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Venue Name</label>
            <input
              type="text"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Event Date</label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Interval (minutes)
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
              Number of Time Intervals (incl. forecast)
            </label>
            <input
              type="number"
              min="1"
              max="500"
              value={numIntervals}
              onChange={(e) => setNumIntervals(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Venue Capacity (people)
            </label>
            <input
              type="number"
              min="1"
              value={venueCapacity}
              onChange={(e) => setVenueCapacity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              required
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-700">
              Observed Crowd Arrivals (comma-separated counts per interval)
            </label>
            <button
              type="button"
              onClick={() => {
                setArrivalsText(SAMPLE_ARRIVALS_TEXT);
                setIntervalMinutes('1');
                setNumIntervals('24');
                setVenueCapacity('120');
                setTimeLabels(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Reset to λ=30/min Benchmark
            </button>
          </div>
          <textarea
            rows={2}
            value={arrivalsText}
            onChange={(e) => {
              setArrivalsText(e.target.value);
              setTimeLabels(null);
            }}
            placeholder="e.g. 22, 35, 29, 38, 24, 31..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
            required
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Formula: λ<sub>interval</sub> = Total Observed Arrivals / Observed Intervals · λ
            <sub>rate</sub> = λ<sub>interval</sub> / Δt
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-semibold shadow-sm transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Generate Crowd Prediction
          </button>
        </div>
      </form>

      {/* Prediction Results */}
      {result && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Arrival Rate (λ / min)"
              value={`${result.lambda_per_minute} /min`}
              subtitle={`λ = ${result.lambda_per_interval} arrivals per ${result.interval_minutes}-min interval`}
              icon={Activity}
              accent="blue"
            />
            <StatCard
              title="Total Observed Arrivals"
              value={result.total_observed_arrivals.toLocaleString()}
              subtitle={`Across ${result.observed_intervals} observed intervals`}
              icon={FileSpreadsheet}
              accent="navy"
            />
            <StatCard
              title="Predicted Peak Arrivals"
              value={`${result.predicted_peak_crowd}`}
              subtitle={`95th pct Poisson bound: ${result.poisson_p95_bound} arrivals/int`}
              icon={Sparkles}
              accent="blue"
            />
            <StatCard
              title="95% Poisson Interval"
              value={`${result.ci_95_range[0]} – ${result.ci_95_range[1]}`}
              subtitle={`Dispersion s²/λ̄ = ${result.dispersion_index}`}
              icon={Activity}
              accent={result.dispersion_index > 1.5 ? 'orange' : 'green'}
            />
          </div>

          <div className="rounded-2xl bg-slate-900 text-slate-100 px-5 py-3.5 text-xs leading-relaxed">
            <strong className="text-blue-300">Model Assumption Check:</strong>{' '}
            {result.assumptions_note}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Predicted Crowd-Flow Over Time
                  </h3>
                  <p className="text-xs text-slate-500">
                    Observed arrivals vs Stationary Poisson (λ̄) and Adaptive λ(t)
                  </p>
                </div>
                {result.prediction_id && (
                  <a
                    href={api.getPredictionCsvUrl(result.prediction_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </a>
                )}
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.interval_predictions}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time_label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="observed_arrivals"
                      name="Observed Arrivals"
                      stroke="#0f172a"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted_adaptive"
                      name="Adaptive Poisson λ(t)"
                      stroke="#2563eb"
                      strokeWidth={2.2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted_poisson"
                      name="Stationary Poisson λ̄"
                      stroke="#f59e0b"
                      strokeWidth={1.8}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  Poisson Probability Distribution P(X = x)
                </h3>
                <p className="text-xs text-slate-500">
                  Exact probability of x people arriving in one {result.interval_minutes}-minute interval
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={result.probability_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="x" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      formatter={(value, name) =>
                        name === 'PMF (%)' ? [`${value}%`, name] : [value, name]
                      }
                    />
                    <Legend />
                    <Bar
                      dataKey="percentage"
                      name="PMF (%)"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Interval Prediction Table & Probability Table */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Detailed Interval Prediction Results
                </h3>
                {result.prediction_id && (
                  <a
                    href={api.getPredictionCsvUrl(result.prediction_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download CSV
                  </a>
                )}
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Interval</th>
                      <th className="py-2.5 px-3">Observed</th>
                      <th className="py-2.5 px-3">Poisson (λ̄)</th>
                      <th className="py-2.5 px-3">Adaptive λ(t)</th>
                      <th className="py-2.5 px-3">95% Bounds</th>
                      <th className="py-2.5 px-3">P(X = obs)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.interval_predictions.map((row) => (
                      <tr
                        key={row.interval_index}
                        className={row.is_forecast ? 'bg-blue-50/40' : 'hover:bg-slate-50'}
                      >
                        <td className="py-2 px-3 font-medium">{row.interval_index}</td>
                        <td className="py-2 px-3 font-semibold text-slate-800">
                          {row.time_label}
                          {row.is_forecast && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                              Forecast
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {row.observed_arrivals !== null ? row.observed_arrivals : '—'}
                        </td>
                        <td className="py-2 px-3">{row.predicted_poisson}</td>
                        <td className="py-2 px-3 font-semibold text-blue-700">
                          {row.predicted_adaptive}
                        </td>
                        <td className="py-2 px-3 text-slate-500">
                          [{row.ci_lower_95}, {row.ci_upper_95}]
                        </td>
                        <td className="py-2 px-3 font-mono">
                          {row.pmf_at_observed !== null ? row.pmf_at_observed : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-3">
                Poisson PMF &amp; CDF Lookup
              </h3>
              <div className="overflow-y-auto max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <tr>
                      <th className="py-2 px-2.5">x</th>
                      <th className="py-2 px-2.5">P(X = x)</th>
                      <th className="py-2 px-2.5">P(X ≤ x)</th>
                      <th className="py-2 px-2.5">P(X &gt; x)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {result.probability_distribution.map((row) => (
                      <tr key={row.x} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-bold text-slate-900">{row.x}</td>
                        <td className="py-1.5 px-2.5">{row.pmf}</td>
                        <td className="py-1.5 px-2.5">{row.cdf}</td>
                        <td className="py-1.5 px-2.5 text-blue-700">{row.exceedance_prob}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Prediction History */}
      {history.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-blue-600" />
            Saved Prediction History
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-2 px-3">Event</th>
                  <th className="py-2 px-3">Venue</th>
                  <th className="py-2 px-3">λ (/min)</th>
                  <th className="py-2 px-3">Peak Pred.</th>
                  <th className="py-2 px-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900">{h.event_name}</td>
                    <td className="py-2 px-3 text-slate-600">{h.venue_name}</td>
                    <td className="py-2 px-3 font-mono">{h.lambda_per_minute}</td>
                    <td className="py-2 px-3">{h.predicted_peak_arrivals}</td>
                    <td className="py-2 px-3 flex items-center gap-2">
                      <button
                        onClick={() => handleLoadHistoryItem(h.id)}
                        className="text-blue-600 hover:underline font-semibold"
                      >
                        View
                      </button>
                      <a
                        href={api.getPredictionCsvUrl(h.id)}
                        className="text-slate-600 hover:underline"
                      >
                        CSV
                      </a>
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
