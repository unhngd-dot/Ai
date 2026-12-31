# Doraemon

A native-feeling **Vite + React + TypeScript** AI study companion with an **Android Capacitor** shell, first-principles Socratic teaching, interactive math plots & SVG figures, and `localStorage` persistence.

## Highlights

- **100% Static Vite + React + TypeScript App:** Zero database or backend server required for normal web, GitHub Pages, or Android APK builds. Conversations, course notes, 4D Pocket Memory Bread cards, settings, and live-fetched model lists persist directly in `localStorage` (with one-click JSON backup Export/Import and automatic legacy `first-principles-v1` migration).
- **Direct Browser & Android WebView AI Streaming:** Supports **Google Gemini**, **OpenAI**, **Anthropic Claude**, **Groq**, **OpenRouter**, **DeepSeek**, **Mistral**, **xAI Grok**, and **Custom / Ollama** endpoints directly via SSE, including live `/models` discovery (`Fetch Models`).
- **Authentic Doraemon Companion & Full-Screen Safe-Area Shell:** Edge-to-edge `100dvh` full-screen app layout honoring Android Capacitor 9 `SystemBars` and `env(safe-area-inset-*)` system bar insets so interactive controls never collide with status or navigation bars.
- **Android OTA Update Channel:** Checks `https://unhngd-dot.github.io/doraemon/latest.json`, verifies APK SHA-256 digests, and opens the Android installer via `@capacitor/filesystem` and `@capacitor-community/file-opener`.

## Development

```bash
npm ci
npm run dev -- --host 0.0.0.0
npm run typecheck
npm test
npm run test:server
npm run build
```

## Android APK & App Bundle Builds

- `package.json.version`: `1.2.0`
- `package.json.android.versionCode`: `1798667899`

```bash
# Debug APK
npm run build:android

# Signed Release APK / AAB (used by .github/workflows/android-build.yml)
npm run build:android:release
npm run build:android:bundle
```

> Unofficial fan project — see `NOTICE`.
