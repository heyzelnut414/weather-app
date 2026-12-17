import json
import os
import sqlite3
from datetime import datetime, timezone, timedelta

DB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
DB_PATH = os.path.join(DB_DIR, "weather.db")
CACHE_TTL_MINUTES = 10


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    os.makedirs(DB_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            PRAGMA journal_mode=WAL;

            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                lat REAL NOT NULL,
                lon REAL NOT NULL,
                region_type TEXT DEFAULT 'user',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE UNIQUE INDEX IF NOT EXISTS idx_locations_coords
            ON locations (ROUND(lat, 2), ROUND(lon, 2));

            CREATE TABLE IF NOT EXISTS weather_snapshots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                location_id INTEGER NOT NULL,
                temperature REAL,
                apparent_temperature REAL,
                humidity REAL,
                wind_speed REAL,
                weather_code INTEGER,
                pm10 REAL,
                pm25 REAL,
                uv_index REAL,
                weather_json TEXT NOT NULL,
                air_json TEXT,
                fetched_at TEXT NOT NULL,
                FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_snapshots_loc_time
            ON weather_snapshots (location_id, fetched_at DESC);

            CREATE TABLE IF NOT EXISTS ingestion_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                status TEXT NOT NULL,
                records_count INTEGER DEFAULT 0,
                message TEXT,
                created_at TEXT NOT NULL
            );
            """
        )


def upsert_location(name: str, lat: float, lon: float, region_type: str = "user") -> int:
    now = _utc_now_iso()
    lat_r = round(lat, 4)
    lon_r = round(lon, 4)

    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT id, name, region_type FROM locations
            WHERE ROUND(lat, 2) = ROUND(?, 2) AND ROUND(lon, 2) = ROUND(?, 2)
            """,
            (lat_r, lon_r),
        ).fetchone()

        if row:
            new_name = name if name and not name.startswith("위도 ") else row["name"]
            new_type = row["region_type"] if row["region_type"] == "preset" else region_type
            conn.execute(
                "UPDATE locations SET name = ?, region_type = ?, updated_at = ? WHERE id = ?",
                (new_name, new_type, now, row["id"]),
            )
            return int(row["id"])

        cur = conn.execute(
            """
            INSERT INTO locations (name, lat, lon, region_type, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (name, lat_r, lon_r, region_type, now, now),
        )
        return int(cur.lastrowid)


def save_snapshot(location_id: int, weather_data: dict, air_data: dict | None) -> int:
    now = _utc_now_iso()
    current = weather_data.get("current", {})
    daily = weather_data.get("daily", {})
    air_cur = (air_data or {}).get("current", {})

    uv_list = daily.get("uv_index_max") or []
    uv_val = uv_list[0] if uv_list else None

    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO weather_snapshots (
                location_id, temperature, apparent_temperature, humidity,
                wind_speed, weather_code, pm10, pm25, uv_index,
                weather_json, air_json, fetched_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                location_id,
                current.get("temperature_2m"),
                current.get("apparent_temperature"),
                current.get("relative_humidity_2m"),
                current.get("wind_speed_10m"),
                current.get("weather_code"),
                air_cur.get("pm10"),
                air_cur.get("pm2_5"),
                uv_val,
                json.dumps(weather_data, ensure_ascii=False),
                json.dumps(air_data, ensure_ascii=False) if air_data else None,
                now,
            ),
        )
        return int(cur.lastrowid)


def get_fresh_snapshot(lat: float, lon: float, ttl_minutes: int = CACHE_TTL_MINUTES) -> dict | None:
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=ttl_minutes)).isoformat()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT l.id AS location_id, l.name, l.lat, l.lon, l.region_type,
                   s.id AS snapshot_id, s.weather_json, s.air_json, s.fetched_at
            FROM locations l
            JOIN weather_snapshots s ON s.location_id = l.id
            WHERE ROUND(l.lat, 2) = ROUND(?, 2)
              AND ROUND(l.lon, 2) = ROUND(?, 2)
              AND s.fetched_at >= ?
            ORDER BY s.fetched_at DESC
            LIMIT 1
            """,
            (lat, lon, cutoff),
        ).fetchone()

        if not row:
            return None

        count_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM weather_snapshots WHERE location_id = ?",
            (row["location_id"],),
        ).fetchone()

        return {
            "location": {
                "id": row["location_id"],
                "name": row["name"],
                "lat": row["lat"],
                "lon": row["lon"],
                "region_type": row["region_type"],
            },
            "weather": json.loads(row["weather_json"]),
            "air": json.loads(row["air_json"]) if row["air_json"] else None,
            "meta": {
                "source": "cache",
                "snapshot_id": row["snapshot_id"],
                "fetched_at": row["fetched_at"],
                "snapshot_count": count_row["cnt"] if count_row else 1,
                "ttl_minutes": ttl_minutes,
            },
        }


def get_snapshot_count(location_id: int) -> int:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM weather_snapshots WHERE location_id = ?",
            (location_id,),
        ).fetchone()
        return int(row["cnt"]) if row else 0


def get_location_history(location_id: int, limit: int = 15) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, temperature, apparent_temperature, humidity, wind_speed,
                   weather_code, pm10, pm25, uv_index, fetched_at
            FROM weather_snapshots
            WHERE location_id = ?
            ORDER BY fetched_at DESC
            LIMIT ?
            """,
            (location_id, limit),
        ).fetchall()
        return [dict(r) for r in rows]


def get_stored_cities() -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT l.id, l.name, l.lat, l.lon, l.region_type,
                   s.temperature, s.humidity, s.wind_speed, s.weather_code,
                   s.pm10, s.pm25, s.fetched_at,
                   (SELECT COUNT(*) FROM weather_snapshots ws WHERE ws.location_id = l.id) AS snapshot_count
            FROM locations l
            LEFT JOIN weather_snapshots s ON s.id = (
                SELECT id FROM weather_snapshots
                WHERE location_id = l.id
                ORDER BY fetched_at DESC
                LIMIT 1
            )
            ORDER BY CASE WHEN l.region_type = 'preset' THEN 0 ELSE 1 END,
                     l.updated_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def log_ingestion(source: str, status: str, records_count: int = 0, message: str = "") -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO ingestion_logs (source, status, records_count, message, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (source, status, records_count, message, _utc_now_iso()),
        )


def get_db_stats() -> dict:
    with get_connection() as conn:
        loc_cnt = conn.execute("SELECT COUNT(*) FROM locations").fetchone()[0]
        snap_cnt = conn.execute("SELECT COUNT(*) FROM weather_snapshots").fetchone()[0]
        last_snap = conn.execute(
            "SELECT fetched_at FROM weather_snapshots ORDER BY fetched_at DESC LIMIT 1"
        ).fetchone()
        logs = conn.execute(
            "SELECT source, status, records_count, message, created_at FROM ingestion_logs ORDER BY id DESC LIMIT 5"
        ).fetchall()

        return {
            "db_path": DB_PATH,
            "locations_count": int(loc_cnt),
            "snapshots_count": int(snap_cnt),
            "last_fetched_at": last_snap[0] if last_snap else None,
            "recent_logs": [dict(r) for r in logs],
        }
