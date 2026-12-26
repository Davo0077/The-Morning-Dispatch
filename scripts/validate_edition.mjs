import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const REQUIRED_SECTIONS = ["ai-tech", "pc-gaming-scene", "sports", "geopolitics", "costa-rica"];

const BLOCKED_DOMAINS = [
  "1337x.to",
  "1337x.st",
  "thepiratebay.org",
  "fitgirl-repacks.site",
  "dodi-repacks.site",
  "rutracker.org",
  "rarbg.to",
  "nyaa.si",
  "skidrowreloaded.com",
  "steamunlocked.net",
  "cs.rin.ru",
];

function isNonEmptyString(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function checkUrl(url, label, errors) {
  if (!isNonEmptyString(url)) {
    errors.push(`${label}: URL is missing or empty`);
    return;
  }
  const trimmed = url.trim();
  if (/^magnet:/i.test(trimmed)) {
    errors.push(`${label}: magnet links are not allowed (${trimmed})`);
    return;
  }
  if (/\.torrent(\?|$)/i.test(trimmed)) {
    errors.push(`${label}: .torrent links are not allowed (${trimmed})`);
    return;
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    errors.push(`${label}: invalid URL (${trimmed})`);
    return;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    errors.push(`${label}: URL must use http:// or https:// (${trimmed})`);
    return;
  }
  const host = parsed.hostname.toLowerCase();
  for (const blocked of BLOCKED_DOMAINS) {
    if (host === blocked || host.endsWith(`.${blocked}`)) {
      errors.push(`${label}: blocked piracy/download domain (${host})`);
      return;
    }
  }
}

function validateTakeawayTier(tier, label, errors) {
  if (tier === undefined || tier === null) return;
  if (tier !== "standard" && tier !== "high") {
    errors.push(`${label}: takeaway_tier must be "standard" or "high"`);
  }
}

function validateOptionalImage(image, label, errors, warnings, options = {}) {
  if (image === undefined || image === null) return;
  if (typeof image !== "object") {
    errors.push(`${label} must be an object`);
    return;
  }
  if (!isNonEmptyString(image.src)) {
    errors.push(`${label}.src is required`);
    return;
  }
  const src = image.src.trim();
  if (/^(https?:|magnet:)/i.test(src) || /\.torrent(\?|$)/i.test(src) || /^[a-z][a-z0-9+.-]*:/i.test(src)) {
    checkUrl(src, `${label}.src`, errors);
  } else if (options.docsDir) {
    const imgPath = path.join(options.docsDir, src);
    if (!fs.existsSync(imgPath)) {
      warnings.push(`${label}.src not found on disk: ${imgPath}`);
    }
  }
  if (!isNonEmptyString(image.alt)) {
    warnings.push(`${label}.alt is recommended for accessibility`);
  }
}

export function validateEdition(edition, options = {}) {
  const errors = [];
  const warnings = [];

  if (!edition || typeof edition !== "object") {
    return { valid: false, errors: ["Edition must be a JSON object"], warnings };
  }

  if (!Number.isInteger(edition.edition_number) || edition.edition_number < 1) {
    errors.push("edition_number must be a positive integer");
  }
  if (!isNonEmptyString(edition.date) || !/^\d{4}-\d{2}-\d{2}$/.test(edition.date)) {
    errors.push("date must be a valid YYYY-MM-DD string");
  }
  if (!isNonEmptyString(edition.display_date)) {
    errors.push("display_date is required");
  }
  if (!isNonEmptyString(edition.masthead_note)) {
    errors.push("masthead_note is required");
  }
  if (typeof edition.reading_time_minutes !== "number" || edition.reading_time_minutes <= 0) {
    errors.push("reading_time_minutes must be a positive number");
  }

  // Weather
  if (!edition.weather || typeof edition.weather !== "object") {
    errors.push("weather object is required");
  } else {
    if (!isNonEmptyString(edition.weather.city)) errors.push("weather.city is required");
    if (!isNonEmptyString(edition.weather.condition)) errors.push("weather.condition is required");
    if (typeof edition.weather.high_c !== "number") errors.push("weather.high_c must be a number");
    if (typeof edition.weather.low_c !== "number") errors.push("weather.low_c must be a number");
  }

  // Lead story
  if (!edition.lead || typeof edition.lead !== "object") {
    errors.push("lead object is required");
  } else {
    const lead = edition.lead;
    for (const field of ["id", "section", "headline", "dek", "why_it_matters"]) {
      if (!isNonEmptyString(lead[field])) errors.push(`lead.${field} is required`);
    }
    validateTakeawayTier(lead.takeaway_tier, "lead.takeaway_tier", errors);
    if (!Array.isArray(lead.body_paragraphs) || lead.body_paragraphs.length === 0) {
      errors.push("lead.body_paragraphs must be a non-empty array");
    }
    if (!Array.isArray(lead.sources) || lead.sources.length === 0) {
      errors.push("lead.sources must be a non-empty array");
    } else {
      lead.sources.forEach((src, i) => checkUrl(src?.url, `lead.sources[${i}]`, errors));
    }

    if (lead.hero_image?.src && options.docsDir && !/^https?:\/\//i.test(lead.hero_image.src)) {
      const heroPath = path.join(options.docsDir, lead.hero_image.src);
      if (!fs.existsSync(heroPath)) {
        warnings.push(`lead.hero_image.src not found on disk: ${heroPath}`);
      }
    }
  }

  // Smart widgets
  if (!edition.widgets || typeof edition.widgets !== "object") {
    errors.push("widgets object is required");
  } else {
    for (const key of ["liverpool", "ufc", "scene_decomp_watch"]) {
      if (!edition.widgets[key] || typeof edition.widgets[key] !== "object") {
        errors.push(`widgets.${key} is required`);
      }
    }
  }

  // Sections
  if (!Array.isArray(edition.sections) || edition.sections.length === 0) {
    errors.push("sections must be a non-empty array");
  } else {
    const seenIds = new Set();
    for (const section of edition.sections) {
      if (!section || !isNonEmptyString(section.id)) {
        errors.push("Each section must have an id");
        continue;
      }
      seenIds.add(section.id);
      if (!isNonEmptyString(section.title)) errors.push(`sections[${section.id}].title is required`);
      if (section.id === "costa-rica" && section.lang !== "es") {
        errors.push('sections[costa-rica].lang must be "es"');
      }
      if (!Array.isArray(section.stories) || section.stories.length === 0) {
        errors.push(`sections[${section.id}].stories must be a non-empty array`);
      } else {
        let highCount = 0;
        section.stories.forEach((story, i) => {
          const prefix = `sections[${section.id}].stories[${i}]`;
          if (!isNonEmptyString(story?.id)) errors.push(`${prefix}.id is required`);
          if (!isNonEmptyString(story?.headline)) errors.push(`${prefix}.headline is required`);
          if (!isNonEmptyString(story?.summary)) errors.push(`${prefix}.summary is required`);
          validateTakeawayTier(story?.takeaway_tier, `${prefix}.takeaway_tier`, errors);
          if (story?.takeaway_tier === "high") highCount += 1;
          validateOptionalImage(story?.image, `${prefix}.image`, errors, warnings, options);
          if (!Array.isArray(story?.sources) || story.sources.length === 0) {
            errors.push(`${prefix}.sources must be a non-empty array`);
          } else {
            story.sources.forEach((src, j) => checkUrl(src?.url, `${prefix}.sources[${j}]`, errors));
          }
        });
        if (highCount > 1) {
          warnings.push(`sections[${section.id}] has ${highCount} high-signal takeaways; recommended max is 1 per section`);
        }
      }
    }
    for (const reqId of REQUIRED_SECTIONS) {
      if (!seenIds.has(reqId)) {
        errors.push(`Missing required section: ${reqId}`);
      }
    }
  }

  // Wire briefs
  if (!Array.isArray(edition.wire_briefs) || edition.wire_briefs.length === 0) {
    errors.push("wire_briefs must be a non-empty array");
  } else {
    edition.wire_briefs.forEach((brief, i) => {
      const prefix = `wire_briefs[${i}]`;
      if (!isNonEmptyString(brief?.id)) errors.push(`${prefix}.id is required`);
      if (!isNonEmptyString(brief?.text)) errors.push(`${prefix}.text is required`);
      if (!brief?.source || !isNonEmptyString(brief.source.url)) {
        errors.push(`${prefix}.source.url is required`);
      } else {
        checkUrl(brief.source.url, `${prefix}.source`, errors);
      }
    });
  }

  // Deep dive
  if (!edition.deep_dive || typeof edition.deep_dive !== "object") {
    errors.push("deep_dive object is required");
  } else {
    for (const field of ["id", "headline", "pitch", "url"]) {
      if (!isNonEmptyString(edition.deep_dive[field])) errors.push(`deep_dive.${field} is required`);
    }
    if (isNonEmptyString(edition.deep_dive.url)) {
      checkUrl(edition.deep_dive.url, "deep_dive.url", errors);
    }
    validateOptionalImage(edition.deep_dive.image, "deep_dive.image", errors, warnings, options);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error("Usage: node scripts/validate_edition.mjs <path-to-edition.json>");
    process.exit(1);
  }
  const filePath = path.resolve(process.cwd(), targetArg);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }
  const edition = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const result = validateEdition(edition, { docsDir: path.join(ROOT_DIR, "docs") });
  for (const warning of result.warnings) {
    console.warn(`WARN: ${warning}`);
  }
  if (!result.valid) {
    for (const err of result.errors) {
      console.error(`ERROR: ${err}`);
    }
    process.exit(1);
  }
  console.log(`VALID: Edition #${edition.edition_number} (${edition.date}) passed all checks.`);
}
