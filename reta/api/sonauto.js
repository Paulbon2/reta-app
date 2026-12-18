/* RETA — passerelle serveur optionnelle (Vercel Function, sans build).
   Sert uniquement si le navigateur ne peut pas appeler api.sonauto.ai directement (blocage CORS).
   La clé est transmise par l'en-tête x-music-key et n'est jamais stockée. Hôtes limités à sonauto.ai. */
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { path, audio } = req.query;

    if (audio) {
      const u = new URL(audio);
      if (u.protocol !== 'https:' || !/(^|\.)sonauto\.ai$/.test(u.hostname)) {
        return res.status(400).json({ error: 'Hôte refusé' });
      }
      const r = await fetch(u);
      res.status(r.status);
      res.setHeader('Content-Type', r.headers.get('content-type') || 'audio/mpeg');
      return res.send(Buffer.from(await r.arrayBuffer()));
    }

    if (!path || !/^\/generations(\/[A-Za-z0-9_\-]+)*$/.test(path)) {
      return res.status(400).json({ error: 'Chemin refusé' });
    }
    const key = req.headers['x-music-key'];
    if (!key) return res.status(401).json({ error: 'Clé manquante' });

    const isPost = req.method === 'POST';
    const r = await fetch('https://api.sonauto.ai/v1' + path, {
      method: isPost ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: isPost ? JSON.stringify(req.body || {}) : undefined
    });
    res.status(r.status);
    res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json');
    return res.send(await r.text());
  } catch (err) {
    return res.status(502).json({ error: String(err && err.message || err) });
  }
};
