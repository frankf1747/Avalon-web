# 阿瓦隆 · Avalon Web App

React + Vite + Tailwind + Firebase Firestore. Mobile-first player phones + iPad referee dashboard.

## Setup

```bash
npm install
cp .env.example .env     # fill in Firebase config
npm run dev
```

### Firebase

1. Create a Firebase project.
2. Enable **Authentication → Anonymous**.
3. Enable **Firestore** in production mode, then paste `firestore.rules` into the Rules tab.
4. Copy the web app config into `.env` (the four `VITE_FIREBASE_*` values).

### Assets you provide

- `public/images/roles/{merlin,percival,loyal,mordred,morgana,assassin,oberon,minion}.png` — role portraits.

### Language

The UI defaults to English; the EN / 中文 toggle in the top-right corner switches languages (saved per device in `localStorage`). All strings live in `src/i18n/strings.js`.

## Flow

- **/** — create room, join room, or join as narrator (a person who isn't playing, or an iPad on the table).
- **/room/:id** — player device. Drives through phases: lobby → roleReveal → night → nominate → vote → mission → (lady) → (assassin) → end.
- **/room/:id/referee** — narrator screen. Never in the player list, never receives a secret. `room.narrator` decides what it does:

| Setup | Runs the game (setup, start, night, continue, reveal, replay) | Reads the night script |
|---|---|---|
| `mode: 'person'` | the narrator | the narrator's device (pause, repeat, skip, or self-read) |
| `mode: 'screen'` | the host | the iPad, hands-free |
| `null` | the host | the host's phone, hands-free |

The host can always take over if a narrator or iPad drops out. Narration uses the device's built-in voice (`speechSynthesis`) in the language that device is set to.

## Deploy

Netlify auto-detects via `netlify.toml`. Add the four `VITE_FIREBASE_*` env vars in Netlify → Site settings → Environment.
