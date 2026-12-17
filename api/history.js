const { getLocationHistory } = require("./_lib/store");

module.exports = async function handler(req, res) {
  const locationId = parseInt(req.query.location_id, 10);
  if (Number.isNaN(locationId)) {
    res.status(400).json({ error: "location_id가 필요합니다." });
    return;
  }
  const limit = Math.min(Math.max(parseInt(req.query.limit || "15", 10) || 15, 1), 50);
  res.status(200).json({ history: getLocationHistory(locationId, limit) });
};
