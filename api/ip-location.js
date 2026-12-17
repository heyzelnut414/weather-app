const { fetchJson } = require("./_lib/store");

module.exports = async function handler(req, res) {
  try {
    const data = await fetchJson("https://get.geojs.io/v1/ip/geo.json", 6000);
    res.status(200).json({
      lat: parseFloat(data.latitude),
      lon: parseFloat(data.longitude),
      city: data.city || "",
      country: data.country || "",
    });
  } catch (err) {
    res.status(502).json({ error: "IP 위치 조회 실패" });
  }
};
