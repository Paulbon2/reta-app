# RETA — tes cours en audio et en musique (PWA)

RETA transforme un cours (photo, PDF, texte) en **podcast à 2 voix**, en **chanson** ou en **lecture focus**.
Application 100 % statique : HTML, CSS et JavaScript pur, sans étape de build.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | Page unique de l'application |
| `style.css` | Design, mode clair et mode sombre, animations |
| `app.js` | Toute la logique : appels API réels, lecteur, karaoké, waveform |
| `config.js` | Clés API et réglages centraux |
| `manifest.json`, `service-worker.js` | Installation PWA et coque hors-ligne |
| `vercel.json` | En-têtes de déploiement (caméra autorisée, cache du service worker) |
| `api/sonauto.js` | Passerelle serveur **optionnelle** (voir « Musique ») |
| `icons/` | Logo SVG, favicon et icônes PWA 192 et 512 |

## Les API utilisées (vrais appels `fetch()`)

- **Gemini** (`generativelanguage.googleapis.com`) : lecture des photos et PDF, écriture des dialogues et des paroles.
- **Voix Gemini** (même clé, palier gratuit) : voix par défaut du podcast (un seul envoi à 2 voix) et de la lecture focus. Modèles `gemini-3.8-flash-tts` ou `gemini-3.8-flash-lite-tts`, avec repli automatique sur l'ancien modèle si le nouveau format est refusé.
- **ElevenLabs** (`api.elevenlabs.io/v1/text-to-speech`) : option payante en crédits, à choisir dans Réglages > « Source des voix ».
- Si la voix choisie est indisponible (quota atteint), RETA lit le cours avec les voix du navigateur et te le dit.
- **Sonauto** (`api.sonauto.ai/v1/generations/v3`) : chanson chantée. Ta clé commence par `sksonauto_`, c'est donc l'API Sonauto.
  Pour une autre passerelle (Suno, Udio, Riffusion…), choisis « Passerelle compatible » dans Réglages : RETA envoie `POST {prompt, lyrics, tags, style}` et attend `{audio_url}` ou `{task_id}` (puis `GET <adresse>/<id>`).

## Les clés : où les mettre

- **`config.js`** : lu par tous les visiteurs de ton site, donc visible par n'importe qui.
- **Réglages dans l'application** : enregistrées dans le navigateur de chaque appareil (`localStorage`), prioritaires sur `config.js`.

> **À faire avant de rendre le site public** : régénère tes trois clés (elles ont été collées dans une conversation), puis laisse les champs vides dans `config.js` et saisis-les via Réglages. Sinon, n'importe qui pourra consommer tes crédits.

## Mettre RETA sur Vercel

**Méthode 1 : avec GitHub (la plus simple)**
1. Crée un dépôt GitHub et envoie-y **tout le contenu** de ce dossier (`index.html` doit être à la racine du dépôt, pas dans un sous-dossier).
2. Sur [vercel.com/new](https://vercel.com/new), connecte GitHub et importe le dépôt.
3. Réglages du projet : **Framework Preset = Other**, **Build Command** vide, **Output Directory** vide.
4. Clique sur **Deploy**. Vercel te donne une adresse `https://ton-projet.vercel.app`.

**Méthode 2 : en ligne de commande**
```bash
npm i -g vercel
cd chemin/vers/le/dossier-reta
vercel --prod
```
Réponds aux questions (framework : *Other*, pas de build). L'adresse s'affiche à la fin.

**Installer l'application** : ouvre l'adresse sur ton téléphone, puis « Ajouter à l'écran d'accueil » (Safari) ou « Installer l'application » (Chrome). La caméra exige une adresse en `https`, ce que Vercel fournit.

## Musique : le dossier `api/`

Les navigateurs peuvent bloquer les appels directs à `api.sonauto.ai` (règle CORS). Dans ce cas RETA bascule automatiquement sur `/api/sonauto`, une petite fonction Vercel incluse (aucune configuration, la clé n'est pas stockée). Elle limite le transfert à `sonauto.ai`. Hors Vercel (ouverture locale du fichier), cette passerelle n'existe pas.

## Tester en local

```bash
cd dossier-reta
python3 -m http.server 8080
```
Puis ouvre `http://localhost:8080` (la caméra fonctionne sur `localhost`).

## Ce qui fonctionne sans clé

Les 3 profils de test (Amina, Lucas, Youssef) et leurs cours sont écoutables tout de suite : voix du navigateur pour les dialogues et résumés, rythme et ambiance synthétisés pour la musique et le focus. Les paroles synchronisées (karaoké) fonctionnent dans tous les cas.

## Limites à connaître

- Les visualisations d'ondes sont réelles sur les fichiers audio générés. Avec les voix du navigateur, le navigateur ne donne pas accès au son : l'animation est alors simulée.
- Pour les chansons, les paroles sont calées proportionnellement sur la durée du morceau (l'API ne fournit pas les horaires ici) : le karaoké est approximatif.
- Les audios sont stockés dans IndexedDB, sur l'appareil. Vider les données du site les supprime.
- Le palier gratuit de Gemini a des limites de débit et Google peut y utiliser les données pour améliorer ses produits : évite d'y mettre des contenus personnels.
- Avec les voix Gemini, le podcast est généré en un seul envoi : les répliques sont calées proportionnellement sur l'audio, le karaoké est donc approximatif.
- Avec ElevenLabs, un podcast consomme environ 3 000 à 4 000 caractères de crédits.
- Fichiers PDF : 15 Mo maximum.
