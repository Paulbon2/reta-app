/* ============================================================
   RETA — Vercel Serverless Function
   Proxy sécurisé Google Gemini
   ============================================================ */

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée"
    });
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return res.status(503).json({
      error: "Service Gemini non configuré"
    });
  }

  const model = String(
    (req.query && req.query.model) ||
    "gemini-2.5-flash"
  );

  if (!/^[A-Za-z0-9._-]+$/.test(model)) {
    return res.status(400).json({
      error: "Modèle invalide"
    });
  }

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },

        body: JSON.stringify(req.body || {})
      }
    );

    const data = await response.text();

    res.status(response.status);

    res.setHeader(
      "Content-Type",
      response.headers.get("content-type") ||
      "application/json"
    );

    return res.send(data);

  } catch (err) {
    return res.status(502).json({
      error: String(err && err.message || err)
    });
  }
};
