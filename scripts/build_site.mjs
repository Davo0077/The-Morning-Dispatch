import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateEdition } from "./validate_edition.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

function writeJsonAndJs(jsonPath, jsPath, jsAssignment) {
  fs.writeFileSync(jsonPath, JSON.stringify(jsAssignment.data, null, 2), "utf8");
  const serialized = JSON.stringify(jsAssignment.data);
  fs.writeFileSync(jsPath, jsAssignment.wrap(serialized), "utf8");
}

export function buildSite({
  editionsDir = path.join(ROOT_DIR, "editions"),
  srcDir = path.join(ROOT_DIR, "src"),
  docsDir = path.join(ROOT_DIR, "docs"),
} = {}) {
  const dataDir = path.join(docsDir, "data");
  const editionsOutDir = path.join(dataDir, "editions");
  const heroesOutDir = path.join(docsDir, "assets", "heroes");
  const sectionsOutDir = path.join(docsDir, "assets", "sections");

  fs.mkdirSync(editionsOutDir, { recursive: true });
  fs.mkdirSync(heroesOutDir, { recursive: true });
  fs.mkdirSync(sectionsOutDir, { recursive: true });

  // Ensure GitHub Pages serves static files cleanly without Jekyll
  fs.writeFileSync(path.join(docsDir, ".nojekyll"), "", "utf8");

  // Copy frontend shell files
  for (const asset of ["index.html", "styles.css", "app.js"]) {
    const srcFile = path.join(srcDir, asset);
    if (!fs.existsSync(srcFile)) {
      throw new Error(`Missing frontend source file: ${srcFile}`);
    }
    fs.copyFileSync(srcFile, path.join(docsDir, asset));
  }

  // Copy optional PWA shell, favicon & static assets (preserving docs/assets/heroes/)
  for (const optionalFile of ["favicon.svg", "manifest.webmanifest", "sw.js"]) {
    const optionalSrc = path.join(srcDir, optionalFile);
    if (fs.existsSync(optionalSrc)) {
      fs.copyFileSync(optionalSrc, path.join(docsDir, optionalFile));
    }
  }
  const srcAssetsDir = path.join(srcDir, "assets");
  if (fs.existsSync(srcAssetsDir)) {
    const outAssetsDir = path.join(docsDir, "assets");
    fs.mkdirSync(outAssetsDir, { recursive: true });
    for (const entry of fs.readdirSync(srcAssetsDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        fs.copyFileSync(path.join(srcAssetsDir, entry.name), path.join(outAssetsDir, entry.name));
      }
    }
  }

  // Load and validate all editions
  const files = fs
    .readdirSync(editionsDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .reverse();

  if (files.length === 0) {
    throw new Error(`No edition JSON files found in ${editionsDir}`);
  }

  const editions = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(editionsDir, file), "utf8");
    const edition = JSON.parse(raw);
    const check = validateEdition(edition, { docsDir });
    if (!check.valid) {
      throw new Error(`Invalid edition ${file}: ${check.errors.join("; ")}`);
    }
    for (const warning of check.warnings) {
      console.warn(`WARN (${file}): ${warning}`);
    }
    editions.push(edition);
  }

  editions.sort((a, b) => b.date.localeCompare(a.date));

  const manifest = {
    generated_at: new Date().toISOString(),
    latest_date: editions[0].date,
    edition_count: editions.length,
    editions: editions.map((ed) => ({
      date: ed.date,
      display_date: ed.display_date,
      edition_number: ed.edition_number,
      lead_headline: ed.lead.headline,
      reading_time_minutes: ed.reading_time_minutes,
      weather_summary: `${ed.weather.city}: ${ed.weather.temp_c ?? ed.weather.high_c}°C · ${ed.weather.condition}`,
    })),
  };

  writeJsonAndJs(path.join(dataDir, "manifest.json"), path.join(dataDir, "manifest.js"), {
    data: manifest,
    wrap: (json) => `window.__DISPATCH_MANIFEST__ = ${json};\n`,
  });

  const searchIndex = [];

  for (const ed of editions) {
    writeJsonAndJs(
      path.join(editionsOutDir, `${ed.date}.json`),
      path.join(editionsOutDir, `${ed.date}.js`),
      {
        data: ed,
        wrap: (json) =>
          `window.__DISPATCH_EDITIONS__ = window.__DISPATCH_EDITIONS__ || {};\nwindow.__DISPATCH_EDITIONS__[${JSON.stringify(ed.date)}] = ${json};\n`,
      }
    );

    searchIndex.push({
      date: ed.date,
      edition_number: ed.edition_number,
      section: ed.lead.section,
      section_title: "Front Page Lead",
      id: ed.lead.id,
      badge: ed.lead.badge || "Lead",
      headline: ed.lead.headline,
      summary: `${ed.lead.dek} ${ed.lead.why_it_matters}`,
    });

    for (const section of ed.sections) {
      for (const story of section.stories) {
        searchIndex.push({
          date: ed.date,
          edition_number: ed.edition_number,
          section: section.id,
          section_title: section.title,
          id: story.id,
          badge: story.badge || section.title,
          headline: story.headline,
          summary: `${story.summary} ${story.why_it_matters || ""}`.trim(),
        });
      }
    }

    for (const brief of ed.wire_briefs) {
      searchIndex.push({
        date: ed.date,
        edition_number: ed.edition_number,
        section: "wire",
        section_title: "The Wire",
        id: brief.id,
        badge: brief.tag || "Wire",
        headline: brief.text,
        summary: brief.source?.label || "",
      });
    }

    if (ed.deep_dive) {
      searchIndex.push({
        date: ed.date,
        edition_number: ed.edition_number,
        section: "deep-dive",
        section_title: "Deep Dive",
        id: ed.deep_dive.id,
        badge: ed.deep_dive.source_label || "Deep Dive",
        headline: ed.deep_dive.headline,
        summary: ed.deep_dive.pitch,
      });
    }
  }

  writeJsonAndJs(path.join(dataDir, "search-index.json"), path.join(dataDir, "search-index.js"), {
    data: searchIndex,
    wrap: (json) => `window.__DISPATCH_SEARCH_INDEX__ = ${json};\n`,
  });

  console.log(
    `Built static site into ${docsDir}: ${editions.length} edition(s), ${searchIndex.length} searchable entries.`
  );
  return { manifest, searchIndexCount: searchIndex.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  buildSite();
}
