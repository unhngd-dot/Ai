# Doraemon — The Little Study Room

A storybook-inspired React + TypeScript study companion with an Android
Capacitor shell. Doraemon is the default companion in the real app—not just a
preview. This is an **unofficial fan project**, not an official anime product;
the character artwork is a custom rendition. See `NOTICE`.

## The experience

- A sunny study-room scene, pink Anywhere Door, chapter-like studies, and pocket
  details. The new **Doraemon** theme is the default; all existing themes and
  appearance controls are still available, including dark mode.
- A shared, faithful 2D Doraemon character on the welcome/loading screens and a
  live study companion card, drawn in his classic blue-cat form. Chat avatars
  use headshots from that same artwork rather than allocating a WebGL context
  per message.
- Thinking, writing, waiting, celebration, idle, and sleepy states; live reactions
  follow actual streaming/checkpoint state. Embedded rendering is capped at
  30 fps, pauses offscreen/in background tabs, honours reduced motion, and falls
  back to a matching portrait without WebGL. The study card has a pause button.
- Both real AI conversation modes use Doraemon’s warm, patient personality while
  retaining their direct-answer/deep-concept contracts. Fictional gadgets are
  not presented as real capabilities, and accuracy takes priority over roleplay.
- Existing studies, credentials, database paths, backup keys, and Android app ID
  are retained. A one-time migration upgrades only the former default visual
  settings; deliberately selected themes, custom colours, and hidden companions
  are preserved. Legacy `miko-v` version labels remain readable.

## Development

Use Node **24+** (required by Capacitor CLI).

```bash
npm ci
npm run dev -- --host 0.0.0.0
npm run typecheck
npm test
npm run test:server
npm run build
```

The normal app (`/` or `?app`) uses your configured provider and saved workspace.
A real provider key/backend is needed for live AI answers.

### Optional demos

- `?demo=doraemon` — standalone motion studio, with six selectable states,
  draggable rotation, speed, pause/replay, and camera controls.
- `?demo=doraemon-app` — the real app interface with an isolated, **scripted**
  gravity lesson. No real workspace/credentials are loaded or saved, no provider
  requests are sent, and sign-in/cloud sync are disabled. Reload discards sample
  studies and settings. The toolbar explicitly labels this sandbox.

```bash
# Default the local preview root to the sample app (or use MASCOT_DEMO=1 for studio).
MASCOT_DEMO=app npm run dev -- --host 0.0.0.0 --port 5173
```

These environment switches only change the dev-server landing route; production
always opens the live app by default. `previews/` contains local review images and
is not shipped in Git.

### Build paths

`vite.config.ts` reads `VITE_BASE` (default `/`). The default targets the Express
server serving `dist/` from the origin root, and any normal static host.

- **GitHub Pages** serves the repo under `/<repo>/`, so `.github/workflows/deploy.yml`
  builds with `VITE_BASE=/Ai/` (derived from the repository name).
- **Android** builds pass `--base=./` so assets resolve inside the Capacitor shell.

Never hardcode a deploy prefix in `vite.config.ts`; set `VITE_BASE` per target.

### Tests

- `npm test` — Vitest suites in `src/**/*.test.ts` (prompts/personality, parsing, settings migration,
  legacy update-label compatibility, scripted preview transport, and the animation rig).
- `npm run test:server` — Node's test runner against a temporary SQLite
  database, plus the rate-limiter unit tests.

Both run in CI alongside `typecheck` and `build`.

## Versioning and Android releases

- `package.json.version` is the semantic version: currently `1.1.2`.
- `package.json.android.versionCode` is the Android build number: currently `1798667897`.
- The app displays `doraemon-v1.1.2` (with the native build number when available).
- Git release tags use the `v<version>` format (for example, `v1.0.4`).

For each release, increment **both** `version` and `android.versionCode`. Never
reuse an Android version code. The Android build number uses a Unix timestamp,
so it remains greater than earlier timestamp-based test builds. If you installed
an older test APK with a lower version code, uninstall it before installing this
release; Android may otherwise report a downgrade.

The Android workflow builds signed APK and AAB artifacts and publishes them as
`doraemon-v<version>.apk` and `doraemon-v<version>.aab`.

Release signing uses the `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and
`KEY_PASSWORD` GitHub secrets.

## Updates

This source repository is private, and GitHub answers unauthenticated
release checks on private repos with 404 — so the app does **not** check
GitHub releases of this repo. Instead it reads a public update manifest
served from the owner's GitHub Pages site:

- Manifest: `https://unhngd-dot.github.io/doraemon/latest.json`
- APKs: `https://unhngd-dot.github.io/doraemon/doraemon-v<version>.apk`

On Android, Doraemon fetches that manifest when it opens, when it returns
to the foreground, and from **About → Updates → Check for updates**.
APK URLs are pinned to that Pages path (or a public GitHub release), and
the manifest's SHA-256 is verified after download before the installer
opens. `VITE_UPDATE_MANIFEST_URL` can override the manifest location at
build time (forks).

The Android release workflow mirrors each signed APK + manifest into the
public site repo (`unhngd-dot/unhngd-dot.github.io`, path `doraemon/`)
with `scripts/publish-update.mjs`. That needs a scoped write credential
stored as a repository *secret* in this repo — one-time setup:

1. GitHub → Settings → Developer settings → Fine-grained personal access
   tokens → Generate new token. Resource owner `unhngd-dot`, repository
   access: *Only select repositories* → `unhngd-dot.github.io`,
   permission **Contents: Read and write**. (Alternatively create an SSH
   deploy key with write access on that repo.)
2. This repo → Settings → Secrets and variables → Actions → add
   `UPDATE_SITE_TOKEN` with that value (or `UPDATE_SITE_DEPLOY_KEY` with
   the private SSH key).

Until a credential is configured the workflow warns and skips the mirror
step; publish manually any time with:

```bash
git clone https://github.com/unhngd-dot/unhngd-dot.github.io.git update-site
gh release download v<version> -p "doraemon-v<version>.apk" -O doraemon-v<version>.apk
node scripts/publish-update.mjs --apk doraemon-v<version>.apk --version <version> --site update-site
cd update-site && git add doraemon && git commit -m "doraemon: publish v<version> update channel" && git push
```

Bootstrap note: app builds that predate the manifest checker still look
at this repo's (private) GitHub releases and report updates as
unavailable. Install the first manifest-aware build once by hand; every
release after that arrives through the channel above.

## Play Store

Play Console configuration is external to this repository. To publish there,
create the Play Console app, complete its listing/privacy requirements, and upload
the signed AAB produced by `npm run build:android:bundle`. Keep the same signing
key for every release.

## Backend and email/password accounts

The repository includes an Express + SQLite backend in `server/`. It provides
email/password registration and login, workspace sync, memory and practice
routes, PDF/text source uploads, encrypted provider keys, and provider proxy
routes used by the app.

```bash
npm ci
cp .env.example .env
# Edit .env and set a strong, stable KEY_ENCRYPTION_KEY.
npm run server
```

In another terminal, run `npm run dev`. In the app open **Account → Advanced
settings → Server connection**, enter
`http://localhost:3001` (without `/api`), and choose **Connect**. Then use **Create
account** to register with your email and password; once created, sign in with
the same email and password. For hosted/Android builds you can also set
`VITE_SERVER_URL` at build time (for example in `.env` or CI variables) so the
app connects to the backend automatically.

For a combined production deployment, run `npm run build` and then `npm start`.
The server serves `dist/` and `/api` from the same origin. Use a persistent disk
for `DATABASE_PATH`; do not put the SQLite file or `.env` in source control.
Set `APP_URL` and `CORS_ORIGIN` to the public frontend origin. If the frontend
and backend are hosted separately, enter the backend's base URL in the app's
Advanced settings.

Credential endpoints are throttled in memory: `AUTH_RATE_LIMIT` attempts per IP
per `AUTH_RATE_WINDOW_MS` (default 12 per 15 minutes) on register, login and
Google token exchange, plus a broad `API_RATE_LIMIT` ceiling for the rest of
`/api`. Behind a reverse proxy set `TRUST_PROXY` (for example `1`) so limits
bucket on the real client address rather than the proxy's. These counters live in
process memory: if you run several instances, put the throttle at the edge too.

Optional Google sign-in uses `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and
`GOOGLE_REDIRECT_URI`. Provider keys can be supplied through the environment
variables in `.env.example` or saved per user in **Pocket → API**; saved keys are
encrypted with AES-256-GCM and only masked values are returned to the browser.

Run the backend integration tests with:

```bash
npm run test:server
```

The backend is not deployed automatically by this repository change. A running
public backend URL is required before email/password login can work on a phone.


### Companion and mobile presentation

- The launcher/favicon and sidebar use the classic **Doraemon** emblem
  (`public/doraemon-icon.svg`, with its 512px PNG for Android). The animated
  character is a faithful 2D sprite with a lightweight motion rig. Embedded
  poses face forward and stay grounded; the separate motion studio retains its
  turntable and expression study.
- Reaction timing is presentation-only: thinking is visible for at least 1800ms,
  writing for 2600ms, and the settling reaction for 5000ms. Answers are never buffered to
  wait for animation. A new request, stop/error, or reduced-motion preference
  cancels stale presentation states. Poses blend over 950ms, waiting gestures
  settle instead of waving indefinitely, and server-assigned message IDs do not
  reset a reaction. Reopening a saved study does not replay a celebration.
- Android uses Capacitor 9 SystemBars CSS inset reporting, not a guessed 24px
  status-bar spacer. Insets include display cutouts. Fixed drawers and dialogs
  are contained inside the safe content rectangle. Verify the packaged APK on
  a physical phone (including keyboard, rotation, and gesture navigation);
  browser inset simulations cannot certify native device behavior.
- Equation blocks scroll locally; tall inline maths participates in line layout.
  Bracket/parenthesis delimiters are normalized without changing code fences,
  inline code, or blockquote context. Deep concepts requests one final checkpoint,
  never a separate practice task plus another check.

Regression gates: `npm run typecheck`, `npm test`, `npm run test:server`, and
`npm run build`. Keep local browser captures and temporary databases out of Git.

### Account-aware warmth and figures

The current account display name is supplied as identity data in each chat's
system prompt, for both browser-provider requests and server-proxied requests.
Email addresses and other account fields are not added. No second profile cache
or name-memory key is created: reloads use the existing account, and sign-out
or changing accounts updates the prompt source. A preferred name explicitly
given in the conversation takes precedence. First replies request a brief warm
acknowledgement **and the answer in the same reply**, not a greeting-only turn.

The main companion is the only animated thinking character. Message avatars
remain static, and Stop stays available in the composer. Eyes and mouth use
refined local geometry; the matching static/fallback portraits are regenerated
from the same rig. Mouth interiors are tessellated before being projected onto
the muzzle, preventing the white face from clipping through the cavity.

Visual fences preserve code on the opening line (including SVG and Mermaid),
support backticks or tildes, and route ambiguous `figure`/`graph` aliases by
content. Streaming placeholders end when the fence or response ends. Mermaid
uses per-render strict instances with size/edge limits and a 15-second timeout;
failed renders expose source and a retry button rather than spinning forever.
