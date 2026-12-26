(() => {
  "use strict";

  const STORAGE_KEYS = {
    theme: "morningDispatch.theme",
    font: "morningDispatch.font",
    readIds: "morningDispatch.readIds",
    bookmarks: "morningDispatch.bookmarks",
    tuning: "morningDispatch.tuning",
  };

  const state = {
    manifest: null,
    currentEdition: null,
    searchIndex: null,
    filter: "all",
    readIds: new Set(loadJsonStorage(STORAGE_KEYS.readIds, [])),
    bookmarks: loadJsonStorage(STORAGE_KEYS.bookmarks, []),
    tuning: loadJsonStorage(STORAGE_KEYS.tuning, {}),
  };

  function loadJsonStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJsonStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota/privacy errors
    }
  }

  function escapeHtml(str = "") {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
      document.head.appendChild(script);
    });
  }

  async function loadData(jsonPath, jsPath, globalGetter) {
    const existing = globalGetter();
    if (existing) return existing;

    if (window.location.protocol !== "file:") {
      try {
        const res = await fetch(jsonPath, { cache: "no-store" });
        if (res.ok) return await res.json();
      } catch {
        // Fall through to script loader
      }
    }

    await loadScript(jsPath);
    const loaded = globalGetter();
    if (!loaded) {
      throw new Error(`Data missing after loading ${jsPath}`);
    }
    return loaded;
  }

  function getManifest() {
    return loadData(
      "./data/manifest.json",
      "./data/manifest.js",
      () => window.__DISPATCH_MANIFEST__ || null
    );
  }

  function getEdition(date) {
    return loadData(
      `./data/editions/${date}.json`,
      `./data/editions/${date}.js`,
      () => (window.__DISPATCH_EDITIONS__ && window.__DISPATCH_EDITIONS__[date]) || null
    );
  }

  function getSearchIndex() {
    return loadData(
      "./data/search-index.json",
      "./data/search-index.js",
      () => window.__DISPATCH_SEARCH_INDEX__ || null
    );
  }

  function parseHash() {
    const raw = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(raw);
    return {
      edition: params.get("edition"),
      story: params.get("story"),
    };
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  }

  function applyTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    document.getElementById("theme-icon").textContent = next === "dark" ? "☀" : "☾";
    document.getElementById("theme-label").textContent = next === "dark" ? "Paper" : "Night";
    const metaTheme = document.getElementById("meta-theme-color");
    if (metaTheme) {
      metaTheme.setAttribute("content", next === "dark" ? "#141413" : "#F7F3EA");
    }
    saveJsonStorage(STORAGE_KEYS.theme, next);
  }

  function applyFont(size) {
    const valid = ["sm", "md", "lg"].includes(size) ? size : "md";
    document.documentElement.setAttribute("data-font", valid);
    document.querySelectorAll(".font-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.fontSize === valid);
    });
    saveJsonStorage(STORAGE_KEYS.font, valid);
  }

  function updateCounters() {
    const bmCount = document.getElementById("bookmarks-count");
    bmCount.textContent = String(state.bookmarks.length);
    bmCount.hidden = state.bookmarks.length === 0;

    const tuningTotal = Object.keys(state.tuning).length;
    const tCount = document.getElementById("tuning-count");
    tCount.textContent = String(tuningTotal);
    tCount.hidden = tuningTotal === 0;
  }

  function isBookmarked(storyId, date) {
    return state.bookmarks.some((b) => b.id === storyId && b.date === date);
  }

  function storyKey(date, id) {
    return `${date}:${id}`;
  }

  function renderMasthead(ed) {
    document.title = `The Morning Dispatch — #${ed.edition_number} (${ed.date})`;
    document.getElementById("masthead-edition").textContent = `VOL. I · NO. ${ed.edition_number}`;
    const readtimeEl = document.getElementById("masthead-readtime");
    if (readtimeEl) {
      readtimeEl.textContent = `${ed.reading_time_minutes || 8} MIN READ · BENTO EDITION`;
      if (ed.masthead_note) readtimeEl.title = ed.masthead_note;
    }
    document.getElementById("masthead-date").textContent = ed.display_date || ed.date;

    const w = ed.weather || {};
    const tempText = typeof w.temp_c === "number" ? `${w.temp_c}°C` : "";
    const rangeText = typeof w.high_c === "number" && typeof w.low_c === "number" ? `H ${w.high_c}° / L ${w.low_c}°` : "";
    const precipText = typeof w.precip_prob === "number" ? `· ${w.precip_prob}% rain` : "";
    document.getElementById("masthead-weather").textContent =
      `${w.city || "San José"}: ${tempText} ${w.condition || ""} · ${rangeText} ${precipText}`.replace(/\s+/g, " ").trim();

    const deskMeta = document.getElementById("masthead-desk-meta");
    if (deskMeta) {
      const count = (ed.sections || []).length;
      deskMeta.textContent = `${count} DESKS · PINNED WIRE`;
    }
  }

  function renderActions(item, sectionId, sectionTitle, date) {
    const key = storyKey(date, item.id);
    const read = state.readIds.has(key);
    const bookmarked = isBookmarked(item.id, date);
    const vote = state.tuning[key]?.vote || null;

    return `
      <div class="story-actions">
        <button type="button" class="action-btn ${read ? "active" : ""}" data-action="read" data-story-id="${escapeHtml(item.id)}" data-section="${escapeHtml(sectionId)}" title="Mark as read">
          ${read ? "✓ Read" : "○ Read"}
        </button>
        <button type="button" class="action-btn ${bookmarked ? "active" : ""}" data-action="bookmark" data-story-id="${escapeHtml(item.id)}" data-section="${escapeHtml(sectionId)}" data-section-title="${escapeHtml(sectionTitle)}" title="Save to Reading List">
          ${bookmarked ? "★ Saved" : "☆ Save"}
        </button>
        <span class="action-spacer"></span>
        <button type="button" class="action-btn ${vote === "more" ? "active" : ""}" data-action="vote" data-vote="more" data-story-id="${escapeHtml(item.id)}" data-section="${escapeHtml(sectionId)}" title="More stories like this">
          ▲ More
        </button>
        <button type="button" class="action-btn ${vote === "less" ? "active" : ""}" data-action="vote" data-vote="less" data-story-id="${escapeHtml(item.id)}" data-section="${escapeHtml(sectionId)}" title="Less stories like this">
          ▼ Less
        </button>
      </div>
    `;
  }

  function renderSources(sources = []) {
    if (!sources.length) return "";
    return `
      <div class="sources-row">
        ${sources
          .map(
            (s) =>
              `<a class="source-chip" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label || "Source")} ↗</a>`
          )
          .join("")}
      </div>
    `;
  }

  function renderTakeaway(text, tier = "standard", lang = "en") {
    if (!text) return "";
    const isHigh = tier === "high";
    const label = isHigh
      ? lang === "es"
        ? "Alta Señal"
        : "High Signal"
      : lang === "es"
        ? "Clave"
        : "Takeaway";
    const pip = isHigh ? `<span class="why-pip" aria-hidden="true">●</span>` : "";
    return `
      <div class="why-box ${isHigh ? "why-box--high" : "why-box--standard"}">
        <span class="why-label">${pip}${escapeHtml(label)}</span>${escapeHtml(text)}
      </div>
    `;
  }

  function renderEditorialFigure(image, extraClass = "", loading = "lazy") {
    if (!image || !image.src) return "";
    return `
      <figure class="editorial-art ${escapeHtml(extraClass)}">
        <img
          src="${escapeHtml(image.src)}"
          alt="${escapeHtml(image.alt || "Editorial illustration")}"
          loading="${loading}"
          onerror="this.closest('figure')?.remove()"
        />
        ${image.caption ? `<figcaption class="hero-caption">${escapeHtml(image.caption)}</figcaption>` : ""}
      </figure>
    `;
  }

  function renderWidgets(widgets = {}) {
    const lfc = widgets.liverpool;
    const ufc = widgets.ufc;
    const scene = widgets.scene_decomp_watch;
    const parts = [];

    if (lfc) {
      parts.push(`
        <section class="tile metric-card tile--accent-top" aria-label="Liverpool FC Spotlight">
          <div class="kicker-row" style="justify-content: space-between;">
            <h3 class="metric-title">${escapeHtml(lfc.title || "Liverpool FC")}</h3>
            <span class="badge badge-accent">YNWA</span>
          </div>
          ${lfc.next_fixture ? `<p class="metric-callout">${escapeHtml(lfc.next_fixture)}</p>` : ""}
          ${lfc.last_result ? `<p class="metric-row"><strong>Last:</strong> ${escapeHtml(lfc.last_result)}</p>` : ""}
          ${lfc.pulse ? `<p class="metric-row"><strong>Pulse:</strong> ${escapeHtml(lfc.pulse)}</p>` : ""}
        </section>
      `);
    }

    if (ufc) {
      parts.push(`
        <section class="tile metric-card tile--strong-top" aria-label="UFC / MMA Radar">
          <div class="kicker-row" style="justify-content: space-between;">
            <h3 class="metric-title">${escapeHtml(ufc.title || "UFC / MMA Radar")}</h3>
            <span class="badge">Octagon</span>
          </div>
          ${ufc.main_event ? `<p class="metric-callout">${escapeHtml(ufc.main_event)}</p>` : ""}
          ${ufc.next_event ? `<p class="metric-row"><strong>Card:</strong> ${escapeHtml(ufc.next_event)}</p>` : ""}
          ${ufc.notes ? `<p class="metric-row"><strong>Note:</strong> ${escapeHtml(ufc.notes)}</p>` : ""}
        </section>
      `);
    }

    if (scene) {
      parts.push(`
        <section class="tile metric-card tile--strong-top tile--surface" aria-label="Decomp and Scene Watch">
          <div class="kicker-row" style="justify-content: space-between;">
            <h3 class="metric-title">${escapeHtml(scene.title || "Decomp & Scene Watch")}</h3>
            <span class="badge">Radar</span>
          </div>
          ${scene.decomp_highlight ? `<p class="metric-row"><strong>Decomp:</strong> ${escapeHtml(scene.decomp_highlight)}</p>` : ""}
          ${scene.scene_highlight ? `<p class="metric-row"><strong>Scene:</strong> ${escapeHtml(scene.scene_highlight)}</p>` : ""}
        </section>
      `);
    }

    return parts.join("");
  }

  function renderStoryTile(story, section, ed, opts = {}) {
    const { col = "col-3", showImage = false, horiz = false, headlineLg = false } = opts;
    const isEs = section.lang === "es";
    const read = state.readIds.has(storyKey(ed.date, story.id));
    const isHigh = story.takeaway_tier === "high";
    const imgHtml = showImage && story.image ? renderEditorialFigure(story.image) : "";
    const bodyHtml = `
      <div class="tile-body-wrap">
        <div class="kicker-row">
          <span class="badge">${escapeHtml(story.badge || section.title)}</span>
          ${isEs ? `<span class="badge badge-lang">ES</span>` : ""}
        </div>
        <h3 class="tile-headline ${headlineLg ? "tile-headline--lg" : ""}">${escapeHtml(story.headline)}</h3>
        <p class="tile-summary">${escapeHtml(story.summary)}</p>
        ${renderTakeaway(story.why_it_matters, story.takeaway_tier || "standard", section.lang || "en")}
        ${renderSources(story.sources)}
        ${renderActions(story, section.id, section.title, ed.date)}
      </div>
    `;

    const cls = `tile ${col} ${isHigh ? "tile--accent-top" : ""} ${read ? "is-read" : ""}`;
    if (horiz && imgHtml) {
      return `
        <article class="${cls}" id="story-${escapeHtml(story.id)}" lang="${isEs ? "es" : "en"}">
          <div class="tile-horiz">
            ${imgHtml}
            ${bodyHtml}
          </div>
        </article>
      `;
    }
    return `
      <article class="${cls}" id="story-${escapeHtml(story.id)}" lang="${isEs ? "es" : "en"}">
        ${imgHtml}
        ${bodyHtml}
      </article>
    `;
  }

  function renderSectionBento(section, ed) {
    const isEs = section.lang === "es";
    const stories = section.stories || [];
    const divider = `
      <div class="section-divider" id="section-${escapeHtml(section.id)}" lang="${isEs ? "es" : "en"}">
        <h2 class="section-divider-title">${escapeHtml(section.title)}</h2>
        ${isEs ? `<span class="badge badge-lang">Español</span>` : ""}
        <span class="section-count">${stories.length} ${isEs ? "notas" : "stories"}</span>
      </div>
    `;

    if (stories.length === 0) return divider;

    if (stories.length === 1) {
      return divider + renderStoryTile(stories[0], section, ed, { col: "col-12", showImage: true, horiz: true, headlineLg: true });
    }

    if (stories.length === 2) {
      return (
        divider +
        renderStoryTile(stories[0], section, ed, { col: "col-7", showImage: true, headlineLg: true }) +
        renderStoryTile(stories[1], section, ed, { col: "col-5" })
      );
    }

    const [s1, s2, s3, ...extra] = stories;
    let body = "";
    if (section.id === "pc-gaming-scene") {
      body =
        renderStoryTile(s1, section, ed, { col: "col-7", showImage: true, horiz: true, headlineLg: true }) +
        `<div class="col-5 tile-pair">
          ${renderStoryTile(s2, section, ed, { col: "col-12" })}
          ${renderStoryTile(s3, section, ed, { col: "col-12" })}
        </div>`;
    } else if (section.id === "geopolitics") {
      body =
        `<div class="col-5 tile-pair">
          ${renderStoryTile(s2, section, ed, { col: "col-12" })}
          ${renderStoryTile(s3, section, ed, { col: "col-12" })}
        </div>` +
        renderStoryTile(s1, section, ed, { col: "col-7", showImage: true, headlineLg: true });
    } else {
      body =
        renderStoryTile(s1, section, ed, { col: "col-6", showImage: true, headlineLg: true }) +
        renderStoryTile(s2, section, ed, { col: "col-3" }) +
        renderStoryTile(s3, section, ed, { col: "col-3" });
    }

    if (extra.length > 0) {
      const extraCol = extra.length === 1 ? "col-12" : extra.length === 2 ? "col-6" : "col-4";
      body += extra.map((s) => renderStoryTile(s, section, ed, { col: extraCol })).join("");
    }

    return divider + body;
  }

  function renderWireRail(briefs = []) {
    if (!briefs.length) return "";
    return `
      <aside class="wire-rail" id="section-wire" aria-label="The Wire live stream">
        <div class="wire-rail-head">
          <h2 class="wire-rail-title">The Wire</h2>
          <span class="mono-meta">${briefs.length} Updates</span>
        </div>
        <div class="wire-rail-list">
          ${briefs
            .map(
              (brief) => `
              <article class="wire-rail-item" id="story-${escapeHtml(brief.id)}">
                <span class="badge">${escapeHtml(brief.tag || "Wire")}</span>
                <div>
                  ${escapeHtml(brief.text)}
                  ${
                    brief.source?.url
                      ? `<a class="wire-source" href="${escapeHtml(brief.source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(brief.source.label || "Source")} ↗</a>`
                      : ""
                  }
                </div>
              </article>
            `
            )
            .join("")}
        </div>
      </aside>
    `;
  }

  function renderDeepDiveTile(dd) {
    if (!dd) return "";
    const photoHtml = dd.image?.src
      ? `
        <figure class="deep-dive-photo">
          <img
            src="${escapeHtml(dd.image.src)}"
            alt="${escapeHtml(dd.image.alt || dd.headline)}"
            loading="lazy"
            onerror="this.closest('figure')?.remove()"
          />
          ${dd.image.caption || dd.image.credit ? `<figcaption class="hero-caption">${escapeHtml(dd.image.caption || dd.image.credit)}</figcaption>` : ""}
        </figure>
      `
      : "";
    return `
      <section class="tile col-12 tile--surface dd-tile" id="story-${escapeHtml(dd.id)}" aria-label="Deep Dive feature">
        <div class="dd-tile-copy">
          <div class="kicker-row">
            <span class="badge badge-accent">Deep Dive · Serendipity</span>
            <span class="mono-meta">${escapeHtml(dd.source_label || "Essay")} ${dd.read_time ? `· ${escapeHtml(dd.read_time)}` : ""}</span>
          </div>
          <h2 class="deep-dive-headline">${escapeHtml(dd.headline)}</h2>
          <p class="deep-dive-pitch">${escapeHtml(dd.pitch)}</p>
        </div>
        ${photoHtml}
        <a class="deep-dive-cta" href="${escapeHtml(dd.url)}" target="_blank" rel="noopener noreferrer">
          Read Full Essay ↗
        </a>
      </section>
    `;
  }

  function renderEdition(ed) {
    renderMasthead(ed);
    const main = document.getElementById("main-content");
    const isLatest = state.manifest && ed.date === state.manifest.latest_date;
    const filter = state.filter;

    const bannerHtml = !isLatest && state.manifest
      ? `
        <div class="edition-banner">
          <span>Viewing archived issue: <strong>Edition #${ed.edition_number} (${escapeHtml(ed.display_date)})</strong></span>
          <a href="#edition=${escapeHtml(state.manifest.latest_date)}" class="source-chip">Return to Latest →</a>
        </div>
      `
      : "";

    const tiles = [];

    if (filter === "all") {
      const lead = ed.lead;
      const leadRead = state.readIds.has(storyKey(ed.date, lead.id));
      const heroHtml = renderEditorialFigure(lead.hero_image, "", "eager");

      tiles.push(`
        <article class="tile col-8 tile--accent-top ${leadRead ? "is-read" : ""}" id="story-${escapeHtml(lead.id)}">
          <div class="kicker-row">
            <span class="badge badge-accent">${escapeHtml(lead.badge || "Front Page Lead")}</span>
            <span class="mono-meta">${escapeHtml(lead.section.replace(/-/g, " "))} · Edition #${ed.edition_number}</span>
          </div>
          <h2 class="lead-headline">${escapeHtml(lead.headline)}</h2>
          <p class="lead-dek">${escapeHtml(lead.dek)}</p>
          ${heroHtml}
          <div class="lead-body">
            ${(lead.body_paragraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
          </div>
          ${renderTakeaway(lead.why_it_matters, lead.takeaway_tier || "high", "en")}
          ${renderSources(lead.sources)}
          ${renderActions(lead, lead.section, "Front Page Lead", ed.date)}
        </article>
        <div class="col-4 metric-stack">
          ${renderWidgets(ed.widgets)}
        </div>
      `);
    }

    for (const section of ed.sections || []) {
      if (filter !== "all" && filter !== section.id) continue;
      tiles.push(renderSectionBento(section, ed));
    }

    if (filter === "wire" && (ed.wire_briefs || []).length > 0) {
      tiles.push(`
        <div class="section-divider" id="section-wire">
          <h2 class="section-divider-title">The Wire</h2>
          <span class="section-count">${ed.wire_briefs.length} quick hits</span>
        </div>
        <div class="col-12 wire-grid">
          ${ed.wire_briefs
            .map(
              (brief) => `
              <div class="wire-item" id="story-${escapeHtml(brief.id)}">
                <span class="badge">${escapeHtml(brief.tag || "Wire")}</span>
                <span>${escapeHtml(brief.text)}</span>
                ${
                  brief.source?.url
                    ? `<a class="wire-source" href="${escapeHtml(brief.source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(brief.source.label || "Source")} ↗</a>`
                    : ""
                }
              </div>
            `
            )
            .join("")}
        </div>
      `);
    }

    if ((filter === "all" || filter === "deep-dive") && ed.deep_dive) {
      tiles.push(renderDeepDiveTile(ed.deep_dive));
    }

    const showRail = filter === "all" && (ed.wire_briefs || []).length > 0;
    main.innerHTML = `
      ${bannerHtml}
      <div class="bento-workspace ${showRail ? "" : "bento-workspace--single"}">
        <div class="bento-grid">${tiles.join("")}</div>
        ${showRail ? renderWireRail(ed.wire_briefs) : ""}
      </div>
    `;

    // Sync active filter pill
    document.querySelectorAll(".nav-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.filter === filter);
    });
  }

  function findStoryRecord(storyId, ed) {
    if (!ed) return null;
    if (ed.lead && ed.lead.id === storyId) {
      return {
        id: ed.lead.id,
        headline: ed.lead.headline,
        badge: ed.lead.badge || "Lead",
        summary: ed.lead.dek,
        section: ed.lead.section,
      };
    }
    for (const sec of ed.sections || []) {
      for (const s of sec.stories || []) {
        if (s.id === storyId) {
          return {
            id: s.id,
            headline: s.headline,
            badge: s.badge || sec.title,
            summary: s.summary,
            section: sec.id,
          };
        }
      }
    }
    return null;
  }

  function handleStoryAction(btn) {
    const ed = state.currentEdition;
    if (!ed) return;
    const action = btn.dataset.action;
    const storyId = btn.dataset.storyId;
    const key = storyKey(ed.date, storyId);
    const record = findStoryRecord(storyId, ed);
    if (!record) return;

    if (action === "read") {
      if (state.readIds.has(key)) {
        state.readIds.delete(key);
        showToast("Marked as unread");
      } else {
        state.readIds.add(key);
        showToast("Marked as read");
      }
      saveJsonStorage(STORAGE_KEYS.readIds, [...state.readIds]);
      renderEdition(ed);
      return;
    }

    if (action === "bookmark") {
      const idx = state.bookmarks.findIndex((b) => b.id === storyId && b.date === ed.date);
      if (idx >= 0) {
        state.bookmarks.splice(idx, 1);
        showToast("Removed from Reading List");
      } else {
        state.bookmarks.unshift({
          id: record.id,
          date: ed.date,
          edition_number: ed.edition_number,
          section: record.section,
          section_title: btn.dataset.sectionTitle || record.section,
          badge: record.badge,
          headline: record.headline,
          summary: record.summary,
        });
        showToast("Saved to Reading List");
      }
      saveJsonStorage(STORAGE_KEYS.bookmarks, state.bookmarks);
      updateCounters();
      renderEdition(ed);
      return;
    }

    if (action === "vote") {
      const vote = btn.dataset.vote;
      if (state.tuning[key]?.vote === vote) {
        delete state.tuning[key];
        showToast("Feedback cleared");
      } else {
        state.tuning[key] = {
          id: record.id,
          date: ed.date,
          section: record.section,
          badge: record.badge,
          headline: record.headline,
          vote,
        };
        showToast(vote === "more" ? "Noted: more like this" : "Noted: less like this");
      }
      saveJsonStorage(STORAGE_KEYS.tuning, state.tuning);
      updateCounters();
      renderEdition(ed);
    }
  }

  function closeAllOverlays() {
    document.getElementById("overlay-backdrop").hidden = true;
    ["drawer-archive", "drawer-bookmarks", "drawer-tuning", "modal-search"].forEach((id) => {
      document.getElementById(id).hidden = true;
    });
  }

  function openOverlay(id) {
    closeAllOverlays();
    document.getElementById("overlay-backdrop").hidden = false;
    document.getElementById(id).hidden = false;
  }

  function renderArchiveDrawer() {
    const container = document.getElementById("archive-list");
    const editions = state.manifest?.editions || [];
    if (editions.length === 0) {
      container.innerHTML = `<p class="empty-hint">No past editions yet.</p>`;
      return;
    }
    container.innerHTML = editions
      .map(
        (ed) => `
        <button type="button" class="drawer-item" data-open-edition="${escapeHtml(ed.date)}">
          <div class="drawer-item-meta">
            <span>#${ed.edition_number}</span>
            <span>·</span>
            <span>${escapeHtml(ed.display_date)}</span>
            ${ed.date === state.currentEdition?.date ? `<span class="badge badge-accent">Open</span>` : ""}
          </div>
          <p class="drawer-item-title">${escapeHtml(ed.lead_headline)}</p>
          <p class="drawer-item-snippet">${escapeHtml(ed.weather_summary || "")}</p>
        </button>
      `
      )
      .join("");
  }

  function renderBookmarksDrawer() {
    const container = document.getElementById("bookmarks-list");
    if (state.bookmarks.length === 0) {
      container.innerHTML = `<p class="empty-hint">No saved stories yet. Click <strong>☆ Save</strong> on any story to build your reading list.</p>`;
      return;
    }
    container.innerHTML = state.bookmarks
      .map(
        (b) => `
        <div class="drawer-item">
          <div class="drawer-item-meta">
            <span class="badge">${escapeHtml(b.badge || b.section_title)}</span>
            <span>#${b.edition_number} · ${escapeHtml(b.date)}</span>
          </div>
          <p class="drawer-item-title">${escapeHtml(b.headline)}</p>
          <p class="drawer-item-snippet">${escapeHtml(b.summary || "")}</p>
          <div class="drawer-item-actions">
            <button type="button" class="action-btn active" data-jump-edition="${escapeHtml(b.date)}" data-jump-story="${escapeHtml(b.id)}">Open Story →</button>
            <button type="button" class="action-btn" data-remove-bookmark="${escapeHtml(b.date)}:${escapeHtml(b.id)}">Remove</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  function buildTuningSnippet() {
    const entries = Object.values(state.tuning);
    if (entries.length === 0) return "";
    const more = entries.filter((e) => e.vote === "more");
    const less = entries.filter((e) => e.vote === "less");
    const lines = ["### The Morning Dispatch — Topic Tuning Feedback", ""];
    if (more.length > 0) {
      lines.push("**More like this:**");
      for (const e of more) {
        lines.push(`- [${e.section} · ${e.badge}] ${e.headline} (${e.date})`);
      }
      lines.push("");
    }
    if (less.length > 0) {
      lines.push("**Less like this:**");
      for (const e of less) {
        lines.push(`- [${e.section} · ${e.badge}] ${e.headline} (${e.date})`);
      }
      lines.push("");
    }
    lines.push("Please update `config/profile.json` and/or `config/sources.json` accordingly.");
    return lines.join("\n");
  }

  function renderTuningDrawer() {
    const container = document.getElementById("tuning-body");
    const entries = Object.values(state.tuning);
    if (entries.length === 0) {
      container.innerHTML = `
        <p class="empty-hint">
          Click <strong>▲ More</strong> or <strong>▼ Less</strong> on any story to record what you want to see more or less of.
          Your feedback builds a ready-to-copy note you can paste to Antigravity to evolve your newspaper over time.
        </p>
      `;
      return;
    }

    const snippet = buildTuningSnippet();
    container.innerHTML = `
      <p class="empty-hint">${entries.length} preference note(s) collected locally. Copy and paste this to Antigravity to update your config:</p>
      <textarea class="tuning-textarea" id="tuning-snippet" readonly>${escapeHtml(snippet)}</textarea>
      <div class="drawer-item-actions">
        <button type="button" class="primary-btn" id="btn-copy-tuning">Copy for Antigravity</button>
        <button type="button" class="secondary-btn" id="btn-clear-tuning">Clear Votes</button>
      </div>
    `;
  }

  function highlightMatch(text, query) {
    const safeText = escapeHtml(text);
    if (!query) return safeText;
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return safeText.replace(new RegExp(`(${escapedQuery})`, "gi"), "<mark>$1</mark>");
  }

  async function runSearch(query) {
    const container = document.getElementById("search-results");
    const trimmed = query.trim();
    if (!trimmed) {
      container.innerHTML = `<p class="empty-hint">Type a keyword to search across every published edition.</p>`;
      return;
    }

    if (!state.searchIndex) {
      container.innerHTML = `<p class="empty-hint">Loading search index…</p>`;
      try {
        state.searchIndex = await getSearchIndex();
      } catch (err) {
        container.innerHTML = `<p class="empty-hint">Could not load search index: ${escapeHtml(err.message)}</p>`;
        return;
      }
    }

    const q = trimmed.toLowerCase();
    const matches = state.searchIndex.filter((item) => {
      const hay = `${item.headline} ${item.summary} ${item.badge} ${item.section_title}`.toLowerCase();
      return hay.includes(q);
    });

    if (matches.length === 0) {
      container.innerHTML = `<p class="empty-hint">No matches found for “${escapeHtml(trimmed)}”.</p>`;
      return;
    }

    container.innerHTML = matches
      .slice(0, 40)
      .map(
        (m) => `
        <button type="button" class="drawer-item" data-jump-edition="${escapeHtml(m.date)}" data-jump-story="${escapeHtml(m.id)}">
          <div class="drawer-item-meta">
            <span class="badge">${escapeHtml(m.badge)}</span>
            <span>${escapeHtml(m.section_title)}</span>
            <span>· #${m.edition_number} (${escapeHtml(m.date)})</span>
          </div>
          <p class="drawer-item-title">${highlightMatch(m.headline, trimmed)}</p>
          <p class="drawer-item-snippet">${highlightMatch(m.summary, trimmed)}</p>
        </button>
      `
      )
      .join("");
  }

  function jumpToStoryElement(storyId) {
    if (!storyId) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(`story-${storyId}`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("story-flash");
      setTimeout(() => el.classList.remove("story-flash"), 2000);
    });
  }

  async function openEdition(date, storyId = null) {
    if (!state.manifest) return;
    const targetDate = date && state.manifest.editions.some((e) => e.date === date)
      ? date
      : state.manifest.latest_date;

    try {
      const ed = await getEdition(targetDate);
      state.currentEdition = ed;
      if (storyId) {
        state.filter = "all";
      }
      renderEdition(ed);
      if (storyId) {
        jumpToStoryElement(storyId);
      }
    } catch (err) {
      document.getElementById("main-content").innerHTML = `
        <div class="loading-state">
          <p class="loading-title">Could not load edition (${escapeHtml(targetDate)})</p>
          <p class="empty-hint">${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  function bindEvents() {
    document.getElementById("btn-theme").addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });

    document.querySelectorAll(".font-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyFont(btn.dataset.fontSize));
    });

    document.getElementById("section-nav-items").addEventListener("click", (ev) => {
      const pill = ev.target.closest(".nav-pill");
      if (!pill || !state.currentEdition) return;
      state.filter = pill.dataset.filter;
      renderEdition(state.currentEdition);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("main-content").addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-action]");
      if (btn) handleStoryAction(btn);
    });

    const openArchive = () => {
      renderArchiveDrawer();
      openOverlay("drawer-archive");
    };
    document.getElementById("btn-archive").addEventListener("click", openArchive);
    document.getElementById("footer-archive").addEventListener("click", openArchive);

    document.getElementById("footer-top").addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("btn-bookmarks").addEventListener("click", () => {
      renderBookmarksDrawer();
      openOverlay("drawer-bookmarks");
    });

    document.getElementById("btn-tuning").addEventListener("click", () => {
      renderTuningDrawer();
      openOverlay("drawer-tuning");
    });

    document.getElementById("btn-search").addEventListener("click", () => {
      openOverlay("modal-search");
      const input = document.getElementById("search-input");
      setTimeout(() => input.focus(), 40);
    });

    document.getElementById("search-input").addEventListener("input", (ev) => {
      runSearch(ev.target.value);
    });

    document.getElementById("overlay-backdrop").addEventListener("click", closeAllOverlays);
    document.querySelectorAll("[data-close-overlay]").forEach((btn) => {
      btn.addEventListener("click", closeAllOverlays);
    });

    document.addEventListener("click", (ev) => {
      const openEdBtn = ev.target.closest("[data-open-edition]");
      if (openEdBtn) {
        const d = openEdBtn.dataset.openEdition;
        closeAllOverlays();
        window.location.hash = `edition=${d}`;
        return;
      }

      const jumpBtn = ev.target.closest("[data-jump-edition]");
      if (jumpBtn) {
        const d = jumpBtn.dataset.jumpEdition;
        const s = jumpBtn.dataset.jumpStory;
        closeAllOverlays();
        const hash = `edition=${d}&story=${s}`;
        if (window.location.hash === `#${hash}`) {
          openEdition(d, s);
        } else {
          window.location.hash = hash;
        }
        return;
      }

      const rmBm = ev.target.closest("[data-remove-bookmark]");
      if (rmBm) {
        const [d, id] = rmBm.dataset.removeBookmark.split(":");
        state.bookmarks = state.bookmarks.filter((b) => !(b.date === d && b.id === id));
        saveJsonStorage(STORAGE_KEYS.bookmarks, state.bookmarks);
        updateCounters();
        renderBookmarksDrawer();
        if (state.currentEdition) renderEdition(state.currentEdition);
        return;
      }

      if (ev.target.id === "btn-copy-tuning") {
        const snippet = buildTuningSnippet();
        navigator.clipboard
          ?.writeText(snippet)
          .then(() => showToast("Tuning note copied to clipboard"))
          .catch(() => {
            const area = document.getElementById("tuning-snippet");
            area?.select();
            showToast("Selected — press Ctrl+C to copy");
          });
      }

      if (ev.target.id === "btn-clear-tuning") {
        state.tuning = {};
        saveJsonStorage(STORAGE_KEYS.tuning, state.tuning);
        updateCounters();
        renderTuningDrawer();
        if (state.currentEdition) renderEdition(state.currentEdition);
        showToast("All tuning votes cleared");
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeAllOverlays();
      } else if (ev.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) {
        ev.preventDefault();
        openOverlay("modal-search");
        setTimeout(() => document.getElementById("search-input").focus(), 40);
      }
    });

    window.addEventListener("hashchange", () => {
      const { edition, story } = parseHash();
      openEdition(edition, story);
    });
  }

  async function init() {
    applyTheme(loadJsonStorage(STORAGE_KEYS.theme, "light"));
    applyFont(loadJsonStorage(STORAGE_KEYS.font, "md"));
    updateCounters();
    bindEvents();

    if (window.location.protocol !== "file:" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    try {
      state.manifest = await getManifest();
      const { edition, story } = parseHash();
      await openEdition(edition, story);
    } catch (err) {
      document.getElementById("main-content").innerHTML = `
        <div class="loading-state">
          <p class="loading-title">Unable to load The Morning Dispatch</p>
          <p class="empty-hint">${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  init();
})();
