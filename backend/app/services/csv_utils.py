import csv
import io
from typing import Any, Dict, List


def parse_crowd_csv(content: bytes) -> List[Dict[str, Any]]:
    """
    Parse an uploaded CSV dataset into validated crowd interval records.
    Expected columns (case-insensitive):
      - required: arrivals (or observed_arrivals / count / crowd_count)
      - optional: time_label (or time / timestamp / interval), departures, occupancy, phase
    """
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = content.decode("latin-1")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValueError("Uploaded CSV file has no header row or is empty.")

    normalized_fields = {f.strip().lower(): f for f in reader.fieldnames if f}

    arrival_col = None
    for candidate in ("arrivals", "observed_arrivals", "arrival_count", "count", "crowd_count"):
        if candidate in normalized_fields:
            arrival_col = normalized_fields[candidate]
            break

    if not arrival_col:
        raise ValueError(
            "CSV must contain an 'arrivals' (or 'observed_arrivals' / 'count') column. "
            f"Found columns: {', '.join(reader.fieldnames)}"
        )

    time_col = next(
        (normalized_fields[c] for c in ("time_label", "time", "timestamp", "interval") if c in normalized_fields),
        None,
    )
    dep_col = next(
        (normalized_fields[c] for c in ("departures", "departure_count", "exits") if c in normalized_fields),
        None,
    )
    occ_col = next(
        (normalized_fields[c] for c in ("occupancy", "current_occupancy", "crowd_level") if c in normalized_fields),
        None,
    )
    phase_col = normalized_fields.get("phase")

    rows: List[Dict[str, Any]] = []
    running_occ = 0

    for idx, raw_row in enumerate(reader, start=1):
        arr_raw = (raw_row.get(arrival_col) or "").strip()
        if arr_raw == "":
            raise ValueError(f"Row {idx}: missing arrival count.")
        try:
            arrivals = int(float(arr_raw))
        except ValueError:
            raise ValueError(f"Row {idx}: invalid arrival count '{arr_raw}' (must be an integer).")
        if arrivals < 0:
            raise ValueError(f"Row {idx}: arrival count cannot be negative ({arrivals}).")

        departures = 0
        if dep_col and (raw_row.get(dep_col) or "").strip() != "":
            dep_raw = raw_row[dep_col].strip()
            try:
                departures = int(float(dep_raw))
            except ValueError:
                raise ValueError(f"Row {idx}: invalid departure count '{dep_raw}'.")
            if departures < 0:
                raise ValueError(f"Row {idx}: departure count cannot be negative ({departures}).")

        if occ_col and (raw_row.get(occ_col) or "").strip() != "":
            occ_raw = raw_row[occ_col].strip()
            try:
                occupancy = int(float(occ_raw))
            except ValueError:
                raise ValueError(f"Row {idx}: invalid occupancy value '{occ_raw}'.")
            if occupancy < 0:
                raise ValueError(f"Row {idx}: occupancy cannot be negative ({occupancy}).")
            running_occ = occupancy
        else:
            running_occ = max(0, running_occ + arrivals - departures)
            occupancy = running_occ

        time_label = (
            raw_row[time_col].strip()
            if (time_col and raw_row.get(time_col) and raw_row[time_col].strip())
            else f"Interval {idx}"
        )
        phase = (raw_row.get(phase_col) or "").strip() if phase_col else ""

        rows.append(
            {
                "interval_index": idx,
                "time_label": time_label,
                "arrivals": arrivals,
                "departures": departures,
                "occupancy": occupancy,
                "phase": phase,
            }
        )

    if not rows:
        raise ValueError("CSV file contains headers but no data rows.")
    return rows


def rows_to_csv(headers: List[str], rows: List[List[Any]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(rows)
    return buf.getvalue()
