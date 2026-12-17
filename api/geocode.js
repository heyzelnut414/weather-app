const { fetchJson } = require("./_lib/store");

function formatNominatimPlace(item) {
  const addr = item.address || {};
  const cityOrCounty =
    addr.city ||
    addr.county ||
    addr.town ||
    addr.borough ||
    addr.village ||
    item.name ||
    "";
  const province = addr.province || addr.state || "";
  const country = addr.country || "대한민국";

  const cleanName = cityOrCounty || item.name || "";
  const subParts = [];
  if (province && province !== cleanName) subParts.push(province);
  if (country) subParts.push(country);

  const displayTitle =
    province && province !== cleanName ? `${cleanName}, ${province}` : cleanName;

  return {
    name: cleanName,
    admin1: province,
    country,
    country_code: "KR",
    latitude: parseFloat(item.lat),
    longitude: parseFloat(item.lon),
    display_name: displayTitle,
    _sub: subParts.join(" · "),
  };
}

module.exports = async function handler(req, res) {
  const q = String(req.query.q || "").trim();
  if (!q) {
    res.status(200).json({ results: [] });
    return;
  }

  const hasHangul = /[가-힣]/.test(q);

  try {
    const nominatimPromise = hasHangul
      ? fetchJson(
          `https://nominatim.openstreetmap.org/search?` +
            new URLSearchParams({
              q,
              format: "jsonv2",
              "accept-language": "ko",
              addressdetails: "1",
              countrycodes: "kr",
              limit: "5",
            }).toString(),
          6000
        ).catch(() => [])
      : Promise.resolve([]);

    const openMeteoPromise = fetchJson(
      `https://geocoding-api.open-meteo.com/v1/search?` +
        new URLSearchParams({
          name: q,
          count: "8",
          language: "ko",
          format: "json",
        }).toString(),
      6000
    ).catch(() => ({ results: [] }));

    const [krRaw, globalData] = await Promise.all([nominatimPromise, openMeteoPromise]);

    const merged = [];
    const seen = new Set();

    // 1. 한국 행정구역(Nominatim KR) 우선 추가
    if (Array.isArray(krRaw)) {
      krRaw.forEach((item) => {
        const formatted = formatNominatimPlace(item);
        if (!formatted.name || Number.isNaN(formatted.latitude)) return;
        const key = `${formatted.name}|${formatted.admin1}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(formatted);
        }
      });
    }

    // 2. 해외 주요 도시 추가 (인구순 정렬, 북한 소규모 지명 제외)
    const globalList = (globalData.results || [])
      .filter((p) => p.country_code !== "KP")
      .filter((p) => !(p.country_code === "KR" && merged.length > 0))
      .sort((a, b) => (b.population || 0) - (a.population || 0));

    globalList.forEach((p) => {
      const key = `${p.name}|${p.admin1 || ""}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(p);
      }
    });

    res.status(200).json({ results: merged.slice(0, 6) });
  } catch (err) {
    res.status(502).json({ results: [], error: err.message });
  }
};
