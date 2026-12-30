# Miko

Miko is a React + TypeScript study tutor with an Android Capacitor shell.

## Development

```bash
npm ci
npm run typecheck
npm test          # unit tests for the prompt builder, maths engine, extractors
npm run build
```

### Build paths

`vite.config.ts` reads `VITE_BASE` (default `/`). The default targets the Express
server serving `dist/` from the origin root, and any normal static host.

- **GitHub Pages** serves the repo under `/<repo>/`, so `.github/workflows/deploy.yml`
  builds with `VITE_BASE=/Ai/` (derived from the repository name).
- **Android** builds pass `--base=./` so assets resolve inside the Capacitor shell.

Never hardcode a deploy prefix in `vite.config.ts`; set `VITE_BASE` per target.

### Tests

- `npm test` — Vitest suites in `src/lib/*.test.ts` (pure logic: prompt
  assembly, the expression parser used by figure blocks, checkpoint/problem
  extraction).
- `npm run test:server` — Node's test runner against a temporary SQLite
  database, plus the rate-limiter unit tests.

Both run in CI alongside `typecheck` and `build`.

## Versioning and Android releases

- `package.json.version` is the semantic version: currently `1.0.6`.
- `package.json.android.versionCode` is the Android build number: currently `1798653257`.
- The app displays `miko-v1.0.6` (with the native build number when available).
- Git release tags use the `v<version>` format (for example, `v1.0.4`).

For each release, increment **both** `version` and `android.versionCode`. Never
reuse an Android version code. The Android build number uses a Unix timestamp,
so it remains greater than earlier timestamp-based test builds. If you installed
an older test APK with a lower version code, uninstall it before installing this
release; Android may otherwise report a downgrade.

The Android workflow builds signed APK and AAB artifacts and publishes them as
`miko-v<version>.apk` and `miko-v<version>.aab`.

Release signing uses the `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and
`KEY_PASSWORD` GitHub secrets.

## Updates

On Android, Miko checks GitHub's latest release when it opens and when it returns
to the foreground. **About → Updates → Check for updates** starts the same check
manually. The update dialog shows release notes and opens the downloaded APK for
installation.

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
settings → Server connection** (or the server URL box shown in Account), enter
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
variables in `.env.example` or saved per user in **Margin → API**; saved keys are
encrypted with AES-256-GCM and only masked values are returned to the browser.

Run the backend integration tests with:

```bash
npm run test:server
```

The backend is not deployed automatically by this repository change. A running
public backend URL is required before email/password login can work on a phone.
