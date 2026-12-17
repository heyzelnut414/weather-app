const fs = require("fs");
const path = require("path");

const STORE_PATH = path.join("/tmp", "weather-store.json");
const CACHE_TTL_MINUTES = 10;

const DEFAULT_KOREAN_CITIES = [
  { name: "서울특별시", lat: 37.5665, lon: 126.978 },
  { name: "부산광역시", lat: 35.1796, lon: 129.0756 },
  { name: "인천광역시", lat: 37.4563, lon: 126.7052 },
  { name: "대구광역시", lat: 35.8714, lon: 128.6014 },
  { name: "대전광역시", lat: 36.3504, lon: 127.3845 },
  { name: "광주광역시", lat: 35.1595, lon: 126.8526 },
  { name: "제주특별자치도", lat: 33.4996, lon: 126.5312 },
  { name: "강릉시", lat: 37.7519, lon: 128.8761 },
];

let memoryStore = null;

function createEmptyStore() {
  return {
    nextLocationId: 1,
    nextSnapshotId: 1,
    locations: [],
    snapshots: [],
    logs: [],
  };
}

function loadStore() {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      memoryStore = JSON.parse(raw);
      return memoryStore;
    }
  } catch (err) {
    console.warn("Failed to read store from /tmp:", err.message);
  }
  memoryStore = createEmptyStore();
  return memoryStore;
}

function saveStore(store) {
  memoryStore = store;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store), "utf-8");
  } catch (err) {
    console.warn("Failed to persist store to /tmp:", err.message);
  }
}

function roundCoord(val, digits = 2) {
  return Number(val.toFixed(digits));
}

function findLocation(store, lat, lon) {
  const lat2 = roundCoord(lat, 2);
  const lon2 = roundCoord(lon, 2);
  return store.locations.find(
    (l) => roundCoord(l.lat, 2) === lat2 && roundCoord(l.lon, 2) === lon2
  );
}

function upsertLocation(store, name, lat, lon, regionType = "user") {
  const now = new Date().toISOString();
  const existing = findLocation(store, lat, lon);
  if (existing) {
    if (name && !name.startsWith("위도 ")) {
      existing.name = name;
    }
    if (existing.region_type !== "preset") {
      existing.region_type = regionType;
    }
    existing.updated_at = now;
    return existing;
  }

  const loc = {
    id: store.nextLocationId++,
    name,
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    region_type: regionType,
    created_at: now,
    updated_at: now,
  };
  store.locations.push(loc);
  return loc;
}

function saveSnapshot(store, locationId, weatherData, airData) {
  const now = new Date().toISOString();
  const current = weatherData.current || {};
  const daily = weatherData.daily || {};
  const airCur = (airData && airData.current) || {};
  const uvArr = daily.uv_index_max || [];

  const snap = {
    id: store.nextSnapshotId++,
    location_id: locationId,
    temperature: current.temperature_2m ?? null,
    apparent_temperature: current.apparent_temperature ?? null,
    humidity: current.relative_humidity_2m ?? null,
    wind_speed: current.wind_speed_10m ?? null,
    weather_code: current.weather_code ?? null,
    pm10: airCur.pm10 ?? null,
    pm25: airCur.pm2_5 ?? null,
    uv_index: uvArr.length ? uvArr[0] : null,
    weather_json: weatherData,
    air_json: airData || null,
    fetched_at: now,
  };
  store.snapshots.push(snap);

  // Keep memory/tmp bounded per location (latest 30 snapshots per location)
  const locSnaps = store.snapshots.filter((s) => s.location_id === locationId);
  if (locSnaps.length > 30) {
    const removeIds = new Set(
      locSnaps.slice(0, locSnaps.length - 30).map((s) => s.id)
    );
    store.snapshots = store.snapshots.filter((s) => !removeIds.has(s.id));
  }
  return snap;
}

function getFreshSnapshot(store, lat, lon, ttlMinutes = CACHE_TTL_MINUTES) {
  const loc = findLocation(store, lat, lon);
  if (!loc) return null;

  const cutoffMs = Date.now() - ttlMinutes * 60 * 1000;
  const locSnaps = store.snapshots
    .filter((s) => s.location_id === loc.id)
    .sort((a, b) => (a.fetched_at < b.fetched_at ? 1 : -1));

  if (!locSnaps.length) return null;
  const latest = locSnaps[0];
  if (new Date(latest.fetched_at).getTime() < cutoffMs) return null;

  return {
    location: {
      id: loc.id,
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      region_type: loc.region_type,
    },
    weather: latest.weather_json,
    air: latest.air_json,
    meta: {
      source: "cache",
      snapshot_id: latest.id,
      fetched_at: latest.fetched_at,
      snapshot_count: locSnaps.length,
      ttl_minutes: ttlMinutes,
    },
  };
}

function logIngestion(store, source, status, recordsCount, message) {
  store.logs.unshift({
    source,
    status,
    records_count: recordsCount,
    message,
    created_at: new Date().toISOString(),
  });
  if (store.logs.length > 20) store.logs.length = 20;
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "EducationWeatherApp/2.0 (Vercel-Serverless)" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function reverseGeocode(lat, lon) {
  try {
    const qs = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      localityLanguage: "ko",
    });
    const data = await fetchJson(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?${qs.toString()}`,
      6000
    );
    const parts = [data.principalSubdivision, data.city, data.locality]
      .map((s) => (s || "").trim())
      .filter(Boolean);
    const unique = [];
    for (const part of parts) {
      if (!unique.some((u) => u === part || u.includes(part) || part.includes(u))) {
        unique.push(part);
      } else if (
        unique.length &&
        part.length > unique[unique.length - 1].length &&
        part.includes(unique[unique.length - 1])
      ) {
        unique[unique.length - 1] = part;
      }
    }
    if (unique.length) return unique.slice(0, 2).join(" ");
    if (data.countryName) return String(data.countryName);
  } catch (err) {
    console.warn("reverseGeocode error:", err.message);
  }
  return `위도 ${lat.toFixed(2)}, 경도 ${lon.toFixed(2)}`;
}

async function fetchOfficialWeather(lat, lon) {
  const weatherParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max",
    wind_speed_unit: "ms",
    timezone: "auto",
    forecast_days: "7",
  });
  const airParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "pm10,pm2_5",
    timezone: "auto",
  });

  const [weatherData, airData] = await Promise.all([
    fetchJson(`https://api.open-meteo.com/v1/forecast?${weatherParams.toString()}`, 10000),
    fetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${airParams.toString()}`, 8000).catch(
      () => null
    ),
  ]);

  return { weatherData, airData };
}

async function ingestLocation(lat, lon, customName = null, force = false, regionType = "user") {
  const store = loadStore();
  if (!force) {
    const cached = getFreshSnapshot(store, lat, lon);
    if (cached) return cached;
  }

  const resolvedName = (customName || "").trim() || (await reverseGeocode(lat, lon));
  const { weatherData, airData } = await fetchOfficialWeather(lat, lon);

  const loc = upsertLocation(store, resolvedName, lat, lon, regionType);
  const snap = saveSnapshot(store, loc.id, weatherData, airData);
  const snapCount = store.snapshots.filter((s) => s.location_id === loc.id).length;

  logIngestion(store, "open-meteo", "success", 1, `Ingested ${resolvedName}`);
  saveStore(store);

  return {
    location: {
      id: loc.id,
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      region_type: loc.region_type,
    },
    weather: weatherData,
    air: airData,
    meta: {
      source: "live",
      snapshot_id: snap.id,
      fetched_at: snap.fetched_at,
      snapshot_count: snapCount,
      ttl_minutes: CACHE_TTL_MINUTES,
    },
  };
}

async function seedDefaultCities(force = false) {
  const store = loadStore();
  if (!force && store.locations.length >= DEFAULT_KOREAN_CITIES.length) {
    return {
      ingested: store.locations.length,
      total: DEFAULT_KOREAN_CITIES.length,
      errors: [],
      stats: getDbStats(),
    };
  }

  const results = await Promise.allSettled(
    DEFAULT_KOREAN_CITIES.map((city) =>
      ingestLocation(city.lat, city.lon, city.name, force, "preset")
    )
  );

  let successCount = 0;
  const errors = [];
  results.forEach((r, idx) => {
    if (r.status === "fulfilled") {
      successCount++;
    } else {
      errors.push(`${DEFAULT_KOREAN_CITIES[idx].name}: ${r.reason?.message || r.reason}`);
    }
  });

  const latestStore = loadStore();
  logIngestion(
    latestStore,
    "batch-seed",
    errors.length ? "partial" : "success",
    successCount,
    `Seeded ${successCount}/${DEFAULT_KOREAN_CITIES.length} cities`
  );
  saveStore(latestStore);

  return {
    ingested: successCount,
    total: DEFAULT_KOREAN_CITIES.length,
    errors,
    stats: getDbStats(),
  };
}

function getStoredCities() {
  const store = loadStore();
  const list = store.locations.map((loc) => {
    const locSnaps = store.snapshots
      .filter((s) => s.location_id === loc.id)
      .sort((a, b) => (a.fetched_at < b.fetched_at ? 1 : -1));
    const latest = locSnaps[0] || {};
    return {
      id: loc.id,
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      region_type: loc.region_type,
      temperature: latest.temperature ?? null,
      humidity: latest.humidity ?? null,
      wind_speed: latest.wind_speed ?? null,
      weather_code: latest.weather_code ?? null,
      pm10: latest.pm10 ?? null,
      pm25: latest.pm25 ?? null,
      fetched_at: latest.fetched_at ?? null,
      snapshot_count: locSnaps.length,
      updated_at: loc.updated_at,
    };
  });

  list.sort((a, b) => {
    const ap = a.region_type === "preset" ? 0 : 1;
    const bp = b.region_type === "preset" ? 0 : 1;
    if (ap !== bp) return ap - bp;
    return a.updated_at < b.updated_at ? 1 : -1;
  });
  return list;
}

function getLocationHistory(locationId, limit = 15) {
  const store = loadStore();
  return store.snapshots
    .filter((s) => s.location_id === locationId)
    .sort((a, b) => (a.fetched_at < b.fetched_at ? 1 : -1))
    .slice(0, limit)
    .map((s) => ({
      id: s.id,
      temperature: s.temperature,
      apparent_temperature: s.apparent_temperature,
      humidity: s.humidity,
      wind_speed: s.wind_speed,
      weather_code: s.weather_code,
      pm10: s.pm10,
      pm25: s.pm25,
      uv_index: s.uv_index,
      fetched_at: s.fetched_at,
    }));
}

function getDbStats() {
  const store = loadStore();
  const sortedSnaps = [...store.snapshots].sort((a, b) =>
    a.fetched_at < b.fetched_at ? 1 : -1
  );
  return {
    storage: "vercel-serverless-store",
    locations_count: store.locations.length,
    snapshots_count: store.snapshots.length,
    last_fetched_at: sortedSnaps.length ? sortedSnaps[0].fetched_at : null,
    recent_logs: store.logs.slice(0, 5),
  };
}

module.exports = {
  fetchJson,
  ingestLocation,
  seedDefaultCities,
  getStoredCities,
  getLocationHistory,
  getDbStats,
};
