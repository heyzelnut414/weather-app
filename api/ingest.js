const { seedDefaultCities } = require("./_lib/store");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "POST 요청만 허용됩니다." });
    return;
  }
  try {
    const result = await seedDefaultCities(true);
    res.status(200).json(result);
  } catch (err) {
    res.status(502).json({ error: `일괄 적재 실패: ${err.message}` });
  }
};
