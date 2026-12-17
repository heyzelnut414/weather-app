const { getStoredCities, getDbStats, seedDefaultCities } = require("./_lib/store");

module.exports = async function handler(req, res) {
  if (getDbStats().locations_count === 0) {
    await seedDefaultCities(false);
  }
  res.status(200).json({
    cities: getStoredCities(),
    stats: getDbStats(),
  });
};
