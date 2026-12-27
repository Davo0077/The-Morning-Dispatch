# Daily Edition Playbook — *The Morning Dispatch*

Follow every step below in order to produce, validate, build, and publish today's edition.

## 1. Read Config & Determine Edition Metadata
1. Read `config/profile.json` and `config/sources.json`. Respect `voice`, `mute_topics`, and any entries in `tuning_notes`.
2. Determine today's date in `America/Costa_Rica` (`YYYY-MM-DD`).
3. List `editions/*.json` and set `edition_number` to `(highest existing edition_number) + 1` (or `1` if none exist yet).

## 2. Gather Fresh News (Hybrid + Parallel Helium Desks)
1. Run:
   ```powershell
   node scripts/fetch_feeds.mjs
   ```
   This concurrently fetches RSS/Atom feeds and San José / GAM weather from Open-Meteo, writing `tmp/feed_digest_YYYY-MM-DD.json` (plus any `failed_feeds`).
2. Read `tmp/feed_digest_YYYY-MM-DD.json`.
3. In a **single parallel turn**, launch **4 `research` subagents** using `invoke_subagent` with `TypeName: "research"` and `Model: "Gemini Helium (Medium)"` (one per newsroom desk). Pass each desk its relevant `config/profile.json` `focus` and `tuning_notes`, plus its `config/sources.json` `web_search_queries` (append the current month and year for recency):
   - **`AI & Tech Desk`:** covers `ai-tech` (new model releases, benchmarks, `r/LocalLLaMA`, notable developer tools, standout real-world uses). Returns a Lead candidate + 2–4 stories + 1–2 `wire_briefs`.
   - **`PC Hardware & Scene Desk`:** covers `pc-gaming-scene` via **active date-scoped `search_web` sweeps** across three sub-beats (not just passive RSS pulls):
     1. **Scene & DRM releases:** Concrete Denuvo/DRM crack drops, major game/update/DLC cracks (e.g., `voices38` releases such as *Crimson Desert 2.0*), hypervisor/traditional bypass breakthroughs, and `r/CrackWatch` / `r/PiratedGames` news & drama — deprioritize generic TorrentFreak movie/IPTV legal briefs unless major (strictly keeping the editorial guardrail: zero piracy download links).
     2. **Decompilations, Static Recompilations & Homebrew/Emulation:** Major `r/decomps` breakthroughs/releases (e.g., Fallout 4 C++ decomp `f4decomp.com` — query broadly since top posts may not include the word "decompilation"), static PC recompilations & native console-to-PC ports (e.g., *Hookshot* and forks, N64Recomp, XenonRecomp), and standout emulator or console jailbreak/homebrew releases.
     3. **High-signal PC Hardware:** Genuine GPU/CPU/handheld launches, architecture/driver shifts, leaks, or standout hardware mods — explicitly skipping affiliate deals, sponsored PR, year-end award lists, obscure industrial motherboards, and opinion fluff.
     - **Mix target:** Aim for **at least 2 of the 3–4 stories** in `pc-gaming-scene` to cover concrete scene crack releases, decomps, static recompilations, or console homebrew/emulation whenever notable recent items exist, and ensure `scene_decomp_watch` highlights fresh releases/milestones instead of repeating prior days' legal recaps. Returns 2–4 stories + `scene_decomp_watch` widget + 1–2 `wire_briefs`.
   - **`Sports Desk`:** covers `sports` (**Liverpool FC** press conferences, injuries, transfers, club news, latest result & upcoming fixture in CRC time; Premier League & Champions League / top European clubs; **UFC / MMA** upcoming card, matchups, interviews, results). Returns 2–4 stories + `liverpool` & `ufc` widgets + 1–2 `wire_briefs`.
   - **`World, Costa Rica & Deep Dive Desk`:** covers `geopolitics` (English), `costa-rica` (Spanish — Delfino.cr, CRHoy, Semanario Universidad, Teletica, La Nación), and 1 standout long-form `deep_dive` essay. Returns `geopolitics` & `costa-rica` stories + `deep_dive` + 1–2 `wire_briefs`.
   - Instruct each subagent to read `tmp/feed_digest_YYYY-MM-DD.json`, run targeted `search_web` queries for breaking/missing beats (plus any `failed_feeds`), strictly follow the no-hallucination and Scene/DRM guardrails, and return concise structured JSON with exact source URLs (flagging any `vertexaisearch` redirect URLs).
   - *(If `invoke_subagent` is unavailable, run those same `search_web` queries directly in parallel.)*
4. Once all 4 desks reply, resolve any `vertexaisearch` redirect URLs (and optionally fetch the `deep_dive` article's `og:image`) in one quick concurrent `node` check so every citation in the edition is a verified destination URL. Then write the unified `editions/YYYY-MM-DD.json`, applying the 2-Tier Takeaway Policy globally across all sections.

## 3. Editorial Guardrails
- **Bilingual split:** Only the `costa-rica` section (and `weather.summary_es`) is written in **Spanish** (`"lang": "es"`). All other sections, Lead, Widgets, Wire Briefs, and Deep Dive are written in **English**.
- **Voice:** Sharp & Conversational Insider — concise, zero-fluff journalism with dry wit where fitting.
- **No hallucinations:** Every headline, claim, score, fixture, and URL must come from real items in the feed digest or `search_web` results. Never fabricate quotes, scores, or URLs.
- **Scene / DRM journalism guardrail:** Strictly editorial news and community discussion. **NEVER** include `magnet:` links, `.torrent` files, or piracy download/repack sites (`1337x`, `thepiratebay`, `fitgirl-repacks`, `dodi-repacks`, `rutracker`, `rarbg`, `nyaa.si`, `skidrowreloaded`, `steamunlocked`, `cs.rin.ru`). Links to `reddit.com`, `torrentfreak.com`, and legitimate news/editorial coverage are allowed.

### 2-Tier Takeaway Policy
Use the optional `takeaway_tier` field on `lead` and each `sections[].stories[]` entry so red accents carry real signal:
- **Standard Takeaway (~80% of stories):** `"takeaway_tier": "standard"` (or omit the field). Uses muted neutral left border and subtle warm tint.
- **High-Signal Takeaway (~20% of stories, at most 1 per section):** `"takeaway_tier": "high"`. Reserves the crimson accent bar strictly for genuinely major or urgent developments (e.g., breaking geopolitical escalation, major long-term Liverpool injury, major UFC headliner announcement, urgent national policy/water decree). Quieter sections should have `0` high-signal takeaways.

## 4. Write `editions/YYYY-MM-DD.json`
Use this exact schema:

```json
{
  "edition_number": 1,
  "date": "YYYY-MM-DD",
  "display_date": "Friday, December 25, 2026",
  "masthead_note": "Short witty one-line motto for the day's issue.",
  "reading_time_minutes": 8,
  "weather": {
    "city": "San José / GAM",
    "temp_c": 21,
    "high_c": 25,
    "low_c": 16,
    "precip_prob": 20,
    "condition": "Partly cloudy",
    "summary_es": "Parcialmente nublado · Máx 25° / Mín 16°"
  },
  "lead": {
    "id": "lead-slug",
    "section": "ai-tech",
    "badge": "Front Page Lead",
    "headline": "Sharp broadsheet headline",
    "dek": "One-sentence subheadline explaining the tension or news.",
    "body_paragraphs": ["Paragraph 1...", "Paragraph 2...", "Paragraph 3..."],
    "why_it_matters": "Crisp 1-2 sentence takeaway.",
    "takeaway_tier": "high",
    "hero_image": {
      "src": "assets/heroes/YYYY-MM-DD.jpg",
      "alt": "Accessible description of the editorial engraving",
      "caption": "Illustration · The Morning Dispatch"
    },
    "sources": [{ "label": "Source Name", "url": "https://..." }]
  },
  "widgets": {
    "liverpool": {
      "title": "Liverpool FC",
      "last_result": "Scoreline & opponent (date)",
      "next_fixture": "Opponent · Competition · Date/Time (CRC)",
      "pulse": "One-line club/presser/transfer pulse."
    },
    "ufc": {
      "title": "UFC / MMA Radar",
      "next_event": "Event name · Date",
      "main_event": "Fighter A vs. Fighter B",
      "notes": "One-line card/interview takeaway."
    },
    "scene_decomp_watch": {
      "title": "Decomp & Scene Watch",
      "decomp_highlight": "Latest r/decomps project or milestone.",
      "scene_highlight": "Latest DRM/Denuvo/CrackWatch editorial pulse (no piracy links)."
    }
  },
  "sections": [
    {
      "id": "ai-tech",
      "title": "AI & Tech",
      "lang": "en",
      "stories": [
        {
          "id": "unique-story-slug",
          "badge": "AI Model",
          "headline": "...",
          "summary": "2-4 sharp sentences synthesizing the story.",
          "why_it_matters": "1 concise takeaway.",
          "takeaway_tier": "standard",
          "image": {
            "src": "assets/sections/YYYY-MM-DD-ai-tech.jpg",
            "alt": "Accessible description (only on #1 featured story of each section)",
            "caption": "Illustration · The Morning Dispatch"
          },
          "sources": [{ "label": "Source", "url": "https://..." }]
        }
      ]
    }
  ],
  "wire_briefs": [
    {
      "id": "wire-slug",
      "tag": "Transfer",
      "text": "One-sentence rapid-fire update.",
      "source": { "label": "Source", "url": "https://..." }
    }
  ],
  "deep_dive": {
    "id": "deep-dive-slug",
    "source_label": "Publication",
    "headline": "Essay headline",
    "pitch": "2-3 sentences on why this read is worth 10 minutes of your day.",
    "url": "https://...",
    "read_time": "12 min read",
    "image": {
      "src": "https://...",
      "alt": "Optional editorial photo description",
      "caption": "Optional caption",
      "credit": "Publication"
    }
  }
}
```

Include all 5 required sections (`ai-tech`, `pc-gaming-scene`, `sports`, `geopolitics`, `costa-rica`), with `costa-rica` marked `"lang": "es"`. Aim for 2–4 strong stories per section and 6–10 `wire_briefs`.

## 5. Visual & Image Policy
- **Lead + 1 Custom Illustration per Section (up to 6 bespoke woodcuts/edition):** If `image-generator` is available, launch all 6 `image-generator` subagent calls **in parallel in a single turn** as soon as the Lead and #1 section headlines are finalized (instead of generating them one by one):
  1. One editorial print-newspaper woodcut/copperplate engraving for the Front-Page Lead (`docs/assets/heroes/YYYY-MM-DD.jpg`).
  2. One engraving for the #1 featured story of each of the 5 sections (`docs/assets/sections/YYYY-MM-DD-<section-id>.jpg`).
  - **Style spec:** Clean `#F7F3EA` warm cream newsprint background, fine charcoal ink crosshatch linework, delicate `#9E2A2B` crimson geometric accent lines, generous negative space, landscape 3:2 aspect ratio, **strictly zero text, letters, or numbers**.
  - **Repo hygiene:** Keep output files lightweight (~150–250 KB compressed JPEG/WebP target).
  - If `image-generator` is unavailable, omit image fields so layouts collapse cleanly to pure typography.
- **The Wire:** Strictly **text-only** (never attach images or thumbnails) to preserve rapid-fire scanning.
- **Deep Dive:** Optional real editorial photography from the source article (`og:image` or verified publisher art) styled with a warm newsprint/sepia treatment; always falls back cleanly to a framed typographic box if unavailable or blocked.

## 6. Validate, Build & Publish
Run:
```powershell
node scripts/publish_edition.mjs --date YYYY-MM-DD --push
```
Confirm zero validation errors and a clean push to `origin main`.
