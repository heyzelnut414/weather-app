const { ingestLocation } = require("./_lib/store");

module.exports = async function handler(req, res) {
  const lat = parseFloat(req.query.lat);
  const lon = parseFloat(req.query.lon);
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    res.status(400).json({ error: "유효한 lat, lon 파라미터가 필요합니다." });
    return;
  }

  const name = req.query.name || null;
  const force = ["1", "true", "yes"].includes(String(req.query.force || "0"));
  const regionType = req.query.region_type || "user";

  try {
    const result = await ingestLocation(lat, lon, name, force, regionType);
    res.status(200).json(result);
  } catch (err) {
    res.status(502).json({ error: `날씨 데이터를 가져오는 중 오류가 발생했습니다: ${err.message}` });
  }
};
