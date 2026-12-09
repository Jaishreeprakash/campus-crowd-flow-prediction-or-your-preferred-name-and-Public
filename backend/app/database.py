import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from typing import Generator

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "crowd_analytics.db")


def get_connection(db_path: str = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session(db_path: str = DB_PATH) -> Generator[sqlite3.Connection, None, None]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: str = DB_PATH) -> None:
    with db_session(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                venue TEXT NOT NULL,
                event_date TEXT NOT NULL,
                interval_minutes REAL NOT NULL CHECK(interval_minutes > 0),
                capacity INTEGER NOT NULL CHECK(capacity > 0),
                description TEXT DEFAULT '',
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS crowd_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL,
                interval_index INTEGER NOT NULL,
                time_label TEXT NOT NULL,
                arrivals INTEGER NOT NULL CHECK(arrivals >= 0),
                departures INTEGER NOT NULL DEFAULT 0 CHECK(departures >= 0),
                occupancy INTEGER NOT NULL DEFAULT 0 CHECK(occupancy >= 0),
                phase TEXT DEFAULT '',
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS prediction_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER,
                event_name TEXT NOT NULL,
                venue_name TEXT NOT NULL,
                event_date TEXT NOT NULL,
                interval_minutes REAL NOT NULL,
                num_intervals INTEGER NOT NULL,
                venue_capacity INTEGER NOT NULL,
                total_arrivals INTEGER NOT NULL,
                lambda_per_interval REAL NOT NULL,
                lambda_per_minute REAL NOT NULL,
                predicted_peak_arrivals REAL NOT NULL,
                results_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS risk_assessments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER,
                event_name TEXT NOT NULL,
                threshold_ct INTEGER NOT NULL,
                current_occupancy INTEGER NOT NULL,
                lambda_per_minute REAL NOT NULL,
                mu_per_minute REAL NOT NULL,
                interval_minutes REAL NOT NULL,
                exceedance_prob REAL NOT NULL,
                occupancy_exceedance_prob REAL NOT NULL,
                expected_inter_arrival_min REAL NOT NULL,
                predicted_occupancy REAL NOT NULL,
                expected_peak_crowd REAL NOT NULL,
                risk_percentage REAL NOT NULL,
                risk_level TEXT NOT NULL,
                results_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS comparative_analyses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER,
                dataset_name TEXT NOT NULL,
                significance_alpha REAL NOT NULL,
                conventional_mae REAL NOT NULL,
                conventional_rmse REAL NOT NULL,
                probabilistic_mae REAL NOT NULL,
                probabilistic_rmse REAL NOT NULL,
                chi2_stat REAL,
                chi2_pvalue REAL,
                ks_stat REAL,
                ks_pvalue REAL,
                winner TEXT NOT NULL,
                results_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )

        # Default settings
        defaults = {
            "significance_alpha": "0.05",
            "low_risk_max": "30",
            "moderate_risk_max": "60",
            "default_interval_minutes": "1",
            "default_venue_capacity": "120",
            "campus_name": "University Campus Crowd Analytics",
            "operator_name": "Campus Operations",
        }
        for k, v in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)",
                (k, v),
            )
        conn.execute(
            "UPDATE app_settings SET value = 'Campus Operations' WHERE key = 'operator_name' AND value = 'Capstone Research Team'"
        )


def seed_demo_data(db_path: str = DB_PATH, force: bool = False) -> None:
    """Seed clearly labeled demo datasets if the database is empty (or force=True)."""
    with db_session(db_path) as conn:
        if force:
            conn.execute("DELETE FROM comparative_analyses")
            conn.execute("DELETE FROM risk_assessments")
            conn.execute("DELETE FROM prediction_history")
            conn.execute("DELETE FROM crowd_records")
            conn.execute("DELETE FROM events")

        count = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        if count > 0:
            return

        now = datetime.utcnow().isoformat() + "Z"

        # Demo Event 1: Capstone Benchmark Dataset (lambda = 30 people/min, 1-min interval, Ct = 120)
        cur = conn.execute(
            """
            INSERT INTO events (name, venue, event_date, interval_minutes, capacity, description, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                "[Demo] Gate A Benchmark Arrival Stream (λ=30/min)",
                "Main Auditorium Entrance Gate A",
                "2026-10-15",
                1.0,
                120,
                "Simulated benchmark dataset with stationary Poisson-like arrival rate λ = 30 people/min, 1-minute intervals, and congestion threshold Ct = 120 people.",
                now,
            ),
        )
        ev1_id = cur.lastrowid

        # 20 intervals of 1-minute arrivals with mean=30.0 (sum=600) and variance≈31.05 (dispersion≈1.035)
        ev1_arrivals = [22, 35, 29, 38, 24, 31, 27, 36, 30, 21, 33, 28, 34, 25, 40, 29, 26, 32, 37, 23]
        ev1_departures = [5, 8, 12, 16, 20, 22, 24, 25, 26, 24, 26, 28, 29, 28, 30, 31, 29, 30, 32, 33]
        occ = 0
        for idx, (arr, dep) in enumerate(zip(ev1_arrivals, ev1_departures), start=1):
            occ = max(0, occ + arr - dep)
            minute_str = f"09:{idx - 1:02d}"
            phase = (
                "Arrival" if idx <= 3 else
                "Entry" if idx <= 7 else
                "Movement" if idx <= 11 else
                "Peak Congestion" if idx <= 16 else
                "Dissipation"
            )
            conn.execute(
                """
                INSERT INTO crowd_records (event_id, interval_index, time_label, arrivals, departures, occupancy, phase)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (ev1_id, idx, minute_str, arr, dep, occ, phase),
            )

        # Demo Event 2: Annual Tech Fest Keynote (Full 6-stage crowd lifecycle, 5-min intervals, capacity 450)
        cur2 = conn.execute(
            """
            INSERT INTO events (name, venue, event_date, interval_minutes, capacity, description, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                "[Demo] Annual Tech Fest Keynote",
                "Central Convention Hall",
                "2026-11-04",
                5.0,
                450,
                "Simulated multi-phase campus event illustrating Arrival → Entry → Movement → Peak Congestion → Dissipation → Cleared across 18 five-minute intervals.",
                now,
            ),
        )
        ev2_id = cur2.lastrowid

        ev2_data = [
            ("17:00", 24, 2, "Arrival"),
            ("17:05", 38, 4, "Arrival"),
            ("17:10", 62, 6, "Entry"),
            ("17:15", 89, 8, "Entry"),
            ("17:20", 118, 12, "Movement"),
            ("17:25", 134, 18, "Movement"),
            ("17:30", 112, 24, "Peak Congestion"),
            ("17:35", 85, 32, "Peak Congestion"),
            ("17:40", 54, 48, "Peak Congestion"),
            ("17:45", 34, 72, "Peak Congestion"),
            ("17:50", 22, 95, "Dissipation"),
            ("17:55", 15, 118, "Dissipation"),
            ("18:00", 9, 108, "Dissipation"),
            ("18:05", 6, 86, "Dissipation"),
            ("18:10", 4, 62, "Cleared"),
            ("18:15", 2, 48, "Cleared"),
            ("18:20", 1, 34, "Cleared"),
            ("18:25", 0, 22, "Cleared"),
        ]
        occ2 = 0
        for idx, (tlabel, arr, dep, phase) in enumerate(ev2_data, start=1):
            occ2 = max(0, occ2 + arr - dep)
            conn.execute(
                """
                INSERT INTO crowd_records (event_id, interval_index, time_label, arrivals, departures, occupancy, phase)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (ev2_id, idx, tlabel, arr, dep, occ2, phase),
            )

        # Demo Event 3: University Convocation Gate B (10-min intervals, capacity 300)
        cur3 = conn.execute(
            """
            INSERT INTO events (name, venue, event_date, interval_minutes, capacity, description, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                "[Demo] Convocation Ceremony – Gate B",
                "Sports Complex Arena",
                "2026-11-20",
                10.0,
                300,
                "Simulated convocation entry dataset for testing arrival surge and comparative MAE/RMSE evaluation.",
                now,
            ),
        )
        ev3_id = cur3.lastrowid
        ev3_data = [
            ("08:00", 45, 5, "Arrival"),
            ("08:10", 72, 10, "Entry"),
            ("08:20", 104, 14, "Movement"),
            ("08:30", 128, 22, "Peak Congestion"),
            ("08:40", 88, 35, "Peak Congestion"),
            ("08:50", 46, 58, "Dissipation"),
            ("09:00", 22, 84, "Dissipation"),
            ("09:10", 12, 92, "Cleared"),
            ("09:20", 6, 76, "Cleared"),
            ("09:30", 3, 52, "Cleared"),
        ]
        occ3 = 0
        for idx, (tlabel, arr, dep, phase) in enumerate(ev3_data, start=1):
            occ3 = max(0, occ3 + arr - dep)
            conn.execute(
                """
                INSERT INTO crowd_records (event_id, interval_index, time_label, arrivals, departures, occupancy, phase)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (ev3_id, idx, tlabel, arr, dep, occ3, phase),
            )
