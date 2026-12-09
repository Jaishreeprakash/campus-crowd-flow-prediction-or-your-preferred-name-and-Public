from datetime import datetime
from typing import List

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from app.database import db_session, seed_demo_data
from app.schemas import CrowdRecordIn, EventCreate, EventUpdate, RecordUpdate, SettingsUpdate
from app.services.csv_utils import parse_crowd_csv, rows_to_csv

router = APIRouter(prefix="/api", tags=["Data Management & Settings"])


@router.get("/events")
def list_events():
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT e.*,
                   COUNT(r.id) AS record_count,
                   COALESCE(SUM(r.arrivals), 0) AS total_arrivals,
                   COALESCE(MAX(r.occupancy), 0) AS peak_occupancy
            FROM events e
            LEFT JOIN crowd_records r ON r.event_id = e.id
            GROUP BY e.id
            ORDER BY e.id DESC
            """
        ).fetchall()
        return [dict(row) for row in rows]


@router.get("/events/{event_id}")
def get_event_detail(event_id: int):
    with db_session() as conn:
        ev = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Event not found.")
        records = conn.execute(
            "SELECT * FROM crowd_records WHERE event_id = ? ORDER BY interval_index ASC, id ASC",
            (event_id,),
        ).fetchall()
        result = dict(ev)
        result["records"] = [dict(r) for r in records]
        return result


@router.post("/events", status_code=201)
def create_event(payload: EventCreate):
    now = datetime.utcnow().isoformat() + "Z"
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO events (name, venue, event_date, interval_minutes, capacity, description, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                payload.venue.strip(),
                payload.event_date.strip(),
                payload.interval_minutes,
                payload.capacity,
                payload.description.strip(),
                1 if payload.is_demo else 0,
                now,
            ),
        )
        event_id = cur.lastrowid

        if payload.records:
            running_occ = 0
            for idx, rec in enumerate(payload.records, start=1):
                if rec.occupancy is not None:
                    occ = rec.occupancy
                    running_occ = occ
                else:
                    running_occ = max(0, running_occ + rec.arrivals - rec.departures)
                    occ = running_occ
                conn.execute(
                    """
                    INSERT INTO crowd_records (event_id, interval_index, time_label, arrivals, departures, occupancy, phase)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        event_id,
                        rec.interval_index or idx,
                        rec.time_label,
                        rec.arrivals,
                        rec.departures,
                        occ,
                        rec.phase,
                    ),
                )

    return get_event_detail(event_id)


@router.put("/events/{event_id}")
def update_event(event_id: int, payload: EventUpdate):
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Event not found.")

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return get_event_detail(event_id)

        fields = []
        values = []
        for k, v in updates.items():
            fields.append(f"{k} = ?")
            values.append(v.strip() if isinstance(v, str) else v)
        values.append(event_id)

        conn.execute(f"UPDATE events SET {', '.join(fields)} WHERE id = ?", tuple(values))
    return get_event_detail(event_id)


@router.delete("/events/{event_id}")
def delete_event(event_id: int):
    with db_session() as conn:
        cur = conn.execute("DELETE FROM events WHERE id = ?", (event_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Event not found.")
    return {"deleted": True, "event_id": event_id}


@router.post("/events/{event_id}/records", status_code=201)
def add_crowd_record(event_id: int, payload: CrowdRecordIn):
    with db_session() as conn:
        ev = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Event not found.")

        last = conn.execute(
            "SELECT interval_index, occupancy FROM crowd_records WHERE event_id = ? ORDER BY interval_index DESC, id DESC LIMIT 1",
            (event_id,),
        ).fetchone()
        next_idx = payload.interval_index or ((last["interval_index"] + 1) if last else 1)
        prev_occ = last["occupancy"] if last else 0
        occ = (
            payload.occupancy
            if payload.occupancy is not None
            else max(0, prev_occ + payload.arrivals - payload.departures)
        )

        cur = conn.execute(
            """
            INSERT INTO crowd_records (event_id, interval_index, time_label, arrivals, departures, occupancy, phase)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (event_id, next_idx, payload.time_label, payload.arrivals, payload.departures, occ, payload.phase),
        )
        rec = conn.execute("SELECT * FROM crowd_records WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(rec)


@router.put("/records/{record_id}")
def update_crowd_record(record_id: int, payload: RecordUpdate):
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM crowd_records WHERE id = ?", (record_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Crowd record not found.")

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return dict(existing)

        fields = [f"{k} = ?" for k in updates.keys()]
        values = [v.strip() if isinstance(v, str) else v for v in updates.values()]
        values.append(record_id)
        conn.execute(f"UPDATE crowd_records SET {', '.join(fields)} WHERE id = ?", tuple(values))
        updated = conn.execute("SELECT * FROM crowd_records WHERE id = ?", (record_id,)).fetchone()
        return dict(updated)


@router.delete("/records/{record_id}")
def delete_crowd_record(record_id: int):
    with db_session() as conn:
        cur = conn.execute("DELETE FROM crowd_records WHERE id = ?", (record_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Crowd record not found.")
    return {"deleted": True, "record_id": record_id}


@router.post("/events/upload-csv", status_code=201)
async def upload_event_csv(
    file: UploadFile = File(...),
    name: str = Form(...),
    venue: str = Form(...),
    event_date: str = Form(...),
    interval_minutes: float = Form(1.0),
    capacity: int = Form(120),
    description: str = Form(""),
):
    if interval_minutes <= 0:
        raise HTTPException(status_code=400, detail="Interval minutes must be > 0.")
    if capacity <= 0:
        raise HTTPException(status_code=400, detail="Venue capacity must be > 0.")

    raw_bytes = await file.read()
    try:
        parsed_rows = parse_crowd_csv(raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    now = datetime.utcnow().isoformat() + "Z"
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO events (name, venue, event_date, interval_minutes, capacity, description, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (name.strip(), venue.strip(), event_date.strip(), interval_minutes, capacity, description.strip(), now),
        )
        event_id = cur.lastrowid
        for r in parsed_rows:
            conn.execute(
                """
                INSERT INTO crowd_records (event_id, interval_index, time_label, arrivals, departures, occupancy, phase)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    r["interval_index"],
                    r["time_label"],
                    r["arrivals"],
                    r["departures"],
                    r["occupancy"],
                    r["phase"],
                ),
            )

    return get_event_detail(event_id)


@router.get("/events/{event_id}/csv")
def download_event_csv(event_id: int):
    with db_session() as conn:
        ev = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Event not found.")
        records = conn.execute(
            "SELECT interval_index, time_label, arrivals, departures, occupancy, phase FROM crowd_records WHERE event_id = ? ORDER BY interval_index ASC",
            (event_id,),
        ).fetchall()

    csv_text = rows_to_csv(
        ["interval_index", "time_label", "arrivals", "departures", "occupancy", "phase"],
        [[r["interval_index"], r["time_label"], r["arrivals"], r["departures"], r["occupancy"], r["phase"]] for r in records],
    )
    filename = f"event_{event_id}_crowd_data.csv"
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/settings")
def get_settings():
    with db_session() as conn:
        rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
        return {r["key"]: r["value"] for r in rows}


@router.put("/settings")
def update_settings(payload: SettingsUpdate):
    with db_session() as conn:
        for k, v in payload.settings.items():
            conn.execute(
                "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (k, str(v)),
            )
    return get_settings()


@router.post("/demo/reset")
def reset_demo_datasets():
    seed_demo_data(force=True)
    return {"reset": True, "message": "Demo datasets have been restored."}
