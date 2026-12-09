import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  Edit3,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api/client';

export function DataManagement({ notify }) {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loading, setLoading] = useState(true);

  // Create Event Form
  const [newName, setNewName] = useState('');
  const [newVenue, setNewVenue] = useState('');
  const [newDate, setNewDate] = useState('2026-12-10');
  const [newInterval, setNewInterval] = useState('5');
  const [newCapacity, setNewCapacity] = useState('200');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // CSV Upload Form
  const [csvFile, setCsvFile] = useState(null);
  const [csvName, setCsvName] = useState('');
  const [csvVenue, setCsvVenue] = useState('');
  const [csvDate, setCsvDate] = useState('2026-12-10');
  const [csvInterval, setCsvInterval] = useState('5');
  const [csvCapacity, setCsvCapacity] = useState('200');
  const [uploading, setUploading] = useState(false);

  // Add Crowd Record Form
  const [recTime, setRecTime] = useState('10:00');
  const [recArrivals, setRecArrivals] = useState('25');
  const [recDepartures, setRecDepartures] = useState('5');
  const [recOccupancy, setRecOccupancy] = useState('');
  const [recPhase, setRecPhase] = useState('Entry');

  // Inline record edit state
  const [editingRecordId, setEditingRecordId] = useState(null);
  const [editRecordData, setEditRecordData] = useState({});

  const loadEvents = async (selectId = null) => {
    setLoading(true);
    try {
      const list = await api.listEvents();
      setEvents(list);
      const targetId = selectId || selectedEvent?.id || list[0]?.id;
      if (targetId) {
        const detail = await api.getEvent(targetId);
        setSelectedEvent(detail);
      } else {
        setSelectedEvent(null);
      }
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const handleSelectEvent = async (id) => {
    try {
      const detail = await api.getEvent(id);
      setSelectedEvent(detail);
      setEditingRecordId(null);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newVenue.trim()) {
      notify('error', 'Event name and venue are required.');
      return;
    }
    setCreating(true);
    try {
      const created = await api.createEvent({
        name: newName.trim(),
        venue: newVenue.trim(),
        event_date: newDate,
        interval_minutes: Number(newInterval),
        capacity: Number(newCapacity),
        description: newDesc.trim(),
        is_demo: false,
      });
      notify('success', `Created event "${created.name}".`);
      setNewName('');
      setNewVenue('');
      setNewDesc('');
      await loadEvents(created.id);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleCsvUpload = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      notify('error', 'Please select a CSV file to upload.');
      return;
    }
    if (!csvName.trim() || !csvVenue.trim()) {
      notify('error', 'Please provide an event name and venue for the CSV dataset.');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', csvFile);
      form.append('name', csvName.trim());
      form.append('venue', csvVenue.trim());
      form.append('event_date', csvDate);
      form.append('interval_minutes', csvInterval);
      form.append('capacity', csvCapacity);
      const created = await api.uploadEventCsv(form);
      notify('success', `Uploaded CSV dataset "${created.name}" (${created.records.length} intervals).`);
      setCsvFile(null);
      setCsvName('');
      setCsvVenue('');
      await loadEvents(created.id);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteEvent = async (id) => {
    try {
      await api.deleteEvent(id);
      notify('success', 'Event deleted from SQLite database.');
      await loadEvents();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleAddRecord = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;
    const arr = Number(recArrivals);
    const dep = Number(recDepartures || 0);
    if (!Number.isInteger(arr) || arr < 0 || !Number.isInteger(dep) || dep < 0) {
      notify('error', 'Arrivals and departures must be non-negative integers.');
      return;
    }
    try {
      await api.addCrowdRecord(selectedEvent.id, {
        time_label: recTime.trim() || `Int ${selectedEvent.records.length + 1}`,
        arrivals: arr,
        departures: dep,
        occupancy: recOccupancy.trim() !== '' ? Number(recOccupancy) : null,
        phase: recPhase,
      });
      notify('success', 'Crowd interval record saved.');
      await loadEvents(selectedEvent.id);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleSaveRecordEdit = async (recordId) => {
    try {
      await api.updateCrowdRecord(recordId, {
        time_label: editRecordData.time_label,
        arrivals: Number(editRecordData.arrivals),
        departures: Number(editRecordData.departures),
        occupancy: Number(editRecordData.occupancy),
        phase: editRecordData.phase,
      });
      notify('success', 'Interval record updated.');
      setEditingRecordId(null);
      await loadEvents(selectedEvent.id);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleDeleteRecord = async (recordId) => {
    try {
      await api.deleteCrowdRecord(recordId);
      notify('success', 'Interval record deleted.');
      await loadEvents(selectedEvent.id);
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">Event &amp; Crowd Data Management</h2>
        <p className="text-sm text-slate-500">
          Create campus events, record arrivals/departures/occupancy per interval, upload CSV datasets,
          and manage SQLite records.
        </p>
      </div>

      {/* Create Event + CSV Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateEvent}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            Add New Campus Event
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Event Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <input
              type="text"
              placeholder="Venue Name"
              value={newVenue}
              onChange={(e) => setNewVenue(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.5"
                min="0.1"
                placeholder="Δt (min)"
                value={newInterval}
                onChange={(e) => setNewInterval(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                title="Interval duration in minutes"
                required
              />
              <input
                type="number"
                min="1"
                placeholder="Capacity"
                value={newCapacity}
                onChange={(e) => setNewCapacity(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                title="Venue Capacity"
                required
              />
            </div>
          </div>
          <input
            type="text"
            placeholder="Description (optional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-semibold"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Create Event
          </button>
        </form>

        <form
          onSubmit={handleCsvUpload}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-blue-600" />
            Upload CSV Crowd Dataset
          </h3>
          <p className="text-xs text-slate-500">
            CSV columns: <code>arrivals</code> (required), optional{' '}
            <code>time_label, departures, occupancy, phase</code>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Dataset Event Name"
              value={csvName}
              onChange={(e) => setCsvName(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <input
              type="text"
              placeholder="Venue"
              value={csvVenue}
              onChange={(e) => setCsvVenue(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <input
              type="date"
              value={csvDate}
              onChange={(e) => setCsvDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.5"
                min="0.1"
                value={csvInterval}
                onChange={(e) => setCsvInterval(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                title="Interval minutes"
                required
              />
              <input
                type="number"
                min="1"
                value={csvCapacity}
                onChange={(e) => setCsvCapacity(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                title="Venue capacity"
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            />
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-sm font-semibold"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Import CSV
            </button>
          </div>
        </form>
      </div>

      {/* Stored Events List & Selected Event Interval Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3">
            <Database className="w-4 h-4 text-blue-600" />
            Stored Campus Events ({events.length})
          </h3>
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto my-6" />
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {events.map((ev) => {
                const active = selectedEvent?.id === ev.id;
                return (
                  <div
                    key={ev.id}
                    onClick={() => handleSelectEvent(ev.id)}
                    className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                      active
                        ? 'border-blue-500 bg-blue-50/70'
                        : 'border-slate-200 hover:border-blue-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{ev.name}</p>
                        <p className="text-xs text-slate-500">
                          {ev.venue} · {ev.event_date}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteEvent(ev.id);
                        }}
                        className="text-slate-400 hover:text-red-600 p-1"
                        title="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">
                        {ev.record_count} intervals
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">
                        Cap: {ev.capacity}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">
                        Δt: {ev.interval_minutes}m
                      </span>
                      {ev.is_demo ? (
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold">
                          Demo
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Interval Records Editor */}
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          {selectedEvent ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{selectedEvent.name}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedEvent.venue} · Capacity {selectedEvent.capacity} · Interval{' '}
                    {selectedEvent.interval_minutes} min
                  </p>
                </div>
                <a
                  href={api.getEventCsvUrl(selectedEvent.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </a>
              </div>

              {/* Add Crowd Record Form */}
              <form
                onSubmit={handleAddRecord}
                className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/70"
              >
                <input
                  type="text"
                  placeholder="Time (e.g. 10:15)"
                  value={recTime}
                  onChange={(e) => setRecTime(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  required
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Arrivals"
                  value={recArrivals}
                  onChange={(e) => setRecArrivals(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  required
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Departures"
                  value={recDepartures}
                  onChange={(e) => setRecDepartures(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Occ. (auto)"
                  value={recOccupancy}
                  onChange={(e) => setRecOccupancy(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  title="Leave blank to auto-calculate occupancy from previous interval + arrivals - departures"
                />
                <select
                  value={recPhase}
                  onChange={(e) => setRecPhase(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option>Arrival</option>
                  <option>Entry</option>
                  <option>Movement</option>
                  <option>Peak Congestion</option>
                  <option>Dissipation</option>
                  <option>Cleared</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  + Add Interval
                </button>
              </form>

              {/* Records Table */}
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <tr>
                      <th className="py-2 px-2.5">#</th>
                      <th className="py-2 px-2.5">Time</th>
                      <th className="py-2 px-2.5">Arrivals</th>
                      <th className="py-2 px-2.5">Departures</th>
                      <th className="py-2 px-2.5">Occupancy</th>
                      <th className="py-2 px-2.5">Phase</th>
                      <th className="py-2 px-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedEvent.records.map((r) => {
                      const isEditing = editingRecordId === r.id;
                      return (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="py-2 px-2.5">{r.interval_index}</td>
                          <td className="py-2 px-2.5 font-medium">
                            {isEditing ? (
                              <input
                                value={editRecordData.time_label}
                                onChange={(e) =>
                                  setEditRecordData({ ...editRecordData, time_label: e.target.value })
                                }
                                className="w-20 border rounded px-1.5 py-0.5"
                              />
                            ) : (
                              r.time_label
                            )}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-blue-700">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                value={editRecordData.arrivals}
                                onChange={(e) =>
                                  setEditRecordData({ ...editRecordData, arrivals: e.target.value })
                                }
                                className="w-16 border rounded px-1.5 py-0.5"
                              />
                            ) : (
                              r.arrivals
                            )}
                          </td>
                          <td className="py-2 px-2.5">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                value={editRecordData.departures}
                                onChange={(e) =>
                                  setEditRecordData({
                                    ...editRecordData,
                                    departures: e.target.value,
                                  })
                                }
                                className="w-16 border rounded px-1.5 py-0.5"
                              />
                            ) : (
                              r.departures
                            )}
                          </td>
                          <td className="py-2 px-2.5 font-semibold">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                value={editRecordData.occupancy}
                                onChange={(e) =>
                                  setEditRecordData({
                                    ...editRecordData,
                                    occupancy: e.target.value,
                                  })
                                }
                                className="w-16 border rounded px-1.5 py-0.5"
                              />
                            ) : (
                              r.occupancy
                            )}
                          </td>
                          <td className="py-2 px-2.5">
                            {isEditing ? (
                              <input
                                value={editRecordData.phase}
                                onChange={(e) =>
                                  setEditRecordData({ ...editRecordData, phase: e.target.value })
                                }
                                className="w-24 border rounded px-1.5 py-0.5"
                              />
                            ) : (
                              r.phase || '—'
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-right space-x-2">
                            {isEditing ? (
                              <>
                                <button
                                  onClick={() => handleSaveRecordEdit(r.id)}
                                  className="text-emerald-600 hover:text-emerald-800"
                                  title="Save"
                                >
                                  <Save className="w-4 h-4 inline" />
                                </button>
                                <button
                                  onClick={() => setEditingRecordId(null)}
                                  className="text-slate-400 hover:text-slate-700"
                                  title="Cancel"
                                >
                                  <X className="w-4 h-4 inline" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => {
                                    setEditingRecordId(r.id);
                                    setEditRecordData({ ...r });
                                  }}
                                  className="text-blue-600 hover:text-blue-800"
                                  title="Edit"
                                >
                                  <Edit3 className="w-4 h-4 inline" />
                                </button>
                                <button
                                  onClick={() => handleDeleteRecord(r.id)}
                                  className="text-red-500 hover:text-red-700"
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4 inline" />
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500 py-10 text-center">
              Select an event to view or edit interval records.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
