/* ============================================================
   RETA — Vercel Serverless Function
   Proxy sécurisé ElevenLabs
   ============================================================ */

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

const method = req.method;

if (!["POST", "GET"].includes(method)) {
  return res.status(405).json({
    error: "Méthode non autorisée"
  });
}

const key = process.env.ELEVENLABS_API_KEY;

if (!key) {
  return res.status(503).json({
    error: "Service ElevenLabs non configuré"
  });
}

if (method === "GET" && req.query?.action !== "voices") {
  return res.status(400).json({
    error: "Action invalide"
  });
}
if (method === "GET" && req.query?.action === "voices") {
  try {
    const response = await fetch(
      "https://api.elevenlabs.io/v1/voices",
      {
        method: "GET",
        headers: {
          "xi-api-key": key,
          "Accept": "application/json"
        }
      }
    );

    const data = await response.json();

    return res.status(response.status).json(data);

  } catch (err) {
    return res.status(502).json({
      error: "Impossible de charger les voix ElevenLabs"
    });
  }
}
  const voiceId = String(
    (req.query && req.query.voiceId) || ""
  );

  if (!/^[A-Za-z0-9_-]+$/.test(voiceId)) {
    return res.status(400).json({
      error: "Identifiant de voix invalide"
    });
  }

  const outputFormat = String(
    (req.query && req.query.output_format) ||
    "mp3_44100_128"
  );

  if (!/^[A-Za-z0-9_]+$/.test(outputFormat)) {
    return res.status(400).json({
      error: "Format audio invalide"
    });
  }

  try {
    const response = await fetch(
      "https://api.elevenlabs.io/v1/text-to-speech/" +
      encodeURIComponent(voiceId) +
      "?output_format=" +
      encodeURIComponent(outputFormat),
      {
        method: "POST",

        headers: {
          "xi-api-key": key,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg"
        },

        body: JSON.stringify(req.body || {})
      }
    );

    if (!response.ok) {
      const error = await response.text();

      res.status(response.status);

      res.setHeader(
        "Content-Type",
        response.headers.get("content-type") ||
        "application/json"
      );

      return res.send(error);
    }

    const audio = Buffer.from(
      await response.arrayBuffer()
    );

    res.status(200);

    res.setHeader(
      "Content-Type",
      "audio/mpeg"
    );

    res.setHeader(
      "Content-Length",
      String(audio.length)
    );

    return res.send(audio);

  } catch (err) {
    return res.status(502).json({
      error: String(err && err.message || err)
    });
  }
};
