import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseFeedXml } from "../scripts/fetch_feeds.mjs";
import { validateEdition } from "../scripts/validate_edition.mjs";
import { buildSite } from "../scripts/build_site.mjs";
import {
  shouldTriggerEdition,
  parseAgentApiBat,
  resolveAgentApiCommand,
} from "../scripts/check_edition_needed.mjs";

function makeValidEdition(overrides = {}) {
  return {
    edition_number: 1,
    date: "2026-12-25",
    display_date: "Friday, December 25, 2026",
    masthead_note: "All the signal, none of the filler.",
    reading_time_minutes: 8,
    weather: {
      city: "San José / GAM",
      temp_c: 21,
      high_c: 25,
      low_c: 16,
      precip_prob: 20,
      condition: "Partly cloudy",
      summary_es: "Parcialmente nublado · Máx 25° / Mín 16°",
    },
    lead: {
      id: "lead-story",
      section: "ai-tech",
      badge: "Front Page Lead",
      headline: "New open-weight model shakes up local benchmarks",
      dek: "Smaller footprint, stronger coding scores, and instant community quantization.",
      body_paragraphs: [
        "Open-weight labs closed out the year with a punchy release that runs on consumer hardware.",
        "Early benchmarks point to sharper reasoning per watt than anything shipped six months ago.",
      ],
      why_it_matters: "Local inference just got genuinely competitive for everyday dev tasks.",
      sources: [{ label: "r/LocalLLaMA", url: "https://www.reddit.com/r/LocalLLaMA/" }],
    },
    widgets: {
      liverpool: {
        title: "Liverpool FC",
        last_result: "Liverpool 3-1 Opponent",
        next_fixture: "Boxing Day Clash · Dec 26",
        pulse: "Squad rotates cleanly ahead of festive run.",
      },
      ufc: {
        title: "UFC / MMA Radar",
        next_event: "UFC 324 · Jan 2027",
        main_event: "Fighter A vs. Fighter B",
        notes: "Title picture heats up.",
      },
      scene_decomp_watch: {
        title: "Decomp & Scene Watch",
        decomp_highlight: "Classic N64/PS2 matching milestone crosses 90%.",
        scene_highlight: "Community discusses latest Denuvo status shifts on r/CrackWatch.",
      },
    },
    sections: [
      {
        id: "ai-tech",
        title: "AI & Tech",
        lang: "en",
        stories: [
          {
            id: "ai-1",
            badge: "Benchmark",
            headline: "Tool-use benchmarks evolve beyond static evals",
            summary: "New suites test multi-step reliability over realistic repositories.",
            why_it_matters: "Fewer fragile demos, better real-world signal.",
            sources: [{ label: "Ars Technica", url: "https://arstechnica.com/" }],
          },
        ],
      },
      {
        id: "pc-gaming-scene",
        title: "PC Hardware, Gaming & Scene",
        lang: "en",
        stories: [
          {
            id: "scene-1",
            badge: "Scene",
            headline: "DRM debate flares up across r/CrackWatch and TorrentFreak",
            summary: "Journalistic coverage of Denuvo adoption and community reaction.",
            why_it_matters: "Preservation and performance remain flashpoints for PC players.",
            sources: [
              { label: "r/CrackWatch", url: "https://www.reddit.com/r/CrackWatch/" },
              { label: "TorrentFreak", url: "https://torrentfreak.com/" },
            ],
          },
        ],
      },
      {
        id: "sports",
        title: "Sports: Football & MMA",
        lang: "en",
        stories: [
          {
            id: "lfc-1",
            badge: "Liverpool FC",
            headline: "Liverpool preps for festive Premier League fixture list",
            summary: "Manager addresses fitness updates ahead of Boxing Day.",
            why_it_matters: "Rotation will shape the January title race.",
            sources: [{ label: "This Is Anfield", url: "https://www.thisisanfield.com/" }],
          },
        ],
      },
      {
        id: "geopolitics",
        title: "World & Geopolitics",
        lang: "en",
        stories: [
          {
            id: "geo-1",
            badge: "World",
            headline: "Diplomatic talks resume over regional trade corridors",
            summary: "Ministers outline phased framework heading into Q1.",
            why_it_matters: "Supply chains remain sensitive to energy and shipping lanes.",
            sources: [{ label: "BBC World", url: "https://www.bbc.com/news/world" }],
          },
        ],
      },
      {
        id: "costa-rica",
        title: "Costa Rica",
        lang: "es",
        stories: [
          {
            id: "cr-1",
            badge: "Nacional",
            headline: "Operativos de fin de año refuerzan vigilancia en carreteras del GAM",
            summary: "Autoridades coordinan presencia especial durante los días festivos en San José y rutas principales.",
            why_it_matters: "Se esperan presas y cambios viales durante la última semana del año.",
            sources: [{ label: "Delfino.cr", url: "https://delfino.cr/" }],
          },
        ],
      },
    ],
    wire_briefs: [
      {
        id: "wire-1",
        tag: "GPU",
        text: "Board partners tease tighter cooling shrouds for upcoming mid-range cards.",
        source: { label: "VideoCardz", url: "https://videocardz.com/" },
      },
    ],
    deep_dive: {
      id: "dd-1",
      source_label: "Quanta Magazine",
      headline: "How compilers turn messy human ideas into tight machine code",
      pitch: "A crisp tour through optimization passes and why decomps are so fascinating.",
      url: "https://www.quantamagazine.org/",
      read_time: "10 min read",
    },
    ...overrides,
  };
}

test("parseFeedXml parses RSS 2.0 items with CDATA and HTML entities", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel><title>Test</title>
    <item>
      <title><![CDATA[RTX 5090 &amp; Friends &mdash; Leak]]></title>
      <link>https://videocardz.com/example</link>
      <pubDate>Fri, 25 Dec 2026 08:00:00 GMT</pubDate>
      <description><![CDATA[<p>Fresh <b>benchmark</b> notes.</p>]]></description>
    </item>
  </channel></rss>`;

  const items = parseFeedXml(xml, { name: "VideoCardz" });
  assert.equal(items.length, 1);
  assert.equal(items[0].source, "VideoCardz");
  assert.equal(items[0].title, "RTX 5090 & Friends — Leak");
  assert.equal(items[0].url, "https://videocardz.com/example");
  assert.equal(items[0].snippet, "Fresh benchmark notes.");
  assert.ok(items[0].published_at.startsWith("2026-12-25"));
});

test("parseFeedXml parses Atom / Reddit entries with href links", () => {
  const atom = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns="http://www.w3.org/2005/Atom">
    <entry>
      <title>Major PS2 decomp hits 92% matching</title>
      <link rel="alternate" href="https://www.reddit.com/r/decomps/comments/abc123/test/" />
      <updated>2026-12-25T10:30:00Z</updated>
      <content type="html">&lt;div&gt;Great &amp; steady progress.&lt;/div&gt;</content>
    </entry>
  </feed>`;

  const items = parseFeedXml(atom, { name: "r/decomps" });
  assert.equal(items.length, 1);
  assert.equal(items[0].source, "r/decomps");
  assert.equal(items[0].url, "https://www.reddit.com/r/decomps/comments/abc123/test/");
  assert.equal(items[0].snippet, "Great & steady progress.");
});

test("validateEdition accepts a valid bilingual edition", () => {
  const result = validateEdition(makeValidEdition());
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("validateEdition rejects missing required sections and wrong costa-rica language", () => {
  const ed = makeValidEdition();
  ed.sections = ed.sections.filter((s) => s.id !== "geopolitics");
  ed.sections.find((s) => s.id === "costa-rica").lang = "en";

  const result = validateEdition(ed);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("Missing required section: geopolitics")));
  assert.ok(result.errors.some((e) => e.includes('sections[costa-rica].lang must be "es"')));
});

test("validateEdition rejects piracy, magnet, and .torrent links while allowing journalism", () => {
  const ed = makeValidEdition();
  ed.wire_briefs.push({
    id: "bad-magnet",
    tag: "Scene",
    text: "Bad magnet",
    source: { label: "Bad", url: "magnet:?xt=urn:btih:12345" },
  });
  ed.sections[1].stories[0].sources.push({
    label: "Bad torrent",
    url: "https://example.com/file.torrent",
  });
  ed.sections[1].stories[0].sources.push({
    label: "Bad domain",
    url: "https://fitgirl-repacks.site/some-game",
  });

  const result = validateEdition(ed);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("magnet")));
  assert.ok(result.errors.some((e) => e.includes(".torrent")));
  assert.ok(result.errors.some((e) => e.includes("blocked piracy/download domain")));
});

test("buildSite generates manifest, edition bundles, search index, and .nojekyll", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-test-"));
  const editionsDir = path.join(tmpRoot, "editions");
  const docsDir = path.join(tmpRoot, "docs");
  fs.mkdirSync(editionsDir, { recursive: true });
  fs.writeFileSync(path.join(editionsDir, "2026-12-25.json"), JSON.stringify(makeValidEdition()), "utf8");

  const { manifest, searchIndexCount } = buildSite({
    editionsDir,
    srcDir: path.resolve("src"),
    docsDir,
  });

  assert.equal(manifest.edition_count, 1);
  assert.equal(manifest.latest_date, "2026-12-25");
  assert.ok(searchIndexCount >= 7);

  for (const rel of [
    ".nojekyll",
    "index.html",
    "styles.css",
    "app.js",
    "favicon.svg",
    "manifest.webmanifest",
    "sw.js",
    "assets/icon-192.png",
    "assets/icon-512.png",
    "assets/icon-maskable-512.png",
    "data/manifest.json",
    "data/manifest.js",
    "data/search-index.json",
    "data/search-index.js",
    "data/editions/2026-12-25.json",
    "data/editions/2026-12-25.js",
  ]) {
    assert.ok(fs.existsSync(path.join(docsDir, rel)), `Expected ${rel} to exist`);
  }

  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test("validateEdition supports optional takeaway_tier, story image, and deep_dive image", () => {
  const ed = makeValidEdition();
  ed.lead.takeaway_tier = "high";
  ed.sections[0].stories[0].takeaway_tier = "standard";
  ed.sections[0].stories[0].image = {
    src: "https://example.com/section-ai.jpg",
    alt: "Editorial illustration for AI section",
    caption: "Illustration · The Morning Dispatch",
  };
  ed.sections[2].stories[0].takeaway_tier = "high";
  ed.deep_dive.image = {
    src: "https://www.quantamagazine.org/example-cover.jpg",
    alt: "Feature illustration",
    caption: "Quanta Magazine",
  };

  const result = validateEdition(ed);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test("validateEdition flags invalid takeaway_tier and warns on multiple high-signal stories in one section", () => {
  const ed = makeValidEdition();
  ed.lead.takeaway_tier = "urgent";
  ed.sections[0].stories.push({
    id: "ai-2",
    badge: "Policy",
    headline: "Second AI story",
    summary: "Summary text.",
    takeaway_tier: "high",
    sources: [{ label: "Ars Technica", url: "https://arstechnica.com/" }],
  });
  ed.sections[0].stories[0].takeaway_tier = "high";

  const result = validateEdition(ed);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes('takeaway_tier must be "standard" or "high"')));
  assert.ok(result.warnings.some((w) => w.includes("has 2 high-signal takeaways; recommended max is 1 per section")));
});

test("validateEdition rejects blocked domains and invalid protocols in optional images", () => {
  const ed = makeValidEdition();
  ed.sections[1].stories[0].image = {
    src: "https://fitgirl-repacks.site/banner.jpg",
    alt: "Bad image",
  };
  ed.deep_dive.image = {
    src: "javascript:alert(1)",
    alt: "Invalid protocol",
  };

  const result = validateEdition(ed);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("sections[pc-gaming-scene].stories[0].image.src") && e.includes("blocked piracy/download domain")));
  assert.ok(result.errors.some((e) => e.includes("deep_dive.image.src") && e.includes("must use http:// or https://")));
});

test("shouldTriggerEdition enforces edition existence and cooldown window", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-gate-"));
  const editionsDir = path.join(tmpRoot, "editions");
  const tmpDir = path.join(tmpRoot, "tmp");
  fs.mkdirSync(editionsDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const dateStr = "2026-12-26";
  const nowMs = 1_700_000_000_000;
  const cooldownMs = 45 * 60 * 1000;

  // Missing edition, no cooldown -> trigger
  assert.deepEqual(shouldTriggerEdition({ editionsDir, tmpDir, dateStr, nowMs, cooldownMs }), {
    trigger: true,
    reason: "missing-edition",
  });

  // Active cooldown (< 45 min) -> skip
  fs.writeFileSync(path.join(tmpDir, `last_trigger_${dateStr}.txt`), String(nowMs - 10 * 60 * 1000), "utf8");
  assert.deepEqual(shouldTriggerEdition({ editionsDir, tmpDir, dateStr, nowMs, cooldownMs }), {
    trigger: false,
    reason: "cooldown-active",
  });

  // Expired cooldown (> 45 min) -> trigger
  fs.writeFileSync(path.join(tmpDir, `last_trigger_${dateStr}.txt`), String(nowMs - 50 * 60 * 1000), "utf8");
  assert.deepEqual(shouldTriggerEdition({ editionsDir, tmpDir, dateStr, nowMs, cooldownMs }), {
    trigger: true,
    reason: "missing-edition",
  });

  // Edition already exists -> skip
  fs.writeFileSync(path.join(editionsDir, `${dateStr}.json`), "{}", "utf8");
  assert.deepEqual(shouldTriggerEdition({ editionsDir, tmpDir, dateStr, nowMs, cooldownMs }), {
    trigger: false,
    reason: "edition-exists",
  });

  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test("parseAgentApiBat extracts executable and subcommand from Windows shim", () => {
  const bat = '@echo off\r\n"C:\\Users\\Test\\AppData\\Local\\Programs\\antigravity\\resources\\bin\\language_server.exe" agentapi %*\r\n';
  assert.deepEqual(parseAgentApiBat(bat), {
    cmd: "C:\\Users\\Test\\AppData\\Local\\Programs\\antigravity\\resources\\bin\\language_server.exe",
    prefixArgs: ["agentapi"],
  });
  assert.equal(parseAgentApiBat("@echo off\r\necho hello\r\n"), null);
});

test("resolveAgentApiCommand finds and parses agentapi.bat on Windows", () => {
  const tmpBin = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-bin-"));
  const batContent = '@echo off\n"C:\\Mock\\language_server.exe" agentapi %*\n';
  fs.writeFileSync(path.join(tmpBin, "agentapi.bat"), batContent, "utf8");

  assert.deepEqual(
    resolveAgentApiCommand({ platform: "win32", envPath: tmpBin, homeDir: tmpBin }),
    { cmd: "C:\\Mock\\language_server.exe", prefixArgs: ["agentapi"] }
  );

  assert.deepEqual(
    resolveAgentApiCommand({ platform: "linux", envPath: tmpBin, homeDir: tmpBin }),
    { cmd: "agentapi", prefixArgs: [] }
  );

  fs.rmSync(tmpBin, { recursive: true, force: true });
});
