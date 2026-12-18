/* ============================================================
   RETA — config.js  (fichier de configuration central)
   ------------------------------------------------------------
   ⚠️  Tout ce qui est écrit ici est LISIBLE par n'importe quel
   visiteur de ton site (fichier public). Pour un site ouvert au
   public : laisse les clés vides ici et saisis-les dans
   Réglages (elles restent alors dans le navigateur de chaque
   appareil, via localStorage).
   Les valeurs enregistrées dans Réglages ont priorité sur ce fichier.
   ============================================================ */
(function () {
  var DEFAULTS = {
    /* 1. Google AI Studio — OCR, lecture des PDF, scripts podcast et paroles */
    GEMINI_API_KEY: "AQ.Ab8RN6JHl6KtwLM42vD9GSATPRcT5SdS48Sn7hRsC1pJsQeZKA",
    GEMINI_MODEL: "gemini-2.5-flash",

    /* 2a. Voix par défaut : Gemini (palier gratuit, même clé que ci-dessus).
           Valeurs possibles de TTS_PROVIDER : "gemini", "elevenlabs", "browser" */
    TTS_PROVIDER: "gemini",
    GEMINI_TTS_MODEL: "gemini-3.8-flash-tts",
    GEMINI_VOICE_PROF: "Puck",
    GEMINI_VOICE_ELEVE: "Kore",
    GEMINI_VOICE_NARR: "Kore",

    /* 2b. ElevenLabs — voix humaines (bascule auto sur les voix du navigateur si quota atteint) */
    ELEVENLABS_API_KEY: "sk_6d8227a04cefd73c84648c130a2f159b8043407954059cf8",
    ELEVENLABS_MODEL: "eleven_multilingual_v2",
    VOICE_PROF: "pNInz6obpgDQGcFmaJgB",   // Adam  — le Professeur
    VOICE_ELEVE: "EXAVITQu4vr4xnSDxMBz",  // Bella — l'Élève
    VOICE_NARR: "21m00Tcm4TlvDq8ikWAM",   // Rachel — narratrice (lecture focus)

    /* 3. Génération musicale — ta clé « sksonauto_… » correspond à l'API Sonauto */
    MUSIC_PROVIDER: "sonauto",            // "sonauto" ou "generic" (passerelle compatible, voir README)
    MUSIC_API_ENDPOINT: "https://api.sonauto.ai/v1",
    MUSIC_API_KEY: "sksonauto_AAiC7mRQG1s7oUJSBK3ujcQmag5o9msRebLl61vmZe2ShaF5"
  };

  var saved = {};
  try { saved = JSON.parse(localStorage.getItem("reta.config") || "{}"); } catch (e) {}
  var cfg = Object.assign({}, DEFAULTS);
  Object.keys(saved).forEach(function (k) {
    if (saved[k] !== "" && saved[k] != null) cfg[k] = saved[k];
  });
  window.RETA_CONFIG = cfg;

  /* Enregistre des réglages dans le navigateur (localStorage) */
  window.RETA_saveConfig = function (patch) {
    var cur = {};
    try { cur = JSON.parse(localStorage.getItem("reta.config") || "{}"); } catch (e) {}
    Object.keys(patch).forEach(function (k) { cur[k] = patch[k]; });
    localStorage.setItem("reta.config", JSON.stringify(cur));
    Object.keys(patch).forEach(function (k) {
      if (patch[k] !== "" && patch[k] != null) window.RETA_CONFIG[k] = patch[k];
      else window.RETA_CONFIG[k] = DEFAULTS[k];
    });
  };
  window.RETA_resetConfig = function () {
    localStorage.removeItem("reta.config");
    window.RETA_CONFIG = Object.assign({}, DEFAULTS);
  };
})();
