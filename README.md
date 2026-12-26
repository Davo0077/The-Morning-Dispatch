# *The Morning Dispatch*

A personalized, bilingual, classic-broadsheet daily newspaper built with **zero-dependency Node.js 24** and published to **GitHub Pages**.

- **Live site (once GitHub Pages is enabled):** `https://davo0077.github.io/The-Morning-Dispatch/`
- **Local preview:** Open `docs/index.html` directly in your browser (works both over HTTPS and via `file://` thanks to dual `.json` + `.js` data bundles).
- **Language split:** `Costa Rica` section and weather summary in **Spanish**; all other sections in **English**.
- **Schedule:** Designed to run daily at **8:00 AM (`America/Costa_Rica`)** via an Antigravity scheduled automation.

## One-Time GitHub Pages Setup

1. Open **Settings → Pages** in `Davo0077/The-Morning-Dispatch`.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Select branch **`main`** and folder **`/docs`**, then click **Save**.
4. Within ~60 seconds, your newspaper will be live on PC and mobile.

## Customizing Your Paper

- **`config/profile.json`** — Edit masthead, timezone, San José weather coordinates, voice, section descriptions, mute topics, and `tuning_notes`.
- **`config/sources.json`** — Add, remove, or reorder RSS/Atom/Reddit feeds and fallback web search queries.
- Use the **▲ More / ▼ Less** buttons while reading to build a copyable **Topic Tuning Note** inside the web app, then paste it to Antigravity to update your config.

## Manual Commands

```powershell
# Fetch latest RSS/Reddit feeds + San José weather
node scripts/fetch_feeds.mjs

# Validate a specific edition JSON
node scripts/validate_edition.mjs editions/2026-12-25.json

# Validate, build docs/, and (with --push) commit & push to origin main
node scripts/publish_edition.mjs --date 2026-12-25
node scripts/publish_edition.mjs --date 2026-12-25 --push

# Run automated unit & integration tests
node --test tests/pipeline.test.mjs
```
