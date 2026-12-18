/* ============================================================
   RETA — Vercel Serverless Function
   Proxy sécurisé Sonauto / Treblo
   ============================================================ */

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  try {
    const { path, audio } = req.query || {};

    /* Proxy de téléchargement audio */
    if (audio) {
      let u;

      try {
        u = new URL(audio);
      } catch (e) {
        return res.status(400).json({
          error: "URL audio invalide"
        });
      }

      const allowed =
        /(^|\.)sonauto\.ai$/.test(u.hostname) ||
        /(^|\.)treblo\.com$/.test(u.hostname);

      if (u.protocol !== "https:" || !allowed) {
        return res.status(400).json({
          error: "Hôte audio refusé"
        });
      }

      const response = await fetch(u.toString());

      if (!response.ok) {
        return res.status(response.status).json({
          error: "Téléchargement audio impossible"
        });
      }

      const buffer = Buffer.from(
        await response.arrayBuffer()
      );

      res.status(200);
      res.setHeader(
        "Content-Type",
        response.headers.get("content-type") || "audio/mpeg"
      );

      res.setHeader(
        "Content-Length",
        String(buffer.length)
      );

      return res.send(buffer);
    }

    /* Vérification du chemin */
    if (
      !path ||
      !/^\/generations(\/[A-Za-z0-9_-]+)*$/.test(path)
    ) {
      return res.status(400).json({
        error: "Chemin refusé"
      });
    }

    /* Clé serveur prioritaire */
    const key =
      process.env.SONAUTO_API_KEY ||
      req.headers["x-music-key"];

    if (!key) {
      return res.status(503).json({
        error: "Service musical non configuré"
      });
    }

    if (!["POST", "GET"].includes(req.method)) {
      return res.status(405).json({
        error: "Méthode non autorisée"
      });
    }

    const response = await fetch(
      "https://api.sonauto.ai/v1" + path,
      {
        method: req.method,
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json"
        },
        body:
          req.method === "POST"
            ? JSON.stringify(req.body || {})
            : undefined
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
