const state = {
  unit: "C",
  lat: null,
  lon: null,
  locationId: null,
  locationName: "",
  locationBadge: "현재 위치",
  weatherData: null,
  airData: null,
  meta: null,
  backendAvailable: null,
  searchTimer: null,
};

const els = {
  body: document.body,
  citySearch: document.getElementById("city-search"),
  searchResults: document.getElementById("search-results"),
  btnLocate: document.getElementById("btn-locate"),
  btnRefresh: document.getElementById("btn-refresh"),
  unitC: document.getElementById("unit-c"),
  unitF: document.getElementById("unit-f"),
  statusBanner: document.getElementById("status-banner"),
  loadingView: document.getElementById("loading-view"),
  loadingText: document.getElementById("loading-text"),
  weatherContent: document.getElementById("weather-content"),

  locationName: document.getElementById("location-name"),
  locationBadge: document.getElementById("location-badge"),
  currentDate: document.getElementById("current-date"),
  updatedTime: document.getElementById("updated-time"),
  heroIcon: document.getElementById("hero-icon"),
  currentTemp: document.getElementById("current-temp"),
  weatherDesc: document.getElementById("weather-desc"),
  feelsLike: document.getElementById("feels-like"),
  todayRange: document.getElementById("today-range"),
  todayRain: document.getElementById("today-rain"),
  weatherTip: document.getElementById("weather-tip"),

  hourlyList: document.getElementById("hourly-list"),
  dailyList: document.getElementById("daily-list"),

  metricHumidity: document.getElementById("metric-humidity"),
  metricHumidityDesc: document.getElementById("metric-humidity-desc"),
  metricWind: document.getElementById("metric-wind"),
  metricWindDesc: document.getElementById("metric-wind-desc"),
  metricUv: document.getElementById("metric-uv"),
  metricUvDesc: document.getElementById("metric-uv-desc"),
  metricPressure: document.getElementById("metric-pressure"),
  metricPm10: document.getElementById("metric-pm10"),
  metricPm10Badge: document.getElementById("metric-pm10-badge"),
  metricPm25: document.getElementById("metric-pm25"),
  metricPm25Badge: document.getElementById("metric-pm25-badge"),
  metricSunrise: document.getElementById("metric-sunrise"),
  metricSunset: document.getElementById("metric-sunset"),

  dataSourceBadge: document.getElementById("data-source-badge"),
  backendPanel: document.getElementById("backend-panel"),
  dbStatsSummary: document.getElementById("db-stats-summary"),
  btnIngestAll: document.getElementById("btn-ingest-all"),
  storedCitiesGrid: document.getElementById("stored-cities-grid"),
  historyList: document.getElementById("history-list"),
};

/* WMO 기상 코드 -> 한글 설명, 테마, 아이콘 타입 */
function getWeatherInfo(code, isDay = 1) {
  const day = Boolean(isDay);
  if (code === 0) {
    return { label: "맑음", theme: day ? "clear-day" : "clear-night", icon: day ? "sun" : "moon" };
  }
  if (code === 1) {
    return { label: "대체로 맑음", theme: day ? "clear-day" : "clear-night", icon: day ? "partly-sun" : "partly-moon" };
  }
  if (code === 2) {
    return { label: "구름 조금", theme: day ? "cloudy-day" : "cloudy-night", icon: day ? "partly-sun" : "partly-moon" };
  }
  if (code === 3) {
    return { label: "흐림", theme: day ? "cloudy-day" : "cloudy-night", icon: "cloud" };
  }
  if (code === 45 || code === 48) {
    return { label: "안개", theme: day ? "cloudy-day" : "cloudy-night", icon: "fog" };
  }
  if ([51, 53, 55, 56, 57].includes(code)) {
    return { label: "이슬비", theme: "rain", icon: "rain" };
  }
  if ([61, 63, 65, 66, 67].includes(code)) {
    return { label: code >= 65 ? "강한 비" : "비", theme: "rain", icon: "rain" };
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { label: code === 75 || code === 86 ? "많은 눈" : "눈", theme: "snow", icon: "snow" };
  }
  if ([80, 81, 82].includes(code)) {
    return { label: "소나기", theme: "rain", icon: "rain" };
  }
  if ([95, 96, 99].includes(code)) {
    return { label: "천둥번개", theme: "storm", icon: "storm" };
  }
  return { label: "흐림", theme: day ? "cloudy-day" : "cloudy-night", icon: "cloud" };
}

/* 깔끔한 SVG 날씨 아이콘 */
function getWeatherSvg(type) {
  const icons = {
    sun: `
      <svg viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="14" fill="#FDE047"/>
        <g stroke="#FDE047" stroke-width="3.6" stroke-linecap="round">
          <path d="M32 6v7M32 51v7M6 32h7M51 32h7M13.6 13.6l5 5M45.4 45.4l5 5M50.4 13.6l-5 5M18.6 45.4l-5 5"/>
        </g>
      </svg>`,
    moon: `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M41.5 40.5A17 17 0 0 1 23.5 14a17 17 0 1 0 24.5 23.5 16.8 16.8 0 0 1-6.5 3Z" fill="#FEF08A"/>
        <circle cx="46" cy="18" r="2.2" fill="#E0E7FF"/>
        <circle cx="52" cy="26" r="1.5" fill="#E0E7FF"/>
      </svg>`,
    "partly-sun": `
      <svg viewBox="0 0 64 64" fill="none">
        <circle cx="25" cy="24" r="10" fill="#FDE047"/>
        <g stroke="#FDE047" stroke-width="3" stroke-linecap="round">
          <path d="M25 7v4M25 37v4M8 24h4M38 24h4M13 12l3 3M34 33l3 3M37 12l-3 3"/>
        </g>
        <path d="M23 48h24a10 10 0 0 0 1.4-19.9A13 13 0 0 0 23.2 31 8.5 8.5 0 0 0 23 48Z" fill="#F8FAFC"/>
      </svg>`,
    "partly-moon": `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M31 28a11 11 0 0 1-11.8-15.6A11.5 11.5 0 1 0 35 28.4a11 11 0 0 1-4-.4Z" fill="#FEF08A"/>
        <path d="M22 49h25a10 10 0 0 0 1.2-19.9A13 13 0 0 0 23 32a8.5 8.5 0 0 0-1 17Z" fill="#E2E8F0"/>
      </svg>`,
    cloud: `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M18 46h29a11 11 0 0 0 1.4-21.9A15 15 0 0 0 19.5 26 10 10 0 0 0 18 46Z" fill="#F1F5F9"/>
      </svg>`,
    fog: `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M18 36h28a9 9 0 0 0 1.2-17.9A12.5 12.5 0 0 0 23 20a8 8 0 0 0-5 16Z" fill="#E2E8F0"/>
        <g stroke="#CBD5E1" stroke-width="3.4" stroke-linecap="round">
          <path d="M14 44h36M18 51h28"/>
        </g>
      </svg>`,
    rain: `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M17 38h30a10 10 0 0 0 1.3-19.9A14 14 0 0 0 21 20a9 9 0 0 0-4 18Z" fill="#E2E8F0"/>
        <g stroke="#7DD3FC" stroke-width="3.5" stroke-linecap="round">
          <path d="M22 45l-3 9M33 45l-3 9M44 45l-3 9"/>
        </g>
      </svg>`,
    snow: `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M17 37h30a10 10 0 0 0 1.3-19.9A14 14 0 0 0 21 19a9 9 0 0 0-4 18Z" fill="#F8FAFC"/>
        <g fill="#E0F2FE">
          <circle cx="22" cy="46" r="3"/>
          <circle cx="32" cy="50" r="3"/>
          <circle cx="42" cy="46" r="3"/>
          <circle cx="27" cy="55" r="2.2"/>
          <circle cx="38" cy="55" r="2.2"/>
        </g>
      </svg>`,
    storm: `
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M17 36h30a10 10 0 0 0 1.3-19.9A14 14 0 0 0 21 18a9 9 0 0 0-4 18Z" fill="#CBD5E1"/>
        <path d="M34 37l-8 12h7l-3 10 11-14h-7l4-8h-4Z" fill="#FDE047"/>
      </svg>`,
  };
  return icons[type] || icons.cloud;
}

function formatTemp(celsius) {
  if (celsius === null || celsius === undefined || Number.isNaN(celsius)) return "--°";
  const value = state.unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(value)}°`;
}

function showStatus(message, isWarning = false) {
  if (!message) {
    els.statusBanner.classList.add("hidden");
    els.statusBanner.textContent = "";
    return;
  }
  els.statusBanner.textContent = message;
  els.statusBanner.classList.toggle("warning", isWarning);
  els.statusBanner.classList.remove("hidden");
}

function setLoading(isLoading, message = "날씨 정보를 불러오는 중입니다...") {
  els.loadingText.textContent = message;
  els.loadingView.classList.toggle("hidden", !isLoading);
  els.weatherContent.classList.toggle("hidden", isLoading);
}

/* 한국 환경부 기준 대기질 등급 */
function gradePm10(val) {
  if (val == null) return { text: "정보 없음", cls: "" };
  if (val <= 30) return { text: "좋음", cls: "badge-good" };
  if (val <= 80) return { text: "보통", cls: "badge-moderate" };
  if (val <= 150) return { text: "나쁨", cls: "badge-bad" };
  return { text: "매우 나쁨", cls: "badge-very-bad" };
}

function gradePm25(val) {
  if (val == null) return { text: "정보 없음", cls: "" };
  if (val <= 15) return { text: "좋음", cls: "badge-good" };
  if (val <= 35) return { text: "보통", cls: "badge-moderate" };
  if (val <= 75) return { text: "나쁨", cls: "badge-bad" };
  return { text: "매우 나쁨", cls: "badge-very-bad" };
}

function gradeUv(val) {
  if (val == null) return { text: "정보 없음", cls: "" };
  if (val < 3) return { text: "낮음", cls: "badge-good" };
  if (val < 6) return { text: "보통", cls: "badge-moderate" };
  if (val < 8) return { text: "높음", cls: "badge-bad" };
  return { text: "매우 높음", cls: "badge-very-bad" };
}

function describeHumidity(h) {
  if (h < 35) return "건조한 편이에요";
  if (h <= 65) return "쾌적한 습도예요";
  return "다소 습한 편이에요";
}

function describeWind(ms) {
  if (ms < 3.4) return "바람이 잔잔해요";
  if (ms < 8) return "선선한 바람이 불어요";
  if (ms < 14) return "바람이 꽤 강해요";
  return "강풍에 유의하세요";
}

function buildWeatherTip(current, daily, air) {
  const tips = [];
  const code = current.weather_code;
  const temp = current.temperature_2m;
  const rainProb = daily.precipitation_probability_max?.[0] ?? 0;
  const uv = daily.uv_index_max?.[0] ?? 0;
  const pm10 = air?.current?.pm10;
  const pm25 = air?.current?.pm2_5;

  if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code) || rainProb >= 50) {
    tips.push("비 소식이 있으니 외출 시 우산을 챙기세요.");
  } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
    tips.push("눈이 내리니 미끄러운 길과 보온에 신경 쓰세요.");
  }

  if ((pm10 != null && pm10 > 80) || (pm25 != null && pm25 > 35)) {
    tips.push("미세먼지가 나쁨 수준이에요. 외출 시 마스크 착용을 권장해요.");
  }

  if (temp <= 5) {
    tips.push("기온이 많이 낮아요. 두꺼운 외투와 목도리를 챙겨 따뜻하게 입으세요.");
  } else if (temp <= 14) {
    tips.push("쌀쌀한 날씨예요. 자켓이나 가벼운 코트를 걸치기 좋아요.");
  } else if (temp >= 28) {
    tips.push("더운 날씨예요. 수분을 충분히 섭취하고 시원하게 입으세요.");
  }

  if (uv >= 6) {
    tips.push("자외선 지수가 높으니 자외선 차단제를 바르세요.");
  }

  if (tips.length === 0) {
    return "야외 활동하기 좋은 쾌적한 날씨예요. 기분 좋은 하루 보내세요!";
  }
  return tips.slice(0, 2).join(" ");
}

async function reverseGeocode(lat, lon) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=ko`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("reverse geocode failed");
    const data = await res.json();

    const parts = [data.principalSubdivision, data.city, data.locality]
      .map((s) => (s || "").trim())
      .filter(Boolean);

    const unique = [];
    for (const part of parts) {
      if (!unique.some((u) => u === part || u.includes(part) || part.includes(u))) {
        unique.push(part);
      } else if (unique.length && part.length > unique[unique.length - 1].length && part.includes(unique[unique.length - 1])) {
        unique[unique.length - 1] = part;
      }
    }

    if (unique.length > 0) {
      return unique.slice(0, 2).join(" ");
    }
    if (data.countryName) return data.countryName;
  } catch (err) {
    console.warn("역지오코딩 실패:", err);
  }
  return `위도 ${lat.toFixed(2)}, 경도 ${lon.toFixed(2)}`;
}

async function checkBackend() {
  if (state.backendAvailable !== null) return state.backendAvailable;
  if (window.location.protocol === "file:") {
    state.backendAvailable = false;
    return false;
  }
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    state.backendAvailable = res.ok;
  } catch {
    state.backendAvailable = false;
  }
  return state.backendAvailable;
}

async function fetchWeather(lat, lon, customName = null, badgeText = "현재 위치", force = false) {
  state.lat = lat;
  state.lon = lon;
  state.locationBadge = badgeText;

  setLoading(true, "백엔드 DB 및 공식 기상 데이터를 조회하는 중입니다...");
  els.btnRefresh.classList.add("spinning");

  const useBackend = await checkBackend();

  try {
    if (useBackend) {
      const qs = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        force: force ? "1" : "0",
      });
      if (customName) qs.set("name", customName);

      const res = await fetch(`/api/weather?${qs.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `백엔드 API 오류 (${res.status})`);
      }
      const data = await res.json();
      state.locationId = data.location.id;
      state.locationName = data.location.name;
      state.weatherData = data.weather;
      state.airData = data.air;
      state.meta = data.meta;

      renderAll();
      setLoading(false);
      loadBackendDashboard(state.locationId);
      return;
    }

    // 정적 호스팅(예: GitHub Pages) 폴백 모드
    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m` +
      `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max` +
      `&wind_speed_unit=ms&timezone=auto&forecast_days=7`;

    const airUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
      `&current=pm10,pm2_5&timezone=auto`;

    const [weatherRes, airRes, resolvedName] = await Promise.all([
      fetch(weatherUrl),
      fetch(airUrl).catch(() => null),
      customName ? Promise.resolve(customName) : reverseGeocode(lat, lon),
    ]);

    if (!weatherRes.ok) {
      throw new Error(`기상 API 오류 (${weatherRes.status})`);
    }

    state.locationId = null;
    state.locationName = resolvedName;
    state.weatherData = await weatherRes.json();
    state.airData = airRes && airRes.ok ? await airRes.json() : null;
    state.meta = { source: "static" };

    renderAll();
    renderStaticBackendNotice();
    setLoading(false);
  } catch (err) {
    console.error(err);
    setLoading(false);
    els.weatherContent.classList.add("hidden");
    showStatus("날씨 정보를 불러오지 못했습니다. 서버 상태와 인터넷 연결을 확인해주세요.", true);
  } finally {
    els.btnRefresh.classList.remove("spinning");
  }
}

function renderAll() {
  const weather = state.weatherData;
  if (!weather) return;

  const { current, hourly, daily } = weather;
  const info = getWeatherInfo(current.weather_code, current.is_day);

  // 배경 테마 적용
  els.body.setAttribute("data-theme", info.theme);

  // 위치 및 날짜
  els.locationName.textContent = state.locationName;
  els.locationBadge.textContent = state.locationBadge;

  const now = new Date();
  els.currentDate.textContent = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(now);

  els.updatedTime.textContent = `업데이트 ${now.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;

  if (state.meta?.source === "cache") {
    els.dataSourceBadge.textContent = `SQLite DB 캐시 (적재 ${state.meta.snapshot_count ?? 1}건)`;
    els.dataSourceBadge.className = "data-source-badge cache";
  } else if (state.meta?.source === "live") {
    els.dataSourceBadge.textContent = `공식 API 실시간 적재 완료 (${state.meta.snapshot_count ?? 1}건)`;
    els.dataSourceBadge.className = "data-source-badge live";
  } else {
    els.dataSourceBadge.textContent = "정적 모드 (직접 API 호출)";
    els.dataSourceBadge.className = "data-source-badge static";
  }

  // 현재 기온 & 요약
  els.heroIcon.innerHTML = getWeatherSvg(info.icon);
  els.currentTemp.textContent = formatTemp(current.temperature_2m);
  els.weatherDesc.textContent = info.label;
  els.feelsLike.textContent = formatTemp(current.apparent_temperature);
  els.todayRange.textContent = `${formatTemp(daily.temperature_2m_min[0])} / ${formatTemp(daily.temperature_2m_max[0])}`;
  els.todayRain.textContent = `${daily.precipitation_probability_max?.[0] ?? 0}%`;
  els.weatherTip.textContent = buildWeatherTip(current, daily, state.airData);

  // 시간별 예보 (현재 시각 이후 24시간)
  renderHourly(hourly, current.time);

  // 주간 예보 (7일)
  renderDaily(daily);

  // 상세 지표
  const humidity = Math.round(current.relative_humidity_2m);
  els.metricHumidity.textContent = `${humidity}%`;
  els.metricHumidityDesc.textContent = describeHumidity(humidity);

  const wind = Number(current.wind_speed_10m ?? 0);
  els.metricWind.textContent = `${wind.toFixed(1)} m/s`;
  els.metricWindDesc.textContent = describeWind(wind);

  const uv = daily.uv_index_max?.[0];
  const uvGrade = gradeUv(uv);
  els.metricUv.textContent = uv != null ? uv.toFixed(1) : "--";
  els.metricUvDesc.textContent = uvGrade.text;
  els.metricUvDesc.className = `metric-badge ${uvGrade.cls}`;

  els.metricPressure.textContent = `${Math.round(current.surface_pressure ?? 0)} hPa`;

  const pm10 = state.airData?.current?.pm10;
  const pm10Grade = gradePm10(pm10);
  els.metricPm10.textContent = pm10 != null ? `${Math.round(pm10)} ㎍/㎥` : "--";
  els.metricPm10Badge.textContent = pm10Grade.text;
  els.metricPm10Badge.className = `metric-badge ${pm10Grade.cls}`;

  const pm25 = state.airData?.current?.pm2_5;
  const pm25Grade = gradePm25(pm25);
  els.metricPm25.textContent = pm25 != null ? `${Math.round(pm25)} ㎍/㎥` : "--";
  els.metricPm25Badge.textContent = pm25Grade.text;
  els.metricPm25Badge.className = `metric-badge ${pm25Grade.cls}`;

  els.metricSunrise.textContent = formatIsoClock(daily.sunrise?.[0]);
  els.metricSunset.textContent = formatIsoClock(daily.sunset?.[0]);
}

function formatIsoClock(isoStr) {
  if (!isoStr || !isoStr.includes("T")) return "--:--";
  return isoStr.split("T")[1].slice(0, 5);
}

function renderHourly(hourly, currentTimeIso) {
  const times = hourly.time || [];
  let startIdx = times.findIndex((t) => t >= currentTimeIso.slice(0, 13));
  if (startIdx < 0) startIdx = 0;

  const sliceEnd = Math.min(startIdx + 24, times.length);
  const fragment = document.createDocumentFragment();

  for (let i = startIdx; i < sliceEnd; i++) {
    const timeStr = times[i];
    const hourNum = parseInt(timeStr.slice(11, 13), 10);
    const label = i === startIdx ? "지금" : `${hourNum}시`;
    const code = hourly.weather_code[i];
    const isDay = hourly.is_day ? hourly.is_day[i] : hourNum >= 6 && hourNum < 19 ? 1 : 0;
    const iconInfo = getWeatherInfo(code, isDay);
    const rain = hourly.precipitation_probability?.[i] ?? 0;

    const item = document.createElement("div");
    item.className = `hour-item${i === startIdx ? " now" : ""}`;
    item.innerHTML = `
      <span class="hour-time">${label}</span>
      <span class="hour-icon" aria-label="${iconInfo.label}">${getWeatherSvg(iconInfo.icon)}</span>
      <strong class="hour-temp">${formatTemp(hourly.temperature_2m[i])}</strong>
      <span class="hour-rain">${rain > 0 ? `💧 ${rain}%` : "&nbsp;"}</span>
    `;
    fragment.appendChild(item);
  }

  els.hourlyList.innerHTML = "";
  els.hourlyList.appendChild(fragment);
}

function renderDaily(daily) {
  const times = daily.time || [];
  const mins = daily.temperature_2m_min || [];
  const maxs = daily.temperature_2m_max || [];
  const weekMin = Math.min(...mins);
  const weekMax = Math.max(...maxs);
  const span = Math.max(weekMax - weekMin, 1);

  const weekdayFmt = new Intl.DateTimeFormat("ko-KR", { weekday: "short" });
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < times.length; i++) {
    const [y, m, d] = times[i].split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dayName = i === 0 ? "오늘" : i === 1 ? "내일" : `${weekdayFmt.format(dateObj)}요일`;
    const dateLabel = `${m}.${d}`;
    const info = getWeatherInfo(daily.weather_code[i], 1);
    const rain = daily.precipitation_probability_max?.[i] ?? 0;

    const leftPct = ((mins[i] - weekMin) / span) * 100;
    const widthPct = Math.max(((maxs[i] - mins[i]) / span) * 100, 10);

    const row = document.createElement("div");
    row.className = "day-row";
    row.innerHTML = `
      <div class="day-label">${dayName}<span class="day-date">${dateLabel}</span></div>
      <span class="day-icon" title="${info.label}">${getWeatherSvg(info.icon)}</span>
      <span class="day-rain">${rain > 0 ? `${rain}%` : "-"}</span>
      <div class="temp-bar-wrap">
        <span class="temp-min">${formatTemp(mins[i])}</span>
        <div class="temp-track">
          <span class="temp-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></span>
        </div>
        <span class="temp-max">${formatTemp(maxs[i])}</span>
      </div>
    `;
    fragment.appendChild(row);
  }

  els.dailyList.innerHTML = "";
  els.dailyList.appendChild(fragment);
}

/* GPS 우선 -> 실패 시 IP 위치 -> 최후 서울 기본값 */
async function fallbackByIp(reasonMsg) {
  try {
    const useBackend = await checkBackend();
    const url = useBackend ? "/api/ip-location" : "https://get.geojs.io/v1/ip/geo.json";
    const res = await fetch(url);
    if (!res.ok) throw new Error("IP geo failed");
    const data = await res.json();
    const lat = parseFloat(data.lat ?? data.latitude);
    const lon = parseFloat(data.lon ?? data.longitude);
    if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
      showStatus(`${reasonMsg} 네트워크(IP) 기준 대략적인 위치로 표시합니다.`, false);
      await fetchWeather(lat, lon, null, "IP 추정 위치");
      return;
    }
  } catch (err) {
    console.warn("IP 기반 위치 조회 실패:", err);
  }

  showStatus(`${reasonMsg} 기본 도시(서울특별시) 날씨를 표시합니다. 상단에서 도시를 검색할 수 있어요.`, true);
  await fetchWeather(37.5665, 126.978, "서울특별시", "기본 위치");
}

function locateAndLoad() {
  showStatus("");
  setLoading(true, "브라우저에서 현재 위치를 확인하는 중입니다...");

  if (!("geolocation" in navigator)) {
    fallbackByIp("이 브라우저는 위치 정보를 지원하지 않습니다.");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      showStatus("");
      fetchWeather(latitude, longitude, null, "현재 위치 (GPS)");
    },
    (err) => {
      let msg = "위치 정보를 가져오지 못했습니다.";
      if (err.code === err.PERMISSION_DENIED) {
        msg = "위치 권한이 거부되었습니다.";
      } else if (err.code === err.TIMEOUT) {
        msg = "위치 확인 시간이 초과되었습니다.";
      }
      fallbackByIp(msg);
    },
    {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 300000,
    }
  );
}

/* 도시 검색 (Open-Meteo Geocoding API) */
async function searchCities(query) {
  const trimmed = query.trim();
  if (trimmed.length < 1) {
    els.searchResults.classList.add("hidden");
    els.searchResults.innerHTML = "";
    return;
  }

  try {
    const useBackend = await checkBackend();
    const url = useBackend
      ? `/api/geocode?q=${encodeURIComponent(trimmed)}`
      : `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=ko&format=json`;
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    const list = data.results || [];

    if (list.length === 0) {
      els.searchResults.innerHTML = `<li><span class="search-item-sub">검색 결과가 없습니다.</span></li>`;
      els.searchResults.classList.remove("hidden");
      return;
    }

    els.searchResults.innerHTML = "";
    list.forEach((place) => {
      const li = document.createElement("li");
      li.tabIndex = 0;
      const subParts = [place.admin1, place.country].filter(Boolean);
      const displayName = place.admin1 && place.admin1 !== place.name ? `${place.name}, ${place.admin1}` : place.name;

      const nameSpan = document.createElement("span");
      nameSpan.className = "search-item-name";
      nameSpan.textContent = place.name;

      const subSpan = document.createElement("span");
      subSpan.className = "search-item-sub";
      subSpan.textContent = subParts.join(" · ");

      li.append(nameSpan, subSpan);

      const selectPlace = () => {
        els.citySearch.value = "";
        els.searchResults.classList.add("hidden");
        showStatus("");
        fetchWeather(place.latitude, place.longitude, displayName, "검색 위치");
      };

      li.addEventListener("click", selectPlace);
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter") selectPlace();
      });
      els.searchResults.appendChild(li);
    });

    els.searchResults.classList.remove("hidden");
  } catch (err) {
    console.warn("도시 검색 실패:", err);
  }
}

/* 백엔드 DB 적재 현황 및 이력 렌더링 */
function formatLocalDateTime(isoStr) {
  if (!isoStr) return "--";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

async function loadBackendDashboard(locationId) {
  try {
    const citiesPromise = fetch("/api/cities").then((r) => (r.ok ? r.json() : null));
    const historyPromise = locationId
      ? fetch(`/api/history?location_id=${locationId}&limit=12`).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null);

    const [citiesPayload, historyPayload] = await Promise.all([citiesPromise, historyPromise]);
    if (citiesPayload) {
      const stats = citiesPayload.stats || {};
      els.dbStatsSummary.textContent = `저장 지역 ${stats.locations_count ?? 0}곳 · 누적 관측 스냅샷 ${stats.snapshots_count ?? 0}건 · 최근 적재 ${formatLocalDateTime(stats.last_fetched_at)}`;
      renderStoredCities(citiesPayload.cities || []);
    }
    if (historyPayload) {
      renderHistory(historyPayload.history || []);
    }
  } catch (err) {
    console.warn("백엔드 대시보드 조회 실패:", err);
  }
}

function renderStoredCities(cities) {
  if (!cities.length) {
    els.storedCitiesGrid.innerHTML = `<div class="empty-note">적재된 도시 데이터가 없습니다.</div>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  cities.forEach((city) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `stored-city-card${city.id === state.locationId ? " active" : ""}`;
    const info = getWeatherInfo(city.weather_code ?? 0, 1);

    const top = document.createElement("div");
    top.className = "stored-city-top";

    const nameEl = document.createElement("span");
    nameEl.className = "stored-city-name";
    nameEl.textContent = city.name;

    const tempEl = document.createElement("strong");
    tempEl.className = "stored-city-temp";
    tempEl.textContent = formatTemp(city.temperature);

    top.append(nameEl, tempEl);

    const meta = document.createElement("div");
    meta.className = "stored-city-meta";
    const pmText = city.pm10 != null ? `PM10 ${Math.round(city.pm10)}` : "대기질 -";
    meta.textContent = `${info.label} · ${pmText}`;

    btn.append(top, meta);
    btn.addEventListener("click", () => {
      showStatus("");
      fetchWeather(city.lat, city.lon, city.name, "DB 저장 지역");
    });
    fragment.appendChild(btn);
  });

  els.storedCitiesGrid.innerHTML = "";
  els.storedCitiesGrid.appendChild(fragment);
}

function renderHistory(history) {
  if (!history.length) {
    els.historyList.innerHTML = `<div class="empty-note">아직 저장된 관측 이력이 없습니다.</div>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  history.forEach((row) => {
    const item = document.createElement("div");
    item.className = "history-row";

    const timeEl = document.createElement("span");
    timeEl.className = "history-time";
    timeEl.textContent = formatLocalDateTime(row.fetched_at);

    const right = document.createElement("div");
    right.className = "history-vals";

    const info = getWeatherInfo(row.weather_code ?? 0, 1);
    const tempEl = document.createElement("span");
    tempEl.textContent = `${formatTemp(row.temperature)} (${info.label})`;

    const subEl = document.createElement("span");
    subEl.className = "history-sub";
    subEl.textContent = `습도 ${row.humidity != null ? Math.round(row.humidity) : "--"}%`;

    right.append(tempEl, subEl);
    item.append(timeEl, right);
    fragment.appendChild(item);
  });

  els.historyList.innerHTML = "";
  els.historyList.appendChild(fragment);
}

function renderStaticBackendNotice() {
  els.dbStatsSummary.textContent = "현재 정적 모드로 실행 중입니다. 로컬에서 backend/server.py를 실행하면 SQLite DB 적재 기능이 활성화됩니다.";
  els.storedCitiesGrid.innerHTML = `<div class="empty-note">백엔드 서버(http://127.0.0.1:8000) 연결 시 DB에 적재된 도시 목록이 표시됩니다.</div>`;
  els.historyList.innerHTML = `<div class="empty-note">백엔드 서버 연결 시 관측 스냅샷 이력이 누적 표시됩니다.</div>`;
}

/* 이벤트 바인딩 */
els.btnLocate.addEventListener("click", locateAndLoad);

els.btnRefresh.addEventListener("click", () => {
  if (state.lat != null && state.lon != null) {
    fetchWeather(state.lat, state.lon, state.locationName, state.locationBadge, true);
  } else {
    locateAndLoad();
  }
});

els.btnIngestAll.addEventListener("click", async () => {
  if (!(await checkBackend())) {
    showStatus("백엔드 서버(http://127.0.0.1:8000)가 실행 중일 때만 일괄 적재할 수 있습니다.", true);
    return;
  }
  els.btnIngestAll.disabled = true;
  els.btnIngestAll.textContent = "적재 중...";
  try {
    const res = await fetch("/api/ingest", { method: "POST" });
    if (!res.ok) throw new Error("일괄 적재 실패");
    const data = await res.json();
    showStatus(`공식 기상 데이터 ${data.ingested}/${data.total}개 도시를 SQLite DB에 새로 적재했습니다.`);
    await loadBackendDashboard(state.locationId);
  } catch (err) {
    showStatus("일괄 적재 중 오류가 발생했습니다.", true);
  } finally {
    els.btnIngestAll.disabled = false;
    els.btnIngestAll.textContent = "주요 도시 전체 적재";
  }
});

[els.unitC, els.unitF].forEach((btn) => {
  btn.addEventListener("click", () => {
    const nextUnit = btn.dataset.unit;
    if (state.unit === nextUnit) return;
    state.unit = nextUnit;
    els.unitC.classList.toggle("active", state.unit === "C");
    els.unitF.classList.toggle("active", state.unit === "F");
    renderAll();
  });
});

els.citySearch.addEventListener("input", (e) => {
  clearTimeout(state.searchTimer);
  const val = e.target.value;
  state.searchTimer = setTimeout(() => searchCities(val), 280);
});

els.citySearch.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const firstItem = els.searchResults.querySelector("li[tabindex]");
    if (firstItem) {
      e.preventDefault();
      firstItem.click();
    }
  } else if (e.key === "Escape") {
    els.searchResults.classList.add("hidden");
  }
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrap")) {
    els.searchResults.classList.add("hidden");
  }
});

document.querySelectorAll(".city-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    const lat = parseFloat(pill.dataset.lat);
    const lon = parseFloat(pill.dataset.lon);
    const name = pill.dataset.name;
    showStatus("");
    fetchWeather(lat, lon, name, "선택 도시");
  });
});

/* 앱 시작 */
locateAndLoad();
