const { getDbStats, seedDefaultCities } = require("./_lib/store");

module.exports = async function handler(req, res) {
  let stats = getDbStats();
  if (stats.locations_count === 0) {
    await seedDefaultCities(false);
    stats = getDbStats();
  }
  res.status(200).json({ status: "ok", stats });
};
