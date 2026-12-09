import React, { useEffect, useState } from 'react';
import { Loader2, RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react';
import { api } from '../api/client';

export function Settings({ notify, onSettingsSaved }) {
  const [form, setForm] = useState({
    campus_name: 'University Campus Crowd Analytics',
    operator_name: 'Campus Operations',
    significance_alpha: '0.05',
    low_risk_max: '30',
    moderate_risk_max: '60',
    default_interval_minutes: '1',
    default_venue_capacity: '120',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    api.getSettings()
      .then((data) => setForm((prev) => ({ ...prev, ...data })))
      .catch((err) => notify('error', err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    const low = Number(form.low_risk_max);
    const mod = Number(form.moderate_risk_max);
    if (!Number.isFinite(low) || !Number.isFinite(mod) || low <= 0 || mod <= low || mod >= 100) {
      notify('error', 'Risk thresholds must satisfy 0 < Low Max < Moderate Max < 100.');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      onSettingsSaved?.(updated);
      notify('success', 'System settings saved to SQLite.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetDemoData();
      notify('success', 'Demo datasets restored successfully.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <SettingsIcon className="w-5 h-5 text-blue-600" />
          Platform Settings &amp; Risk Thresholds
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure global statistical significance levels, congestion risk classification bounds, and
          campus metadata.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Campus / System Label</label>
            <input
              type="text"
              value={form.campus_name}
              onChange={(e) => setForm({ ...form, campus_name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Operator / Team Name</label>
            <input
              type="text"
              value={form.operator_name}
              onChange={(e) => setForm({ ...form, operator_name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Significance Level (α)
            </label>
            <select
              value={form.significance_alpha}
              onChange={(e) => setForm({ ...form, significance_alpha: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            >
              <option value="0.01">0.01</option>
              <option value="0.05">0.05</option>
              <option value="0.10">0.10</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Interval Duration (min)
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={form.default_interval_minutes}
              onChange={(e) => setForm({ ...form, default_interval_minutes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Low Risk Upper Bound (%)
            </label>
            <input
              type="number"
              min="1"
              max="98"
              value={form.low_risk_max}
              onChange={(e) => setForm({ ...form, low_risk_max: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Moderate Risk Upper Bound (%)
            </label>
            <input
              type="number"
              min="2"
              max="99"
              value={form.moderate_risk_max}
              onChange={(e) => setForm({ ...form, moderate_risk_max: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Settings
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Restore Demo Datasets</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Resets SQLite event tables back to the 3 initial sample/simulated campus events.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDemo}
          disabled={resetting}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 px-4 py-2 text-xs font-semibold shrink-0"
        >
          {resetting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RotateCcw className="w-4 h-4" />
          )}
          Reset Demo Data
        </button>
      </div>
    </div>
  );
}
