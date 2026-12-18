/* ============================================================
   RETA — app.js  (JavaScript pur, aucune dépendance, aucun build)
   1 Utilitaires · 2 Icônes · 3 Pochettes · 4 Données & profils
   5 API (Gemini, ElevenLabs, musique) · 6 Moteur audio
   7 Génération · 8 Lecteur · 9 Vues · 10 Actions & démarrage
   ============================================================ */
'use strict';

/* ============ 1. UTILITAIRES ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cfg = () => window.RETA_CONFIG;
const hasKey = (v) => typeof v === 'string' && v.trim().length > 8 && !/^(COLLE|YOUR|VOTRE|XXX)/i.test(v.trim());
const fmtTime = (s) => {
  if (!isFinite(s) || s == null) return '–:––';
  s = Math.max(0, Math.round(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
const ago = (ts) => {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return d < 30 ? `il y a ${d} j` : new Date(ts).toLocaleDateString('fr-FR');
};
class RetaError extends Error {
  constructor(msg, kind, status) { super(msg); this.kind = kind; this.status = status; }
}
const clean = (t) => String(t || '').replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim();
const sentences = (t) => (String(t).replace(/\n+/g, ' ').match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) || []).map((s) => s.trim()).filter(Boolean);
const FORMAT = {
  podcast: { label: 'Podcast à 2 voix', short: 'Podcast', desc: 'Un Professeur et un Élève discutent de ton cours.' },
  music: { label: 'Cours en musique', short: 'Musique', desc: 'Une vraie chanson aux paroles pédagogiques.' },
  focus: { label: 'Lecture focus', short: 'Focus', desc: 'Un résumé lu doucement sur une ambiance calme.' }
};
const STYLE_INFO = {
  afrobeat: { label: 'Afrobeat', tags: ['afrobeat', 'afropop', 'upbeat'], desc: 'Afrobeat festif, percussions, basse chaude, 105 BPM' },
  rap: { label: 'Rap / Slam', tags: ['rap', 'hip hop', 'boom bap'], desc: 'Rap français, flow rythmé, boom bap, 90 BPM' },
  pop: { label: 'Pop', tags: ['pop', 'upbeat', 'catchy'], desc: 'Pop entraînante, refrain accrocheur, 118 BPM' },
  lofi: { label: 'Lo-Fi', tags: ['lo-fi', 'chillhop', 'mellow'], desc: 'Lo-fi chill, piano doux, beat détendu, 78 BPM' }
};

/* ---------- toasts ---------- */
function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 7000 : 4200);
}
const toastErr = (e) => { console.error(e); toast(e && e.message ? e.message : 'Une erreur est survenue.', e && e.kind === 'nokey' ? '' : 'err'); };

/* ---------- stockage audio (IndexedDB) ---------- */
const DB = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      const q = indexedDB.open('reta', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('audio');
      q.onsuccess = () => { this._db = q.result; res(q.result); };
      q.onerror = () => rej(q.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('audio', mode);
      const r = fn(t.objectStore('audio'));
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  },
  put(k, b) { return this.tx('readwrite', (s) => s.put(b, k)); },
  get(k) { return this.tx('readonly', (s) => s.get(k)); },
  del(k) { return this.tx('readwrite', (s) => s.delete(k)); }
};

/* ============ 2. ICÔNES ============ */
const ic = (d) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  lib: ic('<path d="M4 4v16M9 4v16M14.5 5.5l4.5 14.5"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  play: ic('<path d="M8 5v14l11-7z" fill="currentColor"/>'),
  pause: ic('<path d="M8 5v14M16 5v14" stroke-width="3.6"/>'),
  down: ic('<path d="m6 9 6 6 6-6"/>'),
  dl: ic('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  cam: ic('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  file: ic('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
  text: ic('<path d="M5 6h14M5 11h14M5 16h9"/>'),
  trash: ic('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
  check: ic('<path d="m5 12 5 5 9-10"/>'),
  x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
  sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>'),
  moon: ic('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>'),
  back: ic('<path d="m15 5-7 7 7 7"/>'),
  prev: ic('<path d="M6 5v14M19 5v14L9 12z" fill="currentColor"/>'),
  next: ic('<path d="M18 5v14M5 5v14l10-7z" fill="currentColor"/>'),
  wand: ic('<path d="m4 20 11-11M14 4l1 2.5L17.5 7.5 15 8.5 14 11l-1-2.5L10.5 7.5 13 6.5zM19 14l.6 1.4L21 16l-1.4.6L19 18l-.6-1.4L17 16l1.4-.6z"/>')
};
const FMT_ICON = { podcast: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), music: ic('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'), focus: ic('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>') };

/* ============ 3. POCHETTES DYNAMIQUES (SVG généré) ============ */
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function coverSVG(seed, format = 'focus', opts = {}) {
  const r = rng(hash(seed + format));
  const base = { podcast: 14, music: 268, focus: 172 }[format] ?? 220;
  const h1 = (base + r() * 36 - 18 + 360) % 360;
  const h2 = (h1 + 38 + r() * 46) % 360;
  const id = 'g' + hash(seed + format).toString(36);
  const circ = [0, 1, 2].map((i) => {
    const cx = 30 + r() * 140, cy = 30 + r() * 140, rad = 36 + r() * 52;
    return `<circle class="drift" style="animation-delay:${(-i * 2.3).toFixed(1)}s;animation-duration:${(8 + i * 2.5).toFixed(1)}s" cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${rad.toFixed(0)}" fill="hsl(${(h1 + i * 38) % 360} 90% ${60 + i * 6}%)" opacity=".34"/>`;
  }).join('');
  const rings = [30, 46, 62, 78].map((rr) => `<circle cx="100" cy="100" r="${rr}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5"/>`).join('');
  const bars = Array.from({ length: 11 }, (_, i) => {
    const hgt = 14 + r() * 40;
    return `<rect class="bar" style="animation-delay:${(-r() * 1.3).toFixed(2)}s;animation-duration:${(0.9 + r() * 0.9).toFixed(2)}s" x="${22 + i * 15.2}" y="${184 - hgt}" width="8" height="${hgt.toFixed(0)}" rx="4" fill="#fff" opacity=".85"/>`;
  }).join('');
  const glyph = {
    podcast: '<rect x="88" y="62" width="24" height="44" rx="12" fill="#fff"/><path d="M74 94a26 26 0 0 0 52 0M100 120v14" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
    music: '<path d="M88 126V72l40-9v52" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="78" cy="127" r="13" fill="#fff"/><circle cx="118" cy="117" r="13" fill="#fff"/>',
    focus: '<path d="M70 108V96a30 30 0 0 1 60 0v12" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><rect x="62" y="104" width="16" height="30" rx="7" fill="#fff"/><rect x="122" y="104" width="16" height="30" rx="7" fill="#fff"/>'
  }[format] || '';
  return `<svg class="cv ${opts.live ? '' : 'static'}" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Pochette ${esc(FORMAT[format]?.short || '')}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h1.toFixed(0)} 82% 52%)"/><stop offset="1" stop-color="hsl(${h2.toFixed(0)} 78% 38%)"/></linearGradient></defs><rect width="200" height="200" fill="url(#${id})"/>${circ}<g class="spin">${rings}</g>${glyph}${bars}</svg>`;
}
const thumb = (seed, format, cls = 'thumb') => `<div class="${cls}">${coverSVG(seed, format)}</div>`;

/* ============ 4. DONNÉES, PROFILS ET COURS DÉMO ============ */
const S = { profiles: [], activeId: null, view: 'home', params: {}, draft: null, scanning: false, stream: null, installEvt: null };
const newDraft = () => ({ step: 'source', tab: 'camera', files: [], text: '', title: '', subject: '', format: 'podcast', style: 'pop', ambient: true, courseId: null });
const activeProfile = () => S.profiles.find((p) => p.id === S.activeId) || null;
const findCourse = (id) => { const p = activeProfile(); return p ? p.courses.find((c) => c.id === id) : null; };

function parseLyrics(txt) {
  return String(txt || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^\[(.+)\]$/);
    return m ? { sp: 'sec', text: m[1] } : { sp: 'chant', text: clean(l) };
  }).filter((c) => c.text);
}

function demoCourse(id, ageH, title, subject, text, dlg, song, focus) {
  const t0 = Date.now() - ageH * 3600e3;
  const tr = (k, o) => Object.assign({ id: `${id}-${k}`, createdAt: t0, hasAudio: false, duration: 0, demo: true }, o);
  return {
    id, title, subject, text, createdAt: t0,
    tracks: [
      tr('pod', { format: 'podcast', title: `Podcast — ${title}`, cues: dlg.map((t, i) => ({ sp: i % 2 ? 'eleve' : 'prof', text: t })) }),
      tr('mus', { format: 'music', style: song.style, title: `${STYLE_INFO[song.style].label} — ${title}`, lyricsText: song.lyrics, cues: parseLyrics(song.lyrics) }),
      tr('foc', { format: 'focus', title: `Lecture focus — ${title}`, cues: sentences(focus).map((t) => ({ sp: 'narr', text: t })) })
    ]
  };
}

function seedProfiles() {
  const amina = demoCourse('demo-expo', 30, 'La fonction exponentielle', 'Mathématiques',
    "La fonction exponentielle, notée exp, est l'unique fonction dérivable sur ℝ qui est égale à sa propre dérivée et qui vaut 1 en 0. On note exp(x) = e^x, avec e ≈ 2,718. Elle est strictement positive et strictement croissante sur ℝ. Propriétés : e^(a+b) = e^a × e^b et e^(−a) = 1 / e^a. Limites : en +∞, e^x tend vers +∞ ; en −∞, e^x tend vers 0. La courbe admet donc l'axe des abscisses pour asymptote horizontale en −∞. La dérivée de e^u est u′ e^u.",
    ["Aujourd'hui, on parle de la fonction exponentielle, une des stars du programme de Terminale.", "C'est celle qui est égale à sa propre dérivée, c'est ça ?", "Exactement. Elle est dérivable sur tous les réels, elle vaut un en zéro, et sa dérivée, c'est elle-même.", "Et comment on la note ?", "On écrit exp de x, ou e puissance x, avec e environ égal à deux virgule sept un huit.", "Elle est toujours positive ?", "Oui, strictement positive et strictement croissante. Elle tend vers plus l'infini en plus l'infini, et vers zéro en moins l'infini.", "Donc l'axe des abscisses est une asymptote horizontale !", "Bravo. Retiens aussi : e puissance a plus b égale e puissance a fois e puissance b, et la dérivée de e puissance u, c'est u prime fois e puissance u."],
    { style: 'pop', lyrics: "[Couplet 1]\nElle est égale à sa dérivée\nDérivable sur tous les réels\nElle vaut un quand x est nul\nOn l'appelle l'exponentielle\n[Refrain]\nE puissance x, e puissance x\nToujours positive, toujours en hausse\nE puissance x, e puissance x\nElle monte, elle monte vers l'infini\n[Couplet 2]\nEn moins l'infini elle tend vers zéro\nL'axe des abscisses est son asymptote\nE puissance a plus b, c'est un produit\nE puissance a fois e puissance b\n[Refrain]\nE puissance x, e puissance x\nToujours positive, toujours en hausse\nE puissance x, e puissance x\nElle monte, elle monte vers l'infini" },
    "Respire, et revoyons l'essentiel. La fonction exponentielle est l'unique fonction dérivable sur les réels, égale à sa dérivée, et qui vaut un en zéro. Elle est strictement positive et strictement croissante. Sa limite en moins l'infini est zéro, donc l'axe des abscisses est asymptote. Retiens la relation fondamentale : e puissance a plus b égale e puissance a fois e puissance b.");

  const lucas = demoCourse('demo-photo', 5, 'La photosynthèse', 'SVT',
    "La photosynthèse est la réaction par laquelle les plantes vertes fabriquent leur matière organique. Elle a lieu dans les chloroplastes des cellules des feuilles, qui contiennent de la chlorophylle. La plante absorbe le dioxyde de carbone de l'air par les stomates et l'eau du sol par les racines. Grâce à l'énergie lumineuse, elle produit du glucose et rejette du dioxygène. Bilan : dioxyde de carbone + eau → glucose + dioxygène, en présence de lumière.",
    ["Aujourd'hui, on découvre comment les plantes fabriquent leur nourriture : la photosynthèse.", "Elles mangent de la lumière ?", "Presque ! Elles utilisent l'énergie de la lumière pour fabriquer leur matière organique.", "Et ça se passe où dans la plante ?", "Dans les chloroplastes des cellules des feuilles. Ils contiennent la chlorophylle, le pigment vert.", "Et que faut-il à la plante pour faire ça ?", "Du dioxyde de carbone, qu'elle prend dans l'air par les stomates, et de l'eau, puisée dans le sol par les racines.", "Et qu'est-ce qu'elle produit ?", "Du glucose pour se nourrir, et du dioxygène qu'elle rejette. Retiens : dioxyde de carbone plus eau, avec la lumière, donne glucose plus dioxygène."],
    { style: 'rap', lyrics: "[Couplet 1]\nDans la feuille, c'est le chloroplaste qui bosse\nLa chlorophylle capte la lumière, c'est le boss\nLe dioxyde de carbone entre par les stomates\nL'eau monte des racines, la sève est en cavale\n[Refrain]\nPhotosynthèse, lumière en énergie\nGlucose pour la plante, dioxygène pour la vie\nPhotosynthèse, c'est la loi du vert\nCO2 plus eau, la feuille fait le reste\n[Couplet 2]\nSans lumière, rien ne se passe, la réaction s'arrête\nLe glucose nourrit la plante de la tige à la tête\nLe dioxygène s'échappe, on respire grâce à elle\nLa photosynthèse, c'est la base du vivant, c'est réel" },
    "Prends une grande respiration. La photosynthèse permet aux plantes vertes de fabriquer leur matière organique. Elle se déroule dans les chloroplastes, riches en chlorophylle. La plante absorbe le dioxyde de carbone par les stomates et l'eau par les racines. Grâce à la lumière, elle produit du glucose et rejette du dioxygène.");

  const youssef = demoCourse('demo-ww1', 52, 'La Première Guerre mondiale', 'Histoire',
    "La Première Guerre mondiale (1914-1918) est une guerre totale : elle mobilise toutes les ressources humaines, économiques et morales des pays belligérants. Les soldats s'enterrent dans les tranchées, notamment sur le front de l'Ouest. Des batailles comme Verdun et la Somme (1916) causent des centaines de milliers de morts. À l'arrière, l'économie est tournée vers l'effort de guerre, et les civils subissent la propagande, les restrictions et le travail des femmes dans les usines. Le conflit se termine par l'armistice du 11 novembre 1918 et fait environ dix millions de morts militaires.",
    ["Aujourd'hui, la Première Guerre mondiale, de 1914 à 1918, une guerre dite totale.", "Pourquoi totale ?", "Parce qu'elle mobilise toutes les ressources humaines, économiques et morales des pays en guerre.", "Et les soldats, ils vivaient comment ?", "Enterrés dans les tranchées, surtout sur le front de l'Ouest, dans la boue et sous les obus.", "Il y a eu de grandes batailles ?", "Oui, Verdun et la Somme, en 1916, avec des centaines de milliers de morts.", "Et à l'arrière ?", "L'économie est tournée vers l'effort de guerre, il y a la propagande, les restrictions, et les femmes travaillent dans les usines. L'armistice est signé le 11 novembre 1918, après environ dix millions de morts militaires."],
    { style: 'lofi', lyrics: "[Couplet 1]\nMille neuf cent quatorze, le monde s'embrase\nQuatre ans de combats, les tranchées dans la glaise\nLe front de l'Ouest, la boue et la peur\nUne guerre totale qui mobilise les cœurs\n[Refrain]\nVerdun, la Somme, en seize\nDes centaines de milliers sous la braise\nOnze novembre dix-huit, l'armistice\nLa guerre totale a fini sa course\n[Couplet 2]\nÀ l'arrière on produit, on rationne\nLes femmes aux usines, la propagande résonne\nDix millions de soldats ne sont pas revenus\nSouviens-toi de cette guerre, ne l'oublie plus" },
    "Installe-toi tranquillement. La Première Guerre mondiale, de 1914 à 1918, est une guerre totale qui mobilise toutes les ressources des pays belligérants. Sur le front de l'Ouest, les soldats vivent dans les tranchées. Verdun et la Somme, en 1916, font des centaines de milliers de morts. À l'arrière, l'économie est tournée vers la guerre. L'armistice est signé le 11 novembre 1918.");

  const mk = (id, name, level, color, course, hist) => ({
    id, name, level, color, courses: [course],
    history: hist.map(([k, h]) => ({ courseId: course.id, trackId: `${course.id}-${k}`, at: Date.now() - h * 3600e3 }))
  });
  return [
    mk('p-amina', 'Amina', 'Terminale', '#E4572E', amina, [['pod', 26], ['foc', 4]]),
    mk('p-lucas', 'Lucas', '3ème', '#12A38F', lucas, [['mus', 3]]),
    mk('p-youssef', 'Youssef', '1ère', '#5B3DF5', youssef, [['foc', 48], ['pod', 20]])
  ];
}

const Store = {
  load() {
    try { S.profiles = JSON.parse(localStorage.getItem('reta.profiles') || 'null'); } catch (e) { S.profiles = null; }
    if (!Array.isArray(S.profiles) || !S.profiles.length) { S.profiles = seedProfiles(); this.save(); }
    S.activeId = localStorage.getItem('reta.active') || null;
    if (!activeProfile()) S.activeId = null;
  },
  save() {
    try {
      localStorage.setItem('reta.profiles', JSON.stringify(S.profiles));
      localStorage.setItem('reta.active', S.activeId || '');
    } catch (e) { toast('Stockage local plein : supprime d’anciens cours.', 'err'); }
  }
};

/* ============ 5. APIs RÉELLES ============ */
/* ---- 5a. Gemini (Google AI Studio) : OCR, PDF, scripts ---- */
function parseJSON(t) {
  const s = String(t).replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(s); } catch (e) {
    const m = s.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch (e2) { /* suite */ } }
    throw new RetaError('Gemini a renvoyé une réponse illisible. Réessaie.', 'gemini');
  }
}

async function gemini(parts, { json = true, temperature = 0.7 } = {}) {
  const c = cfg();

  const url = './api/gemini?model=' +
    encodeURIComponent(c.GEMINI_MODEL || 'gemini-2.5-flash');

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: Object.assign(
      { temperature },
      json ? { responseMimeType: 'application/json' } : {}
    )
  };

  let r;

  try {
    r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch (e) {
    throw new RetaError(
      'Impossible de joindre le serveur Gemini. Vérifie ta connexion.',
      'gemini'
    );
  }

  if (!r.ok) {
    let m = '';

    try {
      m = (await r.json()).error?.message || '';
    } catch (e) {}

    throw new RetaError(
      `Gemini (${r.status}) : ${m || r.statusText}`,
      'gemini',
      r.status
    );
  }

  const d = await r.json();

  const txt = (d.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('');

  if (!txt) {
    throw new RetaError(
      'Gemini n’a rien renvoyé. Réessaie.',
      'gemini'
    );
  }

  return json ? parseJSON(txt) : txt;
}


const PROMPTS = {
  ocr: 'Tu es un OCR pédagogique. Lis fidèlement TOUT le contenu du ou des documents fournis (photos de cahier ou de manuel, PDF), dans l’ordre de lecture, en français. Conserve formules, dates, définitions et listes sous forme de texte brut ; ignore les éléments décoratifs. Ne résume pas, n’invente rien. Réponds en JSON : {"titre": string (titre court du cours), "matiere": string, "texte": string}.',
  podcast: (h) => `Tu es scénariste de podcasts éducatifs. Transforme le cours ci-dessous en un dialogue vivant en français de 10 à 14 répliques entre « prof » (explique clairement, donne un exemple, reformule) et « eleve » (pose des questions simples et pertinentes, reformule, fait des liens). Règles : fidèle au cours, aucun fait inventé, phrases courtes faciles à dire à voix haute, pas de didascalies, pas d’émojis, pas de markdown, écris les chiffres et symboles comme on les prononce, termine par un récapitulatif des points clés par le prof. Environ 450 à 600 mots au total. Réponds en JSON : {"titre": string, "dialogue": [{"role": "prof" | "eleve", "texte": string}]}.\n\n${h}`,
  music: (h, style) => `Tu es auteur-compositeur pédagogue. Écris les paroles, en français, d’une chanson de style ${STYLE_INFO[style].label} qui aide à mémoriser le cours ci-dessous. Structure : [Couplet 1], [Refrain], [Couplet 2], [Refrain], [Pont], [Refrain] — chaque balise seule sur sa ligne, entre crochets. Les notions clés exactes (dates, formules, définitions) doivent figurer dans les paroles ; refrain court, accrocheur, répété à l’identique ; rimes naturelles ; 24 à 34 lignes ; pas de markdown. Réponds en JSON : {"titre": string, "paroles": string}.\n\n${h}`,
  focus: (h) => `Rédige un résumé oral apaisant et bien structuré du cours ci-dessous, en français : une courte introduction qui invite à respirer, puis les idées essentielles dans un ordre logique, puis une phrase finale pour mémoriser. 250 à 380 mots, phrases courtes, ton doux, texte brut sans listes ni markdown, fidèle au cours. Réponds en JSON : {"titre": string, "resume": string}.\n\n${h}`
};

async function writeScript(format, course, style, level) {
  const head = `Matière : ${course.subject || 'non précisée'}\nNiveau de l’élève : ${level || 'lycée'}\nTitre : ${course.title}\n\nCOURS :\n${String(course.text).slice(0, 12000)}`;
  if (format === 'podcast') {
    const r = await gemini([{ text: PROMPTS.podcast(head) }]);
    const dl = (r.dialogue || []).filter((l) => l && clean(l.texte));
    if (dl.length < 4) throw new RetaError('Gemini n’a pas renvoyé de dialogue exploitable. Réessaie.', 'gemini');
    return { titre: r.titre, dialogue: dl };
  }
  if (format === 'music') {
    const r = await gemini([{ text: PROMPTS.music(head, style) }], { temperature: 0.9 });
    if (!r.paroles || parseLyrics(r.paroles).length < 8) throw new RetaError('Gemini n’a pas renvoyé de paroles exploitables. Réessaie.', 'gemini');
    return { titre: r.titre, paroles: String(r.paroles) };
  }
  const r = await gemini([{ text: PROMPTS.focus(head) }], { temperature: 0.5 });
  if (!r.resume || String(r.resume).length < 80) throw new RetaError('Gemini n’a pas renvoyé de résumé exploitable. Réessaie.', 'gemini');
  return { titre: r.titre, resume: String(r.resume) };
}

/* ---- 5b. ElevenLabs : voix humaines ---- */
async function eleven(text, voiceId) {
  const c = cfg();

  let r;

  try {
    r = await fetch('./api/elevenlabs?voiceId=' + encodeURIComponent(voiceId), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg'
      },
      body: JSON.stringify({
        text,
        model_id: c.ELEVENLABS_MODEL || 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.8,
          style: 0.25,
          use_speaker_boost: true
        }
      })
    });
  } catch (e) {
    throw new RetaError(
      'Impossible de joindre ElevenLabs : vérifie ta connexion.',
      'eleven'
    );
  }

  if (!r.ok) {
    let m = '';

    try {
      const j = await r.json();
      m = j.detail?.message || j.detail?.status ||
        (typeof j.detail === 'string' ? j.detail : j.error?.message || '');
    } catch (e) {}

    const quota = r.status === 401 && /quota/i.test(m) ||
      r.status === 402 ||
      r.status === 429 ||
      /quota/i.test(m);

    throw new RetaError(
      quota
        ? 'Quota ElevenLabs atteint : lecture avec les voix du navigateur.'
        : `ElevenLabs (${r.status}) : ${m || r.statusText}`,
      'eleven',
      r.status
    );
  }

  return r.blob();
}
/* ---- 5b-bis. Voix Gemini (palier gratuit) : même clé que le texte ---- */
const b64ToBytes = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
function pcmToWav(pcm, rate = 24000, ch = 1) {
  const h = new ArrayBuffer(44), v = new DataView(h);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length, true);
  return new Blob([h, pcm], { type: 'audio/wav' });
}
async function mergeWav(blobs) {
  if (blobs.length === 1) return blobs[0];
  const parts = []; let rate = 24000, ch = 1;
  for (const b of blobs) {
    const v = new DataView(await b.arrayBuffer());
    let o = 12;
    while (o + 8 <= v.byteLength) {
      const id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), sz = v.getUint32(o + 4, true);
      if (id === 'fmt ') { ch = v.getUint16(o + 10, true); rate = v.getUint32(o + 12, true); }
      if (id === 'data') { parts.push(new Uint8Array(v.buffer, o + 8, Math.min(sz, v.byteLength - o - 8))); break; }
      o += 8 + sz + (sz % 2);
    }
  }
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let k = 0; parts.forEach((p) => { all.set(p, k); k += p.length; });
  return pcmToWav(all, rate, ch);
}
function geminiAudio(d) {
  const part = (d.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
  if (!part) throw new RetaError('Gemini n’a pas renvoyé d’audio (texte refusé ?). Réessaie.', 'tts');
  const id = part.inlineData || part.inline_data, mime = id.mimeType || id.mime_type || 'audio/wav';
  const bytes = b64ToBytes(id.data);
  if (/wav|wave/i.test(mime)) return new Blob([bytes], { type: 'audio/wav' });
  const m = /rate=(\d+)/.exec(mime);
  return pcmToWav(bytes, m ? +m[1] : 24000);
}
/* turns: [{text, speaker?, style?}] ; voices: {nomLocuteur: voixGemini} (1 voix = narration, 2 voix = dialogue) */
async function geminiTTS({ turns, voices }) {

async function geminiTTS({ turns, voices }) {
  const c = cfg();
  const names = Object.keys(voices);
  const multi = names.length === 2;

  const post = async (model, body) => {
    try {
      return await fetch(
        './api/gemini?model=' + encodeURIComponent(model),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        }
      );
    } catch (e) {
      throw new RetaError(
        'Impossible de joindre Gemini : vérifie ta connexion.',
        'tts'
      );
    }
  };

  const speechConfig = multi
    ? {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: names.map((n) => ({
            speaker: n,
            voiceConfig: { voice: voices[n] }
          }))
        }
      }
    : {
        voiceConfig: { voice: voices[names[0]] }
      };

  const body = {
    contents: [{
      role: 'user',
      parts: turns.map((t) => ({
        text: t.text,
        speechMetadata: Object.assign(
          multi ? { speaker: t.speaker } : {},
          t.style ? { style: t.style } : {}
        )
      }))
    }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig
    }
  };

  let r = await post(
    c.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts',
    body
  );

  if (r.status === 400 || r.status === 404) {
    const pv = (n) => ({
      prebuiltVoiceConfig: { voiceName: voices[n] }
    });

    const legacy = {
      contents: [{
        parts: [{
          text: multi
            ? turns.map((t) => `${t.speaker}: ${t.text}`).join('\n')
            : turns.map((t) => t.text).join(' ')
        }]
      }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: multi
          ? {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: names.map((n) => ({
                  speaker: n,
                  voiceConfig: pv(n)
                }))
              }
            }
          : { voiceConfig: pv(names[0]) }
      }
    };

    const r2 = await post('gemini-2.5-flash-preview-tts', legacy);

    if (r2.ok || (r2.status !== 400 && r2.status !== 404)) {
      r = r2;
    }
  }

  if (!r.ok) {
    let m = '';

    try {
      m = (await r.json()).error?.message || '';
    } catch (e) {}

    throw new RetaError(
      r.status === 429
        ? 'Limite gratuite des voix Gemini atteinte pour le moment. Réessaie plus tard ou choisis une autre source de voix dans Réglages.'
        : `Voix Gemini (${r.status}) : ${m || r.statusText}`,
      'tts',
      r.status
    );
  }

  return geminiAudio(await r.json());
}

const voiceFor = (sp) => (sp === 'eleve' ? cfg().VOICE_ELEVE : sp === 'prof' ? cfg().VOICE_PROF : cfg().VOICE_NARR);

/* ---- 5c. Musique chantée (Sonauto ou passerelle compatible) ---- */
const API_SECTION = { couplet: 'Verse', refrain: 'Chorus', pont: 'Bridge', intro: 'Intro', outro: 'Outro', 'pré-refrain': 'Pre-Chorus' };
function toApiLyrics(txt) {
  return String(txt).split('\n').map((l) => {
    const m = l.trim().match(/^\[(.+)\]$/);
    if (!m) return l;
    const k = m[1].toLowerCase().replace(/\s*\d+$/, '').trim();
    return `[${API_SECTION[k] || m[1]}]`;
  }).join('\n');
}
async function fetchAudio(url) {
  try { const r = await fetch(url); if (r.ok) return await r.blob(); } catch (e) { /* CORS */ }
  try { const r = await fetch('./api/sonauto?audio=' + encodeURIComponent(url)); if (r.ok) return await r.blob(); } catch (e) { /* hors Vercel */ }
  return null;
}
async function musicGenerate({ lyrics, style }, onSub) {
  const c = cfg();
  if (!hasKey(c.MUSIC_API_KEY)) throw new RetaError('Clé musicale manquante.', 'nokey');
  const key = c.MUSIC_API_KEY.trim();
  const st = STYLE_INFO[style] || STYLE_INFO.pop;
  let audioUrl = '';

  if (c.MUSIC_PROVIDER === 'generic') {
    /* Passerelle compatible : POST {prompt, lyrics, tags, style} -> {audio_url} ou {task_id|id} puis GET <endpoint>/<id> */
    const ep = String(c.MUSIC_API_ENDPOINT || '').replace(/\/+$/, '');
    if (!ep) throw new RetaError('Renseigne MUSIC_API_ENDPOINT dans Réglages.', 'nokey');
    const hdr = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
    let r;
    try { r = await fetch(ep, { method: 'POST', headers: hdr, body: JSON.stringify({ prompt: `${st.desc}. Chanson en français.`, lyrics, tags: st.tags, style: st.label }) }); }
    catch (e) { throw new RetaError('API musicale injoignable (réseau ou CORS).', 'music'); }
    if (!r.ok) throw new RetaError(`API musicale (${r.status}) : ${(await r.text().catch(() => '')).slice(0, 160)}`, 'music', r.status);
    let j = await r.json();
    const pick = (o) => o.audio_url || o.audioUrl || o.url || (o.data && (o.data.audio_url || o.data.url)) || (o.song_paths && o.song_paths[0]) || '';
    audioUrl = pick(j);
    const id = j.task_id || j.id;
    for (let i = 0; !audioUrl && id && i < 110; i++) {
      await sleep(4000); onSub('Composition en cours… ' + Math.round(((i + 1) * 4)) + ' s');
      const g = await fetch(ep + '/' + id, { headers: hdr }).catch(() => null);
      if (g && g.ok) { j = await g.json(); audioUrl = pick(j); if (/fail|error/i.test(j.status || '')) throw new RetaError('La génération musicale a échoué.', 'music'); }
    }
  } else {
    const base = String(c.MUSIC_API_ENDPOINT || 'https://api.sonauto.ai/v1').replace(/\/+$/, '');
    const call = async (path, method, body) => {
      const init = { method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' } };
      if (body) init.body = JSON.stringify(body);
      try { return await fetch(base + path, init); } catch (e) {
        try {
          return await fetch('./api/sonauto?path=' + encodeURIComponent(path), { method, headers: { 'x-music-key': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
        } catch (e2) { throw new RetaError('API musicale injoignable (blocage navigateur). Déploie le dossier api/ sur Vercel ou vérifie ta connexion.', 'music'); }
      }
    };
    const apiLyrics = toApiLyrics(lyrics);
    const attempts = [
      { prompt: '', lyrics: apiLyrics, tags: st.tags, output_format: 'mp3' },
      { prompt: '', lyrics: apiLyrics, tags: st.tags },
      { prompt: `${st.desc}. Chanson entièrement en français. Paroles :\n${apiLyrics}`, output_format: 'mp3' }
    ];
    let taskId = null, lastErr = '';
    for (const body of attempts) {
      const r = await call('/generations/v3', 'POST', body);
      if (r.ok) { const j = await r.json().catch(() => ({})); taskId = j.task_id || j.id; if (taskId) break; lastErr = 'réponse inattendue'; continue; }
      lastErr = `(${r.status}) ${(await r.text().catch(() => '')).slice(0, 200)}`;
      if ([401, 403].includes(r.status)) throw new RetaError('API musicale : clé refusée ' + lastErr, 'music', r.status);
      if (r.status === 402) throw new RetaError('API musicale : crédits insuffisants ' + lastErr, 'music', r.status);
      if (r.status === 429) throw new RetaError('API musicale : trop de requêtes, réessaie dans un instant.', 'music', r.status);
    }
    if (!taskId) throw new RetaError('API musicale : ' + lastErr, 'music');
    for (let i = 0; i < 110; i++) {
      await sleep(4000);
      onSub('Composition et enregistrement… ' + ((i + 1) * 4) + ' s');
      const r = await call('/generations/status/' + taskId, 'GET');
      if (!r.ok) continue;
      let s = await r.json().catch(() => '');
      s = typeof s === 'string' ? s : (s.status || '');
      if (s === 'SUCCESS') break;
      if (s === 'FAILURE') throw new RetaError('La génération musicale a échoué côté serveur. Réessaie.', 'music');
      if (i === 109) throw new RetaError('La génération musicale prend trop de temps. Réessaie plus tard.', 'music');
    }
    const r = await call('/generations/' + taskId, 'GET');
    const j = await r.json().catch(() => ({}));
    audioUrl = (j.song_paths || [])[0] || '';
  }
  if (!audioUrl) throw new RetaError('L’API musicale n’a pas renvoyé de fichier audio.', 'music');
  onSub('Téléchargement de la chanson…');
  const blob = await fetchAudio(audioUrl);
  return blob ? { blob } : { remoteUrl: audioUrl };
}

/* ============ 6. MOTEUR AUDIO (mixage, ambiance, rythmes) ============ */
function mediaDuration(src) {
  return new Promise((res) => {
    const a = new Audio();
    a.preload = 'metadata';
    const done = (d) => res(isFinite(d) ? d : 0);
    a.onloadedmetadata = () => {
      if (a.duration === Infinity) { a.currentTime = 1e101; a.ontimeupdate = () => { a.ontimeupdate = null; done(a.duration); }; } else done(a.duration);
    };
    a.onerror = () => done(0);
    a.src = src;
  });
}
async function blobDuration(blob) {
  const u = URL.createObjectURL(blob);
  const d = await mediaDuration(u);
  URL.revokeObjectURL(u);
  return d;
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
function spread(cues, t0, t1) {
  const lines = cues.filter((c) => c.sp !== 'sec');
  const w = (c) => Math.max(8, c.text.length);
  const tot = lines.reduce((s, c) => s + w(c), 0) || 1;
  let t = t0;
  lines.forEach((c) => { const d = (t1 - t0) * w(c) / tot; c.t0 = t; c.t1 = t + d; t += d; });
  cues.forEach((c, i) => { if (c.sp === 'sec') { const nx = cues.slice(i + 1).find((x) => x.sp !== 'sec'); c.t0 = c.t1 = nx ? nx.t0 : t1; } });
}
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [[48, 55, 59, 64], [45, 52, 60, 64], [41, 48, 57, 60], [43, 50, 57, 62]];
function scheduleChord(ctx, dest, t, len, k) {
  CHORDS[k % CHORDS.length].forEach((m, j) => {
    [-5, 5].forEach((det) => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = j % 2 ? 'triangle' : 'sine';
      o.frequency.value = midi(m); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.value = 1100;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.02, t + 2.2);
      g.gain.setValueAtTime(0.02, t + len - 2.4);
      g.gain.linearRampToValueAtTime(0, t + len + 1.5);
      o.connect(f); f.connect(g); g.connect(dest);
      o.start(t); o.stop(t + len + 1.6);
    });
  });
}
function startAmbient(ctx, out, level = 1) {
  const g = ctx.createGain(); g.gain.value = level; g.connect(out);
  let k = 0, next = ctx.currentTime + 0.1;
  const tick = () => { while (next < ctx.currentTime + 12) { scheduleChord(ctx, g, next, 8, k++); next += 8; } };
  tick();
  const iv = setInterval(tick, 2000);
  return { stop() { clearInterval(iv); try { g.disconnect(); } catch (e) { /* ok */ } } };
}
const BEATS = {
  afrobeat: { bpm: 105, k: [0, 3, 6, 10, 12], s: [4, 12], h: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], swing: 0.06 },
  rap: { bpm: 90, k: [0, 7, 10], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14, 15], swing: 0.04 },
  pop: { bpm: 118, k: [0, 4, 8, 12], s: [4, 12], h: [2, 6, 10, 14], swing: 0 },
  lofi: { bpm: 78, k: [0, 7, 10], s: [4, 12], h: [2, 6, 10, 14], swing: 0.1, soft: true, pad: true }
};
function noiseBuf(ctx) {
  if (!ctx._noise) { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ctx._noise = b; }
  return ctx._noise;
}
function drum(ctx, out, t, type, soft) {
  const g = ctx.createGain(); g.connect(out);
  if (type === 'k') {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(soft ? 0.7 : 0.95, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g); o.start(t); o.stop(t + 0.34);
  } else {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    n.buffer = noiseBuf(ctx);
    f.type = type === 's' ? 'bandpass' : 'highpass'; f.frequency.value = type === 's' ? 1800 : 7500;
    const peak = type === 's' ? (soft ? 0.22 : 0.4) : 0.1, dec = type === 's' ? 0.16 : 0.05;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dec);
    n.connect(f); f.connect(g); n.start(t); n.stop(t + dec + 0.02);
  }
}
function startBeat(ctx, out, style) {
  const b = BEATS[style] || BEATS.pop;
  const g = ctx.createGain(); g.gain.value = 0.55; g.connect(out);
  const step = 60 / b.bpm / 4;
  let n = 0, next = ctx.currentTime + 0.15;
  const tick = () => {
    while (next < ctx.currentTime + 0.4) {
      const s = n % 16;
      if (b.k.includes(s)) drum(ctx, g, next, 'k', b.soft);
      if (b.s.includes(s)) drum(ctx, g, next, 's', b.soft);
      if (b.h.includes(s)) drum(ctx, g, next, 'h', b.soft);
      next += step * (b.swing ? (n % 2 ? 1 - b.swing : 1 + b.swing) : 1);
      n++;
    }
  };
  tick();
  const iv = setInterval(tick, 50);
  const pad = b.pad ? startAmbient(ctx, g, 1.4) : null;
  return { stop() { clearInterval(iv); if (pad) pad.stop(); try { g.disconnect(); } catch (e) { /* ok */ } } };
}
function encodeWav(buf) {
  const ch = buf.getChannelData(0), n = ch.length, sr = buf.sampleRate;
  const ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) { const s = clamp(ch[i], -1, 1); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}
/* Mixe voix (morceaux mp3) + ambiance calme -> WAV. Retourne aussi les durées exactes. */
async function mixFocus(blobs) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) throw new Error('OfflineAudioContext indisponible');
  const SR = 22050, lead = 2, tail = 3;
  const probe = new OAC(1, SR, SR);
  const bufs = [];
  for (const b of blobs) bufs.push(await probe.decodeAudioData(await b.arrayBuffer()));
  const durs = bufs.map((b) => b.duration);
  const total = lead + durs.reduce((a, b) => a + b, 0) + tail;
  const ctx = new OAC(1, Math.ceil(total * SR), SR);
  const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  const amb = ctx.createGain(); amb.gain.value = 0.55; amb.connect(comp);
  for (let t = 0, k = 0; t < total; t += 8, k++) scheduleChord(ctx, amb, t, 8, k);
  let at = lead;
  bufs.forEach((b) => { const s = ctx.createBufferSource(); s.buffer = b; s.connect(comp); s.start(at); at += b.duration; });
  const out = await ctx.startRendering();
  return { blob: encodeWav(out), durs, lead, total };
}

/* ============ 7. GÉNÉRATION ============ */
const STEPS = {
  podcast: ['Rédaction du dialogue', 'Voix du Professeur et de l’Élève', 'Assemblage de l’épisode'],
  music: ['Écriture des paroles', 'Composition et chant', 'Finalisation de la chanson'],
  focus: ['Rédaction du résumé', 'Voix douce', 'Mixage avec l’ambiance']
};
const Prog = {
  n: 0,
  open(title, steps) {
    this.n = steps.length;
    openModal(`<h2>${esc(title)}</h2><div class="bar-prog"><i id="pg-bar"></i></div><div class="steps">${steps.map((s, i) => `<div class="step" id="pg-${i}"><span class="mark"></span><div>${esc(s)}<small id="pg-s${i}"></small></div></div>`).join('')}</div><p class="small muted">Garde cette page ouverte pendant la création.</p>`, false);
  },
  set(i, sub) {
    for (let k = 0; k < this.n; k++) {
      const el = $('#pg-' + k); if (!el) return;
      el.className = 'step ' + (k < i ? 'ok' : k === i ? 'now' : '');
      $('.mark', el).innerHTML = k < i ? ICON.check : '';
    }
    this.sub(sub || '', i);
    const b = $('#pg-bar'); if (b) b.style.width = Math.round((i / this.n) * 100 + 6) + '%';
  },
  sub(t, i) { const el = $('#pg-s' + (i ?? this.cur)); if (el) el.textContent = t || ''; if (i != null) this.cur = i; },
  cur: 0,
  close() { closeModal(); }
};

function buildTrack(format, style, sc, course) {
  const base = { id: uid('t'), format, createdAt: Date.now(), hasAudio: false, duration: 0 };
  if (format === 'podcast') return Object.assign(base, { title: clean(sc.titre) || `Podcast — ${course.title}`, cues: sc.dialogue.map((l) => ({ sp: l.role === 'eleve' ? 'eleve' : 'prof', text: clean(l.texte) })) });
  if (format === 'music') return Object.assign(base, { style, title: clean(sc.titre) || `${STYLE_INFO[style].label} — ${course.title}`, lyricsText: sc.paroles, cues: parseLyrics(sc.paroles) });
  return Object.assign(base, { title: `Lecture focus — ${course.title}`, cues: sentences(clean(sc.resume)).map((t) => ({ sp: 'narr', text: t })) });
}

/* Génère l'audio réel d'une piste. Hooks : onSub(texte), onStep(i) */
async function makeAudio(course, track, { ambient = true, onSub = () => {}, onStep = () => {} } = {}) {
  const lines = track.cues.filter((c) => c.sp !== 'sec');
  const prov = cfg().TTS_PROVIDER || 'gemini';
  if (track.format !== 'music') {
    if (prov === 'browser') throw new RetaError('Voix du navigateur choisies dans Réglages : aucun fichier audio généré.', 'nokey');
    if (prov === 'elevenlabs' && !hasKey(cfg().ELEVENLABS_API_KEY)) throw new RetaError('Sans clé ElevenLabs, la lecture utilise les voix du navigateur.', 'nokey');
  }
  if (track.format === 'podcast') {
    if (prov === 'gemini') {
      onSub('Voix Gemini : enregistrement du dialogue…');
      const blob = await geminiTTS({
        turns: lines.map((c) => ({ text: c.text, speaker: c.sp === 'eleve' ? 'Eleve' : 'Prof', style: c.sp === 'eleve' ? 'voix jeune, curieuse et enthousiaste' : 'voix posée, claire et pédagogue' })),
        voices: { Prof: cfg().GEMINI_VOICE_PROF, Eleve: cfg().GEMINI_VOICE_ELEVE }
      });
      onStep(2); onSub('Calage des répliques…');
      const D = (await blobDuration(blob)) || Math.max(30, lines.length * 7);
      spread(lines, 0, D);
      await finishTrack(track, blob, D);
    } else {
      let done = 0;
      const blobs = await pool(lines, 2, async (c) => { const b = await eleven(c.text, voiceFor(c.sp)); onSub(`Voix ${++done}/${lines.length}`); return b; });
      onStep(2); onSub('Calcul des durées…');
      const durs = await Promise.all(blobs.map(blobDuration));
      let t = 0; lines.forEach((c, i) => { c.t0 = t; c.t1 = t + durs[i]; t += durs[i]; });
      await finishTrack(track, new Blob(blobs, { type: 'audio/mpeg' }), t);
    }
  } else if (track.format === 'focus') {
    const limit = prov === 'gemini' ? 3000 : 1500;
    const chunks = []; let cur = [], len = 0;
    lines.forEach((c) => { if (len + c.text.length > limit && cur.length) { chunks.push(cur); cur = []; len = 0; } cur.push(c); len += c.text.length; });
    if (cur.length) chunks.push(cur);
    let done = 0;
    const blobs = await pool(chunks, prov === 'gemini' ? 1 : 2, async (ch) => {
      const text = ch.map((c) => c.text).join(' ');
      const b = prov === 'gemini'
        ? await geminiTTS({ turns: [{ text, style: 'voix douce, lente et apaisante' }], voices: { Narratrice: cfg().GEMINI_VOICE_NARR } })
        : await eleven(text, cfg().VOICE_NARR);
      onSub(`Voix ${++done}/${chunks.length}`); return b;
    });
    onStep(2);
    let final = null, durs = null, lead = 0;
    if (ambient) {
      try { onSub('Mixage de l’ambiance calme…'); const m = await mixFocus(blobs); final = m.blob; durs = m.durs; lead = m.lead; } catch (e) { console.warn('Mixage impossible, voix seule', e); toast('Ambiance indisponible sur cet appareil : voix seule.'); }
    }
    if (!final) { final = prov === 'gemini' ? await mergeWav(blobs) : new Blob(blobs, { type: 'audio/mpeg' }); durs = await Promise.all(blobs.map(blobDuration)); }
    let t = lead; chunks.forEach((ch, i) => { spread(ch, t, t + durs[i]); t += durs[i]; });
    await finishTrack(track, final, durs.reduce((x, y) => x + y, 0) + lead + (lead ? 3 : 0));
  } else {
    const res = await musicGenerate({ lyrics: track.lyricsText, style: track.style || 'pop' }, onSub);
    onStep(2); onSub('Calage des paroles…');
    let D;
    if (res.blob) D = await blobDuration(res.blob); else D = await mediaDuration(res.remoteUrl);
    if (!D) D = Math.max(60, lines.length * 6);
    spread(track.cues, D * 0.07, D * 0.95);
    if (res.blob) await finishTrack(track, res.blob, D);
    else { track.remoteUrl = res.remoteUrl; track.duration = D; track.demo = false; Store.save(); }
  }
}
async function finishTrack(track, blob, duration) {
  await DB.put(track.id, blob);
  track.hasAudio = true; track.mime = blob.type || 'audio/mpeg'; track.duration = duration; track.demo = false;
  Store.save();
}

async function generate() {
  const d = S.draft, prof = activeProfile();
  if (!hasKey(cfg().GEMINI_API_KEY)) return openSettings('Ajoute ta clé Gemini pour que RETA puisse rédiger le script.');
  if (d.text.trim().length < 40) return toast('Le texte du cours est trop court (40 caractères minimum).', 'err');
  Prog.open('Création en cours', STEPS[d.format]);
  Prog.set(0, 'Gemini lit ton cours…');
  try {
    let course = d.courseId ? findCourse(d.courseId) : null;
    const sc = await writeScript(d.format, course || { title: d.title || 'Mon cours', subject: d.subject, text: d.text }, d.style, prof.level);
    if (!course) {
      course = { id: uid('c'), title: d.title.trim() || clean(sc.titre) || 'Mon cours', subject: d.subject.trim(), text: d.text.trim(), createdAt: Date.now(), tracks: [] };
      prof.courses.unshift(course);
    }
    const track = buildTrack(d.format, d.style, sc, course);
    course.tracks.unshift(track);
    Store.save();
    Prog.set(1, d.format === 'music' ? 'Envoi des paroles au studio…' : 'Enregistrement des voix…');
    try {
      await makeAudio(course, track, { ambient: d.ambient, onSub: (t) => Prog.sub(t), onStep: (i) => Prog.set(i, '') });
    } catch (e) {
      console.warn(e);
      toast(e.kind === 'nokey' ? e.message : (e.message || 'Audio indisponible') + (track.format !== 'music' ? ' Lecture avec les voix du navigateur.' : ' Les paroles sont enregistrées : relance la composition depuis le lecteur.'), e.kind === 'nokey' ? '' : 'err');
    }
    Prog.set(3, '');
    await sleep(250);
    Prog.close(); S.draft = null;
    await openPlayer(course.id, track.id);
  } catch (e) { Prog.close(); toastErr(e); }
}

/* ============ 8. LECTEUR (studio + karaoké + waveform) ============ */
const P = {
  audio: null, ctx: null, analyser: null, master: null, srcNode: null, backing: null,
  course: null, track: null, mode: 'speech', cues: [], idx: -1, rate: 1, playing: false, url: null, analyserOn: false,
  sIdx: 0, sFrac: 0, sTok: 0, seeking: false, raf: 0, lastCue: -2, backingOn: false, hist: false,
  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 256; this.analyser.smoothingTimeConstant = 0.8;
      this.master = this.ctx.createGain();
      this.master.connect(this.analyser); this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  },
  nonSec() { return this.cues.filter((c) => c.sp !== 'sec'); },
  async load(course, track) {
    this.stop(true);
    this.course = course; this.track = track; this.cues = track.cues; this.idx = -1; this.lastCue = -2; this.sIdx = 0; this.sFrac = 0; this.hist = false;
    this.mode = 'speech'; this.analyserOn = false; this.dlHref = ''; this.dlName = '';
    let blob = null;
    if (track.hasAudio) { try { blob = await DB.get(track.id); } catch (e) { blob = null; } }
    const safe = (track.title || 'reta').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60);
    if (blob) {
      this.mode = 'audio'; this.url = URL.createObjectURL(blob); this.analyserOn = true;
      this.dlHref = this.url; this.dlName = `RETA-${safe}.${/wav/.test(blob.type) ? 'wav' : 'mp3'}`;
    } else if (track.remoteUrl) {
      this.mode = 'audio'; this.url = track.remoteUrl; this.analyserOn = false;
      this.dlHref = track.remoteUrl; this.dlName = '';
    }
    if (this.mode === 'audio') {
      const a = new Audio(); a.preload = 'auto'; a.src = this.url; a.playbackRate = this.rate;
      a.onended = () => this.ended();
      a.onerror = () => { toast('Lecture audio impossible, bascule sur les voix du navigateur.', 'err'); this.mode = 'speech'; syncUI(); };
      this.audio = a;
    }
  },
  voices() {
    const sc = (v) => (/natural|neural|online|google|premium|enhanced/i.test(v.name) ? 2 : 0) + (/^fr[-_]FR/i.test(v.lang) ? 1 : 0);
    return (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^fr/i.test(v.lang)).sort((a, b) => sc(b) - sc(a));
  },
  startBacking() {
    this.stopBacking();
    const t = this.track, ctx = this.ensureCtx();
    if (this.mode === 'speech' && !t.hasAudio) {
      this.backing = t.format === 'music' ? startBeat(ctx, this.master, t.style || 'pop') : t.format === 'focus' ? startAmbient(ctx, this.master, 1.3) : null;
    }
    this.backingOn = !!this.backing;
  },
  stopBacking() { if (this.backing) this.backing.stop(); this.backing = null; this.backingOn = false; },
  async play() {
    if (!this.track) return;
    const ctx = this.ensureCtx();
    try { await ctx.resume(); } catch (e) { /* ok */ }
    if (this.mode === 'audio') {
      if (this.analyserOn && !this.srcNode) { this.srcNode = ctx.createMediaElementSource(this.audio); this.srcNode.connect(this.master); }
      this.audio.playbackRate = this.rate;
      try { await this.audio.play(); } catch (e) { toastErr(new RetaError('Lecture bloquée par le navigateur : touche Lecture à nouveau.', 'audio')); return; }
    } else {
      if (!this.backing) this.startBacking();
      this.speakFrom(this.sIdx);
    }
    this.playing = true;
    if (!this.hist) { this.hist = true; pushHistory(this.course.id, this.track.id); }
    this.startLoop(); syncUI(); mediaSession();
  },
  pause() {
    if (this.mode === 'audio') { if (this.audio) this.audio.pause(); }
    else { this.sTok++; if (window.speechSynthesis) speechSynthesis.cancel(); if (this.ctx && this.backing) this.ctx.suspend().catch(() => {}); }
    this.playing = false; syncUI();
  },
  toggle() { return this.playing ? this.pause() : this.play(); },
  stop(silent) {
    this.sTok++;
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (this.audio) { this.audio.pause(); this.audio.onended = null; this.audio.onerror = null; this.audio.src = ''; this.audio = null; }
    if (this.srcNode) { try { this.srcNode.disconnect(); } catch (e) { /* ok */ } this.srcNode = null; }
    this.stopBacking();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.url && this.url.startsWith('blob:')) URL.revokeObjectURL(this.url);
    this.url = null; this.playing = false; cancelAnimationFrame(this.raf);
    if (!silent) syncUI();
  },
  ended() {
    this.playing = false; this.stopBacking(); this.sIdx = 0; this.sFrac = 0;
    if (this.audio) this.audio.currentTime = 0;
    this.idx = -1; this.lastCue = -2; syncUI(); paintFrame();
  },
  speakFrom(i) {
    const tok = ++this.sTok;
    if (window.speechSynthesis) speechSynthesis.cancel();
    const cues = this.cues;
    while (i < cues.length && cues[i].sp === 'sec') i++;
    if (i >= cues.length) { this.ended(); return; }
    this.sIdx = i; this.sFrac = 0; this.idx = i;
    const c = cues[i];
    if (!window.speechSynthesis) { toastErr(new RetaError('Ce navigateur ne propose pas de voix de synthèse.', 'audio')); this.pause(); return; }
    const u = new SpeechSynthesisUtterance(c.text);
    const vs = this.voices();
    const v = c.sp === 'eleve' ? (vs[1] || vs[0]) : vs[0];
    u.lang = v ? v.lang : 'fr-FR'; if (v) u.voice = v;
    u.rate = this.rate; u.pitch = c.sp === 'eleve' && vs.length < 2 ? 1.3 : 1;
    u.onboundary = (e) => { if (tok === this.sTok && e.charIndex != null) this.sFrac = clamp(e.charIndex / Math.max(1, c.text.length), 0, 1); };
    const next = () => { if (tok === this.sTok) this.speakFrom(i + 1); };
    u.onend = next; u.onerror = next;
    speechSynthesis.speak(u);
  },
  progress() {
    if (this.mode === 'audio' && this.audio) {
      const dur = this.audio.duration && isFinite(this.audio.duration) ? this.audio.duration : (this.track.duration || 0);
      const cur = this.audio.currentTime || 0;
      return { cur, dur, frac: dur ? clamp(cur / dur, 0, 1) : 0 };
    }
    const ns = this.nonSec(), n = ns.length || 1;
    const pos = ns.indexOf(this.cues[this.sIdx]);
    const frac = clamp(((pos < 0 ? 0 : pos) + this.sFrac) / n, 0, 1);
    const dur = ns.reduce((s, c) => s + c.text.length / (15 * this.rate), 0);
    return { cur: frac * dur, dur, frac };
  },
  currentIdx() {
    if (this.mode === 'audio') {
      const t = this.audio ? this.audio.currentTime : 0;
      let found = -1;
      for (let i = 0; i < this.cues.length; i++) { const c = this.cues[i]; if (c.sp !== 'sec' && c.t0 != null && t >= c.t0 && t < c.t1) { found = i; break; } }
      return found >= 0 ? found : this.idx;
    }
    return this.sIdx;
  },
  cueFrac(i) {
    const c = this.cues[i]; if (!c) return 0;
    if (this.mode === 'audio' && c.t0 != null) return clamp((this.audio.currentTime - c.t0) / Math.max(0.05, c.t1 - c.t0), 0, 1);
    return this.sFrac;
  },
  seek(frac) {
    if (this.mode === 'audio' && this.audio) {
      const dur = this.audio.duration || this.track.duration; if (dur) this.audio.currentTime = frac * dur;
    } else {
      const ns = this.nonSec(); const c = ns[Math.min(ns.length - 1, Math.floor(frac * ns.length))];
      this.sIdx = this.cues.indexOf(c); this.sFrac = 0; this.idx = this.sIdx;
      if (this.playing) this.speakFrom(this.sIdx);
    }
    paintFrame(true);
  },
  seekCue(i) {
    const c = this.cues[i]; if (!c || c.sp === 'sec') return;
    if (this.mode === 'audio' && this.audio && c.t0 != null) this.audio.currentTime = c.t0 + 0.01;
    else { this.sIdx = i; this.sFrac = 0; this.idx = i; if (this.playing) this.speakFrom(i); }
    if (!this.playing) this.play(); else paintFrame(true);
  },
  skip(dir) {
    if (this.mode === 'audio' && this.audio) this.audio.currentTime = clamp(this.audio.currentTime + dir * 10, 0, this.audio.duration || 1e9);
    else {
      let i = this.sIdx + dir; while (this.cues[i] && this.cues[i].sp === 'sec') i += dir;
      if (this.cues[i]) { this.sIdx = i; this.sFrac = 0; this.idx = i; if (this.playing) this.speakFrom(i); }
    }
    paintFrame(true);
  },
  setRate(r) {
    this.rate = r;
    if (this.audio) this.audio.playbackRate = r;
    else if (this.playing) this.speakFrom(this.sIdx);
    syncUI();
  },
  startLoop() { cancelAnimationFrame(this.raf); const f = () => { paintFrame(); if (this.playing) this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
};

function pushHistory(courseId, trackId) {
  const p = activeProfile(); if (!p) return;
  p.history = [{ courseId, trackId, at: Date.now() }].concat((p.history || []).filter((h) => h.trackId !== trackId)).slice(0, 12);
  Store.save();
}
function mediaSession() {
  if (!('mediaSession' in navigator) || !P.track) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: P.track.title, artist: 'RETA', album: P.course.title });
    navigator.mediaSession.setActionHandler('play', () => P.play());
    navigator.mediaSession.setActionHandler('pause', () => P.pause());
    navigator.mediaSession.setActionHandler('seekbackward', () => P.skip(-1));
    navigator.mediaSession.setActionHandler('seekforward', () => P.skip(1));
  } catch (e) { /* ok */ }
}

/* ---- dessin de la waveform + mise à jour karaoké ---- */
function paintFrame(force) {
  const pl = $('#player'); if (!pl || pl.hidden) { updateMini(P.track ? P.progress().frac : 0); return; }
  const pr = P.progress();
  const seek = $('#seek');
  if (seek && !P.seeking) { seek.value = Math.round(pr.frac * 1000); seek.style.setProperty('--v', (pr.frac * 100) + '%'); }
  const tc = $('#t-cur'), td = $('#t-dur');
  if (tc) tc.textContent = fmtTime(pr.cur);
  if (td) td.textContent = P.mode === 'audio' || pr.dur ? (P.mode === 'speech' ? '≈ ' : '') + fmtTime(pr.dur) : '–:––';
  const i = P.currentIdx();
  const lines = $$('.kline');
  if (i !== P.lastCue || force) {
    P.lastCue = i;
    lines.forEach((el) => { const k = +el.dataset.i; el.classList.toggle('done', k < i); el.classList.toggle('on', k === i); if (k !== i) el.style.removeProperty('--p'); });
    const el = lines.find((e) => +e.dataset.i === i), box = $('#karaoke');
    if (el && box) box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2, behavior: force ? 'auto' : 'smooth' });
  }
  const on = $('.kline.on'); if (on) on.style.setProperty('--p', (P.cueFrac(i) * 100).toFixed(1) + '%');
  drawWave();
  updateMini(pr.frac);
}
let waveSeed = 0;
function drawWave() {
  const cv = $('#wave'); if (!cv) return;
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth * dpr, H = cv.clientHeight * dpr;
  if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H;
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  const n = 44, gap = 4 * dpr, bw = (W - gap * (n - 1)) / n;
  const real = P.analyser && ((P.mode === 'audio' && P.analyserOn) || P.backingOn);
  let data = null;
  if (real) { data = new Uint8Array(P.analyser.frequencyBinCount); P.analyser.getByteFrequencyData(data); }
  const cs = getComputedStyle(document.documentElement);
  const grad = g.createLinearGradient(0, 0, W, 0); grad.addColorStop(0, cs.getPropertyValue('--wave').trim() || '#5B3DF5'); grad.addColorStop(1, cs.getPropertyValue('--wave2').trim() || '#19C2A6');
  g.fillStyle = grad;
  waveSeed += 0.09;
  for (let i = 0; i < n; i++) {
    let v = 0;
    if (data && P.mode === 'audio') v = data[Math.floor(Math.pow(i / n, 1.5) * data.length * 0.7)] / 255;
    else {
      const sim = P.playing ? 0.22 + 0.5 * Math.abs(Math.sin(waveSeed + i * 0.55) * Math.cos(waveSeed * 0.7 + i * 0.21)) : 0.06;
      const rb = data ? data[Math.floor(Math.pow(i / n, 1.5) * data.length * 0.6)] / 255 * 0.7 : 0;
      v = Math.max(sim, rb);
    }
    const h = Math.max(4 * dpr, v * H), x = i * (bw + gap), y = (H - h) / 2, r = Math.min(bw / 2, 6 * dpr);
    g.beginPath(); g.roundRect ? g.roundRect(x, y, bw, h, r) : g.rect(x, y, bw, h); g.fill();
  }
}

/* ---- ouverture / interface du lecteur ---- */
async function openPlayer(courseId, trackId, autoplay = true) {
  const course = findCourse(courseId); const track = course && course.tracks.find((t) => t.id === trackId);
  if (!track) return toast('Piste introuvable.', 'err');
  await P.load(course, track);
  renderPlayer(); $('#player').hidden = false; document.body.style.overflow = 'hidden';
  paintFrame(true);
  if (autoplay) P.play();
}
function closePlayer() { $('#player').hidden = true; document.body.style.overflow = ''; updateMini(); }
function renderPlayer() {
  const t = P.track, c = P.course;
  const label = (sp) => (sp === 'prof' ? 'Prof' : sp === 'eleve' ? 'Élève' : '');
  const karaoke = P.cues.map((cu, i) => cu.sp === 'sec' ? `<div class="ksec">${esc(cu.text)}</div>` : `<div class="kline sp-${cu.sp}" data-act="cue" data-i="${i}" role="button" tabindex="0">${label(cu.sp) ? `<span class="who">${label(cu.sp)}</span>` : ''}<span class="kt">${esc(cu.text)}</span></div>`).join('');
  const needAudio = !t.hasAudio && !t.remoteUrl;
  $('#player').innerHTML = `
    <div class="pl-top"><button class="icon-btn" data-act="player-close" aria-label="Réduire le lecteur">${ICON.down}</button>
      <div class="pl-meta"><strong>${esc(t.title)}</strong><span>${esc(c.title)} · ${esc(FORMAT[t.format].short)}${t.style ? ' · ' + esc(STYLE_INFO[t.style].label) : ''}</span></div><span class="badge" id="pl-mode"></span></div>
    <div class="pl-cover">${coverSVG(t.id, t.format, { live: true })}</div>
    <canvas id="wave" class="wave" aria-hidden="true"></canvas>
    <div class="karaoke" id="karaoke" aria-live="off">${karaoke}</div>
    <div class="pl-bar"><span id="t-cur">0:00</span><input type="range" id="seek" min="0" max="1000" value="0" aria-label="Position de lecture"><span id="t-dur">–:––</span></div>
    <div class="pl-ctl">
      <button class="skip" data-act="p-back" aria-label="Reculer">${ICON.prev}</button>
      <button class="round" data-act="p-toggle" id="pl-play" aria-label="Lecture">${ICON.play}</button>
      <button class="skip" data-act="p-fwd" aria-label="Avancer">${ICON.next}</button>
    </div>
    <div class="pl-extra">
      <button class="btn" data-act="p-rate" id="pl-rate">1×</button>
      <a class="btn" id="pl-dl" hidden>${ICON.dl} Télécharger</a>
      ${needAudio ? `<button class="btn primary" data-act="p-gen">${ICON.wand} ${t.format === 'music' ? 'Composer la chanson' : 'Voix réalistes'}</button>` : ''}
    </div>`;
  const sk = $('#seek');
  sk.addEventListener('pointerdown', () => { P.seeking = true; });
  sk.addEventListener('input', () => { sk.style.setProperty('--v', (sk.value / 10) + '%'); });
  sk.addEventListener('change', () => { P.seek(sk.value / 1000); P.seeking = false; });
  $('#karaoke').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.i) P.seekCue(+e.target.dataset.i); });
  syncUI();
}
function syncUI() {
  const pl = $('#player');
  if (pl && P.track) {
    pl.classList.toggle('is-playing', P.playing);
    const b = $('#pl-play'); if (b) { b.innerHTML = P.playing ? ICON.pause : ICON.play; b.setAttribute('aria-label', P.playing ? 'Pause' : 'Lecture'); }
    const r = $('#pl-rate'); if (r) r.textContent = P.rate + '×';
    const m = $('#pl-mode');
    if (m) {
      const real = P.mode === 'audio';
      m.textContent = real ? (P.track.format === 'music' ? 'Chanson réelle' : 'Voix réalistes') : 'Voix du navigateur';
      m.className = 'badge ' + (real ? 'live' : 'demo');
    }
    const dl = $('#pl-dl');
    if (dl) {
      if (P.dlHref && P.dlName) { dl.hidden = false; dl.href = P.dlHref; dl.download = P.dlName; dl.removeAttribute('target'); }
      else if (P.dlHref) { dl.hidden = false; dl.href = P.dlHref; dl.target = '_blank'; dl.rel = 'noopener'; dl.removeAttribute('download'); }
      else dl.hidden = true;
    }
  }
  updateMini();
}
function updateMini(frac) {
  const m = $('#mini');
  if (!P.track || S.view === 'home' || !activeProfile()) { m.hidden = true; return; }
  m.hidden = !$('#player').hidden;
  if (m.hidden) return;
  if (m.dataset.tid !== P.track.id) {
    m.dataset.tid = P.track.id;
    m.innerHTML = `${thumb(P.track.id, P.track.format)}<button class="grow" data-act="player-open" aria-label="Ouvrir le lecteur"><strong>${esc(P.track.title)}</strong><span class="small muted">${esc(FORMAT[P.track.format].short)}</span></button><button class="round" data-act="p-toggle" id="mini-play" aria-label="Lecture"></button><div class="mini-bar" id="mini-bar"></div>`;
  }
  const mp = $('#mini-play'); if (mp) mp.innerHTML = P.playing ? ICON.pause : ICON.play;
  const mb = $('#mini-bar'); if (mb && frac != null) mb.style.transform = `scaleX(${frac})`;
}

/* ============ 9. VUES ============ */
function openModal(html, closable = true) {
  const h = $('#modal');
  h.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  h.hidden = false;
  h.onclick = closable ? (e) => { if (e.target === h) closeModal(); } : null;
}
function closeModal() { const h = $('#modal'); h.hidden = true; h.innerHTML = ''; }

const status = (ok, label, hint) => `<div class="status"><span class="dot ${ok ? 'on' : 'off'}"></span><span><strong>${label}</strong> — ${ok ? 'connecté' : hint}</span></div>`;
function voiceStatus(c) {
  const p = c.TTS_PROVIDER || 'gemini';
  if (p === 'browser') return status(true, 'Voix du navigateur', '');
  return p === 'elevenlabs' ? status(hasKey(c.ELEVENLABS_API_KEY), 'Voix ElevenLabs', 'clé manquante : voix du navigateur en secours') : status(hasKey(c.GEMINI_API_KEY), 'Voix Gemini (gratuit)', 'clé Gemini manquante');
}
function statusBlock() {
  const c = cfg();
  return `<div class="status-list">${status(hasKey(c.GEMINI_API_KEY), 'Gemini', 'clé manquante')}${voiceStatus(c)}${status(hasKey(c.MUSIC_API_KEY), 'Musique', 'rythme intégré en mode démo')}</div>`;
}

const VIEWS = {
  home() {
    return `<div class="stack">
      <section class="hero">
        <div class="hero-covers" aria-hidden="true"><div class="cv-wrap c1">${coverSVG('hero-a', 'podcast', { live: true })}</div><div class="cv-wrap c3">${coverSVG('hero-c', 'focus', { live: true })}</div><div class="cv-wrap c2">${coverSVG('hero-b', 'music', { live: true })}</div></div>
        <h1>Tes cours, en podcast et en musique.</h1>
        <p>Photographie une page de ton cahier. RETA la transforme en dialogue, en chanson ou en lecture douce que tu écoutes partout.</p>
        <div class="row wrap"><button class="btn primary" data-act="guest">Commencer</button><button class="btn" data-act="open-settings">Connexions</button></div>
      </section>
      <h2>Essayer avec un profil élève</h2>
      <div class="profiles">${S.profiles.filter((p) => p.id !== 'guest').map((p) => `<button class="card profile-card" data-act="enter-profile" data-id="${p.id}"><span class="avatar" style="background:${p.color}">${esc(p.name[0])}</span><span class="grow"><strong>${esc(p.name)}</strong><br><span class="small muted">${esc(p.level)} · ${p.courses.length} cours prêt${p.courses.length > 1 ? 's' : ''}</span></span></button>`).join('')}</div>
      <div class="card card-pad stack"><h3>État des connexions</h3>${statusBlock()}</div>
    </div>`;
  },

  library() {
    const p = activeProfile();
    const hist = (p.history || []).map((h) => { const c = p.courses.find((x) => x.id === h.courseId); const t = c && c.tracks.find((x) => x.id === h.trackId); return t ? { c, t } : null; }).filter(Boolean).slice(0, 8);
    const courses = p.courses.map((c) => `
      <article class="card">
        <div class="post-head">${thumb(c.id, c.tracks[0] ? c.tracks[0].format : 'focus')}<div class="grow"><div class="post-title">${esc(c.title)}</div><div class="small muted">${esc(c.subject || 'Cours')} · ${ago(c.createdAt)}</div></div></div>
        <div class="post-body row wrap">${c.tracks.length ? [...new Set(c.tracks.map((t) => t.format))].map((f) => `<span class="chip">${FMT_ICON[f]}${esc(FORMAT[f].short)}</span>`).join('') : '<span class="small muted">Aucun audio pour l’instant</span>'}</div>
        <div class="post-actions"><button data-act="open-course" data-id="${c.id}">${ICON.play} Écouter</button><button data-act="add-format" data-id="${c.id}">${ICON.plus} Nouveau format</button><button data-act="del-course" data-id="${c.id}" aria-label="Supprimer le cours">${ICON.trash}</button></div>
      </article>`).join('');
    return `<div class="stack">
      <div class="greet"><span class="avatar" style="background:${p.color};width:48px;height:48px;font-size:1.2rem">${esc(p.name[0])}</span><div class="grow"><h1 style="font-size:1.5rem">Salut ${esc(p.name)}</h1><span class="muted small">${esc(p.level || 'Élève')} · ${p.courses.length} cours</span></div><button class="btn ghost" data-act="logout">Changer</button></div>
      ${hist.length ? `<h2>Reprendre</h2><div class="rail">${hist.map(({ c, t }) => `<button class="rail-item" data-act="play-track" data-c="${c.id}" data-t="${t.id}"><div class="cv-wrap">${coverSVG(t.id, t.format)}</div><strong>${esc(t.title)}</strong><span class="small muted">${esc(FORMAT[t.format].short)}</span></button>`).join('')}</div>` : ''}
      <h2>Mes cours</h2>
      ${courses || `<div class="card empty"><h3>Ta bibliothèque est vide</h3><p class="muted">Importe une photo, un PDF ou du texte pour créer ton premier audio.</p><button class="btn primary" data-act="nav" data-view="create">${ICON.plus} Nouveau cours</button></div>`}
    </div>`;
  },

  course() {
    const c = findCourse(S.params.id); if (!c) return '<p>Cours introuvable.</p>';
    return `<div class="stack">
      <div class="row"><button class="icon-btn" data-act="nav" data-view="library" aria-label="Retour">${ICON.back}</button><div class="grow"><h1 style="font-size:1.4rem">${esc(c.title)}</h1><span class="muted small">${esc(c.subject || 'Cours')}</span></div></div>
      <div class="card">${c.tracks.length ? c.tracks.map((t) => `<div class="track">${thumb(t.id, t.format)}<div class="grow"><strong>${esc(t.title)}</strong><br><span class="small muted">${esc(FORMAT[t.format].short)}${t.style ? ' · ' + esc(STYLE_INFO[t.style].label) : ''} · ${t.hasAudio || t.remoteUrl ? fmtTime(t.duration) : 'voix du navigateur'}</span></div><button class="round" data-act="play-track" data-c="${c.id}" data-t="${t.id}" aria-label="Écouter">${ICON.play}</button><button class="icon-btn" data-act="del-track" data-c="${c.id}" data-t="${t.id}" aria-label="Supprimer la piste">${ICON.trash}</button></div>`).join('') : '<div class="empty"><p class="muted">Aucune piste pour ce cours.</p></div>'}
        <details class="txt"><summary>Voir le texte du cours</summary><p>${esc(c.text)}</p></details></div>
      <button class="btn primary block" data-act="add-format" data-id="${c.id}">${ICON.plus} Créer un autre format</button>
    </div>`;
  },

  create() {
    const d = S.draft || (S.draft = newDraft());
    const c = cfg();
    if (d.step === 'source') {
      const tabs = [['camera', ICON.cam, 'Caméra'], ['file', ICON.file, 'Fichier'], ['text', ICON.text, 'Texte']];
      let body = '';
      if (d.tab === 'camera') {
        body = S.stream
          ? `<div class="cam"><video id="cam" playsinline muted></video><button class="shutter" data-act="cam-snap" aria-label="Prendre la photo"></button></div><button class="btn block" data-act="cam-stop">Terminer la prise de vue</button>`
          : `<div class="drop">${ICON.cam}<p><strong>Photographie ton cahier ou ton livre</strong></p><p class="small muted">Plusieurs pages possibles. Cadre bien le texte, avec une bonne lumière.</p><button class="btn primary" data-act="cam-start">Activer la caméra</button></div>`;
      } else if (d.tab === 'file') {
        body = `<div class="drop">${ICON.file}<p><strong>Importe un PDF, une image ou un fichier texte</strong></p><p class="small muted">JPG, PNG, PDF (jusqu’à 15 Mo) ou TXT</p><button class="btn primary" data-act="pick-file">Choisir des fichiers</button></div>`;
      } else {
        body = `<label class="f">Colle le texte de ton cours<textarea class="ta" data-bind="text" placeholder="Colle ici ta leçon…">${esc(d.text)}</textarea></label><button class="btn primary block" data-act="use-text">Continuer</button>`;
      }
      const thumbs = d.files.length ? `<div class="thumbs">${d.files.map((f, i) => `<div class="scan-box ${S.scanning ? 'scanning' : ''}">${f.preview ? `<img src="${f.preview}" alt="Page ${i + 1}">` : '<span class="pdf">PDF</span>'}${S.scanning ? '' : `<button class="rm" data-act="rm-file" data-i="${i}" aria-label="Retirer">${ICON.x}</button>`}</div>`).join('')}</div>
        <button class="btn primary block" data-act="analyse" ${S.scanning ? 'disabled' : ''}>${S.scanning ? 'Lecture en cours…' : `${ICON.wand} Lire mon cours (${d.files.length} ${d.files.length > 1 ? 'pages' : 'page'})`}</button>` : '';
      return `<div class="stack"><h1 style="font-size:1.6rem">Nouveau cours</h1><div class="tabs" role="tablist">${tabs.map(([k, i, l]) => `<button role="tab" class="${d.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}" aria-selected="${d.tab === k}">${i}${l}</button>`).join('')}</div>${body}${thumbs}</div>`;
    }
    const needEleven = d.format !== 'music', gOk = hasKey(c.GEMINI_API_KEY);
    const notes = [];
    if (!gOk) notes.push('<div class="note warn">La clé Gemini manque : ouvre Réglages pour la coller.</div>');
    const prov = c.TTS_PROVIDER || 'gemini';
    if (needEleven && prov === 'elevenlabs' && !hasKey(c.ELEVENLABS_API_KEY)) notes.push('<div class="note">Sans clé ElevenLabs, l’écoute se fera avec les voix du navigateur.</div>');
    if (needEleven && prov === 'browser') notes.push('<div class="note">Source des voix : navigateur (pas de fichier à télécharger). Change-la dans Réglages.</div>');
    if (d.format === 'music' && !hasKey(c.MUSIC_API_KEY)) notes.push('<div class="note">Sans clé musicale, RETA écrira les paroles et les jouera sur un rythme intégré (mode démo).</div>');
    return `<div class="stack">
      <div class="row"><button class="icon-btn" data-act="${d.courseId ? 'back-course' : 'back-source'}" aria-label="Retour">${ICON.back}</button><h1 style="font-size:1.5rem">${d.courseId ? 'Nouveau format' : 'Vérifie ton cours'}</h1></div>
      ${d.courseId ? '' : `<label class="f">Titre<input class="in" data-bind="title" value="${esc(d.title)}" placeholder="Ex. La photosynthèse"></label><label class="f">Matière<input class="in" data-bind="subject" value="${esc(d.subject)}" placeholder="Ex. SVT"></label><label class="f">Texte du cours<textarea class="ta" data-bind="text">${esc(d.text)}</textarea></label>`}
      <h2>Choisis un format</h2>
      <div class="formats">${Object.keys(FORMAT).map((f) => `<button class="fmt ${d.format === f ? 'sel' : ''}" data-act="set-format" data-f="${f}">${thumb('fmt-' + f, f)}<span><strong>${FORMAT[f].label}</strong><span class="small muted">${FORMAT[f].desc}</span></span></button>`).join('')}</div>
      ${d.format === 'music' ? `<h2>Style musical</h2><div class="row wrap">${Object.keys(STYLE_INFO).map((s) => `<button class="chip ${d.style === s ? 'sel' : ''}" data-act="set-style" data-s="${s}">${STYLE_INFO[s].label}</button>`).join('')}</div>` : ''}
      ${d.format === 'focus' ? `<label class="switch"><input type="checkbox" data-act="toggle-ambient" ${d.ambient ? 'checked' : ''}> Ajouter une ambiance instrumentale calme</label>` : ''}
      ${notes.join('')}
      <button class="btn primary block" data-act="generate" ${gOk ? '' : 'disabled'}>${ICON.wand} Créer l’audio</button>
    </div>`;
  }
};

function render() {
  const v = $('#view');
  if (S.view !== 'home' && !activeProfile()) S.view = 'home';
  v.innerHTML = VIEWS[S.view]();
  if (S.view === 'create') { const cam = $('#cam'); if (cam && S.stream) { cam.srcObject = S.stream; cam.play().catch(() => {}); } }
  chrome();
}
function chrome() {
  const p = activeProfile(), home = S.view === 'home';
  $('#tabbar').hidden = !p || home;
  document.body.classList.toggle('no-tabs', !p || home);
  const av = $('#btn-avatar'); av.hidden = !p;
  if (p) { av.textContent = p.name[0]; av.style.background = p.color; }
  $$('#tabbar button[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === S.view || (S.view === 'course' && b.dataset.view === 'library')));
  $('#btn-theme').innerHTML = document.documentElement.dataset.theme === 'dark' ? ICON.sun : ICON.moon;
  updateMini();
}
function go(view, params = {}) {
  stopCamera(); S.view = view; S.params = params; render(); window.scrollTo(0, 0);
}

/* ---- caméra & fichiers ---- */
async function startCamera() {
  try {
    S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
    render();
  } catch (e) { toast('Caméra inaccessible : autorise l’accès dans ton navigateur ou utilise « Fichier ».', 'err'); }
}
function stopCamera() { if (S.stream) { S.stream.getTracks().forEach((t) => t.stop()); S.stream = null; } }
function snap() {
  const v = $('#cam'); if (!v || !v.videoWidth) return;
  const k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
  const cv = document.createElement('canvas'); cv.width = v.videoWidth * k; cv.height = v.videoHeight * k;
  cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL('image/jpeg', 0.85);
  S.draft.files.push({ name: 'photo.jpg', mime: 'image/jpeg', b64: url.split(',')[1], preview: url });
  toast('Page ajoutée ✓', 'ok'); render();
}
function readB64(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); }); }
function imageToJpeg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
      cv.width = im.width * k; cv.height = im.height * k; cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(u); const url = cv.toDataURL('image/jpeg', 0.85); res({ name: file.name, mime: 'image/jpeg', b64: url.split(',')[1], preview: url });
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new RetaError(`Image illisible : ${file.name}`, 'file')); };
    im.src = u;
  });
}
async function handleFiles(list) {
  const d = S.draft || (S.draft = newDraft());
  for (const f of Array.from(list)) {
    try {
      if (/^image\//.test(f.type)) d.files.push(await imageToJpeg(f));
      else if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        if (f.size > 15 * 1024 * 1024) { toast(`${f.name} dépasse 15 Mo.`, 'err'); continue; }
        d.files.push({ name: f.name, mime: 'application/pdf', b64: await readB64(f), preview: null });
      } else if (/^text\//.test(f.type) || /\.txt$/i.test(f.name)) {
        d.text = (d.text ? d.text + '\n\n' : '') + (await f.text()); d.title = d.title || f.name.replace(/\.[^.]+$/, '');
      } else toast(`Format non pris en charge : ${f.name}`, 'err');
    } catch (e) { toastErr(e); }
  }
  if (d.text.trim().length >= 40 && !d.files.length) d.step = 'edit';
  render();
}
async function analyse() {
  const d = S.draft;
  if (!d.files.length) return;
  S.scanning = true; render();
  try {
    const parts = [{ text: PROMPTS.ocr }].concat(d.files.map((f) => ({ inline_data: { mime_type: f.mime, data: f.b64 } })));
    const r = await gemini(parts, { json: true, temperature: 0.1 });
    const txt = String(r.texte || '').trim();
    if (txt.length < 20) throw new RetaError('Aucun texte détecté. Reprends la photo plus près, bien éclairée et bien droite.', 'ocr');
    d.text = (d.text ? d.text + '\n\n' : '') + txt; d.title = d.title || clean(r.titre) || ''; d.subject = d.subject || clean(r.matiere) || ''; d.step = 'edit';
  } catch (e) { toastErr(e); } finally { S.scanning = false; render(); }
}

/* ---- réglages ---- */
function openSettings(msg) {
  const c = cfg();
  openModal(`<h2>Réglages</h2>${msg ? `<div class="note warn">${esc(msg)}</div>` : ''}
    <div class="sec"><h3>Gemini (Google AI Studio)</h3><label class="f">Clé API<input class="in" id="s-gem" type="password" autocomplete="off" value="${esc(c.GEMINI_API_KEY)}" placeholder="Colle ta clé Gemini"></label><label class="f">Modèle<input class="in" id="s-gemm" value="${esc(c.GEMINI_MODEL)}"></label><button class="btn" data-act="test-gemini">Tester Gemini</button></div>
    <div class="sec"><h3>Voix du podcast et de la lecture focus</h3>
      <label class="f">Source des voix<select class="sel" id="s-tp"><option value="gemini" ${(c.TTS_PROVIDER || 'gemini') === 'gemini' ? 'selected' : ''}>Gemini — palier gratuit (recommandé)</option><option value="elevenlabs" ${c.TTS_PROVIDER === 'elevenlabs' ? 'selected' : ''}>ElevenLabs — consomme des crédits</option><option value="browser" ${c.TTS_PROVIDER === 'browser' ? 'selected' : ''}>Voix du navigateur — illimité, plus robotique</option></select></label>
      <label class="f">Modèle de voix Gemini<select class="sel" id="s-gtm"><option value="gemini-3.8-flash-tts" ${c.GEMINI_TTS_MODEL !== 'gemini-3.8-flash-lite-tts' ? 'selected' : ''}>gemini-3.8-flash-tts (qualité)</option><option value="gemini-3.8-flash-lite-tts" ${c.GEMINI_TTS_MODEL === 'gemini-3.8-flash-lite-tts' ? 'selected' : ''}>gemini-3.8-flash-lite-tts (rapide)</option></select></label>
      <label class="f">Voix Gemini du Professeur<input class="in" id="s-gvp" value="${esc(c.GEMINI_VOICE_PROF)}"></label>
      <label class="f">Voix Gemini de l’Élève<input class="in" id="s-gve" value="${esc(c.GEMINI_VOICE_ELEVE)}"></label>
      <label class="f">Voix Gemini de la narration<input class="in" id="s-gvn" value="${esc(c.GEMINI_VOICE_NARR)}"></label>
      <button class="btn" data-act="test-gvoice">Tester la voix Gemini</button></div>
    <div class="sec"><h3>ElevenLabs (optionnel)</h3><label class="f">Clé API<input class="in" id="s-el" type="password" autocomplete="off" value="${esc(c.ELEVENLABS_API_KEY)}" placeholder="Colle ta clé ElevenLabs"></label>
      <label class="f">Voix du Professeur<select class="sel" id="s-vp"><option value="${esc(c.VOICE_PROF)}">${esc(c.VOICE_PROF)}</option></select></label>
      <label class="f">Voix de l’Élève<select class="sel" id="s-ve"><option value="${esc(c.VOICE_ELEVE)}">${esc(c.VOICE_ELEVE)}</option></select></label>
      <label class="f">Voix de la narration<select class="sel" id="s-vn"><option value="${esc(c.VOICE_NARR)}">${esc(c.VOICE_NARR)}</option></select></label>
      <div class="row wrap"><button class="btn" data-act="load-voices">Charger mes voix</button><button class="btn" data-act="test-eleven">Tester la voix</button></div></div>
    <div class="sec"><h3>Musique chantée</h3><label class="f">Passerelle<select class="sel" id="s-mp"><option value="sonauto" ${c.MUSIC_PROVIDER !== 'generic' ? 'selected' : ''}>Sonauto (clé sksonauto_…)</option><option value="generic" ${c.MUSIC_PROVIDER === 'generic' ? 'selected' : ''}>Passerelle compatible (Suno, Udio, Riffusion…)</option></select></label>
      <label class="f">Adresse de l’API<input class="in" id="s-me" value="${esc(c.MUSIC_API_ENDPOINT)}"></label><label class="f">Clé API<input class="in" id="s-mk" type="password" autocomplete="off" value="${esc(c.MUSIC_API_KEY)}" placeholder="Colle ta clé musicale"></label></div>
    <div class="sec"><h3>Application</h3><div class="row wrap">${S.installEvt ? '<button class="btn" data-act="install">Installer RETA</button>' : ''}<button class="btn" data-act="reset-demo">Réinitialiser les profils de test</button><button class="btn danger" data-act="clear-keys">Effacer mes clés locales</button></div></div>
    <div class="row"><button class="btn ghost grow" data-act="close-modal">Fermer</button><button class="btn primary grow" data-act="save-settings">Enregistrer</button></div>`);
}
function readSettings() {
  const v = (id) => ($('#' + id) ? $('#' + id).value.trim() : '');
  return { GEMINI_API_KEY: v('s-gem'), GEMINI_MODEL: v('s-gemm') || 'gemini-2.5-flash', ELEVENLABS_API_KEY: v('s-el'), VOICE_PROF: v('s-vp'), VOICE_ELEVE: v('s-ve'), VOICE_NARR: v('s-vn'), TTS_PROVIDER: v('s-tp') || 'gemini', GEMINI_TTS_MODEL: v('s-gtm'), GEMINI_VOICE_PROF: v('s-gvp'), GEMINI_VOICE_ELEVE: v('s-gve'), GEMINI_VOICE_NARR: v('s-gvn'), MUSIC_PROVIDER: v('s-mp'), MUSIC_API_ENDPOINT: v('s-me'), MUSIC_API_KEY: v('s-mk') };
}
function openSetup() {
  openModal(`<h2>Bienvenue sur RETA</h2><p class="muted">Colle tes clés pour activer l’IA, les voix et la musique. Elles restent dans ce navigateur. Tu peux aussi tout tester tout de suite avec 3 cours démo.</p>
    <label class="f">Clé Gemini<input class="in" id="s-gem" type="password" autocomplete="off" placeholder="AIza… ou AQ…"></label>
    <label class="f">Clé ElevenLabs<input class="in" id="s-el" type="password" autocomplete="off" placeholder="sk_…"></label>
    <label class="f">Clé musicale<input class="in" id="s-mk" type="password" autocomplete="off" placeholder="sksonauto_…"></label>
    <button class="btn primary block" data-act="save-setup">Enregistrer et commencer</button><button class="btn block ghost" data-act="skip-setup">Tester avec les cours démo</button>`, false);
}

/* ============ 10. ACTIONS & DÉMARRAGE ============ */
const ACT = {
  guest() {
    let g = S.profiles.find((p) => p.id === 'guest');
    if (!g) { g = { id: 'guest', name: 'Moi', level: '', color: '#5B3DF5', courses: [], history: [] }; S.profiles.push(g); }
    S.activeId = 'guest'; Store.save(); go('library');
  },
  'enter-profile'(el) { S.activeId = el.dataset.id; Store.save(); go('library'); },
  logout() { P.stop(true); P.track = null; S.activeId = null; Store.save(); go('home'); },
  nav(el) { if (el.dataset.view === 'create') S.draft = newDraft(); go(el.dataset.view); },
  theme() { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('reta.theme', t); document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0A0C13' : '#5B3DF5'; chrome(); },
  'open-settings'() { openSettings(); },
  'close-modal'() { closeModal(); },
  'save-settings'() { window.RETA_saveConfig(readSettings()); closeModal(); toast('Réglages enregistrés ✓', 'ok'); render(); },
  async 'test-gemini'() {
    window.RETA_saveConfig(readSettings());
    try { await gemini([{ text: 'Réponds uniquement par le mot : OK' }], { json: false, temperature: 0 }); toast('Gemini fonctionne ✓', 'ok'); } catch (e) { toastErr(e); }
  },
  async 'test-gvoice'() {
    window.RETA_saveConfig(readSettings());
    try {
      toast('Test de la voix Gemini en cours…');
      const b = await geminiTTS({ turns: [{ text: 'Bonjour, je suis la voix de RETA.' }], voices: { Prof: cfg().GEMINI_VOICE_PROF } });
      const a = new Audio(URL.createObjectURL(b)); await a.play(); toast('Voix Gemini fonctionnelle ✓', 'ok');
    } catch (e) { toastErr(e); }
  },
  async 'test-eleven'() {
    window.RETA_saveConfig(readSettings());
    try {
      toast('Test de la voix en cours…');
      const b = await eleven('Bonjour, je suis la voix de RETA.', cfg().VOICE_PROF);
      const a = new Audio(URL.createObjectURL(b)); await a.play(); toast('ElevenLabs fonctionne ✓', 'ok');
    } catch (e) { toastErr(e); }
  },
  async 'load-voices'() {
    window.RETA_saveConfig(readSettings());
    try {
      const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': cfg().ELEVENLABS_API_KEY } });
      if (!r.ok) throw new RetaError(r.status === 401 ? 'Cette clé ne peut pas lister les voix : garde les voix par défaut ou active « voices_read » sur la clé.' : `ElevenLabs (${r.status})`, 'eleven');
      const vs = (await r.json()).voices || [];
      ['s-vp', 's-ve', 's-vn'].forEach((id) => {
        const sel = $('#' + id), cur = sel.value;
        sel.innerHTML = vs.map((v) => `<option value="${esc(v.voice_id)}" ${v.voice_id === cur ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
      });
      toast(`${vs.length} voix chargées ✓`, 'ok');
    } catch (e) { toastErr(e); }
  },
  install() { if (S.installEvt) { S.installEvt.prompt(); S.installEvt = null; closeModal(); } },
  'reset-demo'() { S.profiles = seedProfiles(); S.activeId = null; Store.save(); closeModal(); P.stop(true); P.track = null; go('home'); toast('Profils de test réinitialisés ✓', 'ok'); },
  'clear-keys'() { window.RETA_resetConfig(); localStorage.removeItem('reta.setupDone'); closeModal(); toast('Clés locales effacées.'); render(); },
  'save-setup'() {
    const v = (id) => $('#' + id).value.trim();
    window.RETA_saveConfig({ GEMINI_API_KEY: v('s-gem'), ELEVENLABS_API_KEY: v('s-el'), MUSIC_API_KEY: v('s-mk') });
    localStorage.setItem('reta.setupDone', '1'); closeModal(); toast('Clés enregistrées ✓', 'ok'); render();
  },
  'skip-setup'() { localStorage.setItem('reta.setupDone', '1'); closeModal(); },
  tab(el) { stopCamera(); S.draft.tab = el.dataset.tab; render(); },
  'pick-file'() { $('#file-input').click(); },
  'cam-start'() { startCamera(); },
  'cam-snap'() { snap(); },
  'cam-stop'() { stopCamera(); render(); },
  'rm-file'(el) { S.draft.files.splice(+el.dataset.i, 1); render(); },
  analyse() { analyse(); },
  'use-text'() { const d = S.draft; if (d.text.trim().length < 40) return toast('Colle au moins quelques phrases de cours.', 'err'); d.step = 'edit'; render(); },
  'back-source'() { S.draft.step = 'source'; render(); },
  'back-course'() { go('course', { id: S.draft.courseId }); },
  'set-format'(el) { S.draft.format = el.dataset.f; render(); },
  'set-style'(el) { S.draft.style = el.dataset.s; render(); },
  'toggle-ambient'(el) { S.draft.ambient = el.checked; },
  generate() { generate(); },
  'open-course'(el) { go('course', { id: el.dataset.id }); },
  'add-format'(el) {
    const c = findCourse(el.dataset.id); if (!c) return;
    S.draft = Object.assign(newDraft(), { step: 'edit', courseId: c.id, title: c.title, subject: c.subject, text: c.text }); go('create');
  },
  'play-track'(el) { openPlayer(el.dataset.c, el.dataset.t); },
  async 'del-track'(el) {
    const c = findCourse(el.dataset.c); if (!c || !confirm('Supprimer cette piste ?')) return;
    if (P.track && P.track.id === el.dataset.t) { P.stop(true); P.track = null; }
    c.tracks = c.tracks.filter((t) => t.id !== el.dataset.t); DB.del(el.dataset.t).catch(() => {}); Store.save(); render();
  },
  'del-course'(el) {
    const p = activeProfile(), c = findCourse(el.dataset.id); if (!c || !confirm(`Supprimer « ${c.title} » et tous ses audios ?`)) return;
    c.tracks.forEach((t) => DB.del(t.id).catch(() => {}));
    if (P.track && c.tracks.some((t) => t.id === P.track.id)) { P.stop(true); P.track = null; }
    p.courses = p.courses.filter((x) => x.id !== c.id); Store.save(); render();
  },
  'player-close'() { closePlayer(); },
  'player-open'() { if (P.track) { $('#player').hidden = false; document.body.style.overflow = 'hidden'; renderPlayer(); paintFrame(true); } },
  'p-toggle'() { P.toggle(); },
  'p-back'() { P.skip(-1); },
  'p-fwd'() { P.skip(1); },
  'p-rate'() { const r = [0.75, 1, 1.25, 1.5]; P.setRate(r[(r.indexOf(P.rate) + 1) % r.length]); },
  cue(el) { P.seekCue(+el.dataset.i); },
  async 'p-gen'() {
    const c = P.course, t = P.track, was = P.playing; P.pause();
    Prog.open(t.format === 'music' ? 'Composition de la chanson' : 'Enregistrement des voix', ['Préparation', t.format === 'music' ? 'Composition et chant' : 'Voix réalistes', 'Finalisation']);
    Prog.set(1, '');
    try {
      await makeAudio(c, t, { ambient: true, onSub: (s) => Prog.sub(s), onStep: (i) => Prog.set(i, '') });
      Prog.close(); toast('Audio prêt ✓', 'ok');
      await openPlayer(c.id, t.id, was || true);
    } catch (e) { Prog.close(); toastErr(e); }
  }
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const fn = ACT[el.dataset.act];
  if (fn) { if (el.tagName === 'A') return; fn(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'file-input') { handleFiles(el.files).finally(() => { el.value = ''; }); return; }
  if (el.dataset && el.dataset.act === 'toggle-ambient') ACT['toggle-ambient'](el);
});
document.addEventListener('input', (e) => {
  const b = e.target.dataset && e.target.dataset.bind;
  if (b && S.draft) S.draft[b] = e.target.value;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#player').hidden) closePlayer(); else if (!$('#modal').hidden) closeModal(); }
  if (e.key === ' ' && !$('#player').hidden && !/INPUT|TEXTAREA|BUTTON|SELECT/.test(e.target.tagName)) { e.preventDefault(); P.toggle(); }
});
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; });
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => {};

function init() {
  const th = localStorage.getItem('reta.theme') || 'light';
  document.documentElement.dataset.theme = th;
  document.querySelector('meta[name=theme-color]').content = th === 'dark' ? '#0A0C13' : '#5B3DF5';
  $('#ti-lib').innerHTML = ICON.lib; $('#ti-new').innerHTML = ICON.plus; $('#ti-set').innerHTML = ICON.gear;
  Store.load();
  const q = new URLSearchParams(location.search);
  if (S.activeId && q.get('new')) { S.draft = newDraft(); S.view = 'create'; } else S.view = S.activeId ? 'library' : 'home';
  render();
  const c = cfg();
  if (!hasKey(c.GEMINI_API_KEY) && !hasKey(c.ELEVENLABS_API_KEY) && !hasKey(c.MUSIC_API_KEY) && !localStorage.getItem('reta.setupDone')) openSetup();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./service-worker.js').catch(() => {});
}
init();
