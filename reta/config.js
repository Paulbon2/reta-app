
/* ============================================================
   RETA — config.js
   Configuration centrale sécurisée
   Les clés API secrètes doivent être définies sur Vercel.
   ============================================================ */

(function () {
  var DEFAULTS = {
    /* 1. Google AI Studio */
    GEMINI_API_KEY: "",
    GEMINI_MODEL: "gemini-2.5-flash",

    /* 2a. Voix Gemini */
    TTS_PROVIDER: "gemini",
    GEMINI_TTS_MODEL: "gemini-3.8-flash-tts",
    GEMINI_VOICE_PROF: "Puck",
    GEMINI_VOICE_ELEVE: "Kore",
    GEMINI_VOICE_NARR: "Kore",

    /* 2b. ElevenLabs */
    ELEVENLABS_API_KEY: "",
    ELEVENLABS_MODEL: "eleven_multilingual_v2",
    VOICE_PROF: "pNInz6obpgDQGcFmaJgB",
    VOICE_ELEVE: "EXAVITQu4vr4xnSDxMBz",
    VOICE_NARR: "21m00Tcm4TlvDq8ikWAM",

    /* 3. Génération musicale */
    MUSIC_PROVIDER: "sonauto",
    MUSIC_API_ENDPOINT: "https://api.sonauto.ai/v1",
    MUSIC_API_KEY: ""
  };

  /* Les clés secrètes ne doivent jamais être conservées
     dans le navigateur. */
  var SECRET_KEYS = [
    "GEMINI_API_KEY",
    "ELEVENLABS_API_KEY",
    "MUSIC_API_KEY"
  ];

  function isSecret(key) {
    return SECRET_KEYS.indexOf(key) !== -1;
  }

  var saved = {};

  try {
    saved = JSON.parse(localStorage.getItem("reta.config") || "{}");
  } catch (e) {
    saved = {};
  }

  /* Supprimer les anciennes clés éventuellement enregistrées
     dans le navigateur. */
  SECRET_KEYS.forEach(function (key) {
    delete saved[key];
  });

  try {
    localStorage.setItem("reta.config", JSON.stringify(saved));
  } catch (e) {}

  var cfg = Object.assign({}, DEFAULTS);

  Object.keys(saved).forEach(function (key) {
    if (
      !isSecret(key) &&
      saved[key] !== "" &&
      saved[key] != null
    ) {
      cfg[key] = saved[key];
    }
  });

  window.RETA_CONFIG = cfg;

  /* Enregistrement sécurisé des réglages */
  window.RETA_saveConfig = function (patch) {
    var cur = {};

    try {
      cur = JSON.parse(localStorage.getItem("reta.config") || "{}");
    } catch (e) {
      cur = {};
    }

    Object.keys(patch).forEach(function (key) {
      if (isSecret(key)) {
        return;
      }

      cur[key] = patch[key];
    });

    SECRET_KEYS.forEach(function (key) {
      delete cur[key];
    });

    localStorage.setItem("reta.config", JSON.stringify(cur));

    Object.keys(patch).forEach(function (key) {
      if (isSecret(key)) {
        window.RETA_CONFIG[key] = "";
        return;
      }

      if (patch[key] !== "" && patch[key] != null) {
        window.RETA_CONFIG[key] = patch[key];
      } else {
        window.RETA_CONFIG[key] = DEFAULTS[key];
      }
    });
  };

  /* Réinitialisation des réglages */
  window.RETA_resetConfig = function () {
    localStorage.removeItem("reta.config");
    window.RETA_CONFIG = Object.assign({}, DEFAULTS);
  };
})();
