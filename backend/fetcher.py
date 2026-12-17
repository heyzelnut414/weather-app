import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from . import db

USER_AGENT = "EducationWeatherApp/2.0 (Keyless-OpenMeteo-Pipeline)"

DEFAULT_KOREAN_CITIES = [
    {"name": "서울특별시", "lat": 37.5665, "lon": 126.9780},
    {"name": "부산광역시", "lat": 35.1796, "lon": 129.0756},
    {"name": "인천광역시", "lat": 37.4563, "lon": 126.7052},
    {"name": "대구광역시", "lat": 35.8714, "lon": 128.6014},
    {"name": "대전광역시", "lat": 36.3504, "lon": 127.3845},
    {"name": "광주광역시", "lat": 35.1595, "lon": 126.8526},
    {"name": "제주특별자치도", "lat": 33.4996, "lon": 126.5312},
    {"name": "강릉시", "lat": 37.7519, "lon": 128.8761},
]


def _fetch_json(url: str, timeout: int = 10) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw)


def reverse_geocode(lat: float, lon: float) -> str:
    try:
        url = (
            "https://api.bigdatacloud.net/data/reverse-geocode-client?"
            + urllib.parse.urlencode(
                {
                    "latitude": lat,
                    "longitude": lon,
                    "localityLanguage": "ko",
                }
            )
        )
        data = _fetch_json(url, timeout=6)
        parts = [
            (data.get("principalSubdivision") or "").strip(),
            (data.get("city") or "").strip(),
            (data.get("locality") or "").strip(),
        ]
        parts = [p for p in parts if p]
        unique: list[str] = []
        for part in parts:
            if not any(u == part or u in part or part in u for u in unique):
                unique.append(part)
            elif unique and len(part) > len(unique[-1]) and unique[-1] in part:
                unique[-1] = part

        if unique:
            return " ".join(unique[:2])
        if data.get("countryName"):
            return str(data["countryName"])
    except Exception:
        pass
    return f"위도 {lat:.2f}, 경도 {lon:.2f}"


def search_cities(query: str) -> list[dict]:
    url = (
        "https://geocoding-api.open-meteo.com/v1/search?"
        + urllib.parse.urlencode(
            {
                "name": query,
                "count": 6,
                "language": "ko",
                "format": "json",
            }
        )
    )
    data = _fetch_json(url, timeout=8)
    return data.get("results") or []


def get_ip_location() -> dict | None:
    try:
        data = _fetch_json("https://get.geojs.io/v1/ip/geo.json", timeout=6)
        lat = float(data["latitude"])
        lon = float(data["longitude"])
        return {
            "lat": lat,
            "lon": lon,
            "city": data.get("city") or "",
            "country": data.get("country") or "",
        }
    except Exception:
        return None


def fetch_official_weather(lat: float, lon: float) -> tuple[dict, dict | None]:
    weather_params = urllib.parse.urlencode(
        {
            "latitude": lat,
            "longitude": lon,
            "current": (
                "temperature_2m,relative_humidity_2m,apparent_temperature,"
                "is_day,precipitation,weather_code,surface_pressure,wind_speed_10m"
            ),
            "hourly": "temperature_2m,precipitation_probability,weather_code,is_day",
            "daily": (
                "weather_code,temperature_2m_max,temperature_2m_min,"
                "sunrise,sunset,uv_index_max,precipitation_probability_max"
            ),
            "wind_speed_unit": "ms",
            "timezone": "auto",
            "forecast_days": 7,
        }
    )
    weather_url = f"https://api.open-meteo.com/v1/forecast?{weather_params}"
    weather_data = _fetch_json(weather_url, timeout=12)

    air_data = None
    try:
        air_params = urllib.parse.urlencode(
            {
                "latitude": lat,
                "longitude": lon,
                "current": "pm10,pm2_5",
                "timezone": "auto",
            }
        )
        air_url = f"https://air-quality-api.open-meteo.com/v1/air-quality?{air_params}"
        air_data = _fetch_json(air_url, timeout=8)
    except Exception:
        air_data = None

    return weather_data, air_data


def ingest_location(
    lat: float,
    lon: float,
    custom_name: str | None = None,
    force: bool = False,
    region_type: str = "user",
) -> dict:
    if not force:
        cached = db.get_fresh_snapshot(lat, lon)
        if cached:
            return cached

    resolved_name = (custom_name or "").strip() or reverse_geocode(lat, lon)
    weather_data, air_data = fetch_official_weather(lat, lon)

    location_id = db.upsert_location(resolved_name, lat, lon, region_type=region_type)
    snapshot_id = db.save_snapshot(location_id, weather_data, air_data)
    snapshot_count = db.get_snapshot_count(location_id)
    db.log_ingestion("open-meteo", "success", 1, f"Ingested {resolved_name}")

    return {
        "location": {
            "id": location_id,
            "name": resolved_name,
            "lat": round(lat, 4),
            "lon": round(lon, 4),
            "region_type": region_type,
        },
        "weather": weather_data,
        "air": air_data,
        "meta": {
            "source": "live",
            "snapshot_id": snapshot_id,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "snapshot_count": snapshot_count,
            "ttl_minutes": db.CACHE_TTL_MINUTES,
        },
    }


def seed_default_cities(force: bool = True) -> dict:
    success_count = 0
    errors: list[str] = []
    for city in DEFAULT_KOREAN_CITIES:
        try:
            ingest_location(
                city["lat"],
                city["lon"],
                custom_name=city["name"],
                force=force,
                region_type="preset",
            )
            success_count += 1
        except Exception as exc:
            errors.append(f"{city['name']}: {exc}")

    status = "success" if not errors else "partial"
    db.log_ingestion(
        "batch-seed",
        status,
        success_count,
        f"Seeded {success_count}/{len(DEFAULT_KOREAN_CITIES)} cities",
    )
    return {
        "ingested": success_count,
        "total": len(DEFAULT_KOREAN_CITIES),
        "errors": errors,
        "stats": db.get_db_stats(),
    }
