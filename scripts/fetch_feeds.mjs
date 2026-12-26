import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const USER_AGENT = "TheMorningDispatch/1.0 (personal daily reader)";
const ACCEPT_HEADER = "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8";
const DEFAULT_HOURS_WINDOW = 36;
const FEED_TIMEOUT_MS = 10000;
const REDDIT_STAGGER_MS = 250;

export function getCostaRicaDate(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

export function decodeHtmlEntities(str = "") {
  if (!str) return "";
  const named = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&apos;": "'",
    "&nbsp;": " ",
    "&mdash;": "—",
    "&ndash;": "–",
    "&hellip;": "…",
    "&lsquo;": "‘",
    "&rsquo;": "’",
    "&ldquo;": "“",
    "&rdquo;": "”",
  };
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&[a-zA-Z0-9]+;/g, (entity) => named[entity] ?? entity);
}

function unwrapCdata(raw = "") {
  return raw.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
}

export function stripHtml(raw = "") {
  if (!raw) return "";
  const decodedFirst = decodeHtmlEntities(raw);
  const withoutTags = decodedFirst
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, " ").trim();
}

function extractTagContent(block, tagNames) {
  for (const tag of tagNames) {
    const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
    const match = block.match(regex);
    if (match) {
      return unwrapCdata(match[1]).trim();
    }
  }
  return "";
}

function extractAtomLink(block) {
  const linkTags = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)];
  let fallback = "";
  for (const match of linkTags) {
    const attrs = match[1] || "";
    const hrefMatch = attrs.match(/\bhref=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const href = decodeHtmlEntities(hrefMatch[1].trim());
    const relMatch = attrs.match(/\brel=["']([^"']+)["']/i);
    const rel = relMatch ? relMatch[1].toLowerCase() : "alternate";
    if (rel === "alternate" && href) {
      return href;
    }
    if (!fallback && href && rel !== "self") {
      fallback = href;
    }
  }
  const textLink = extractTagContent(block, ["link"]);
  return fallback || decodeHtmlEntities(textLink);
}

function truncate(str, maxLen = 360) {
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1).trimEnd()}…`;
}

export function parseFeedXml(xmlText, feedMeta = {}) {
  if (!xmlText || typeof xmlText !== "string") return [];
  const items = [];

  const rssItemMatches = [...xmlText.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
  if (rssItemMatches.length > 0) {
    for (const match of rssItemMatches) {
      const block = match[1];
      const title = stripHtml(extractTagContent(block, ["title"]));
      const rawLink = extractTagContent(block, ["link", "guid"]);
      const url = decodeHtmlEntities(rawLink).trim();
      const pubDateRaw = extractTagContent(block, ["pubDate", "dc:date", "published", "updated"]);
      const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
      const published_at = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
      const rawDesc = extractTagContent(block, ["description", "content:encoded", "summary"]);
      const snippet = truncate(stripHtml(rawDesc), 360);
      if (!title || !url) continue;
      items.push({
        source: feedMeta.name || "Unknown",
        title,
        url,
        published_at,
        snippet,
      });
    }
    return items;
  }

  const atomEntryMatches = [...xmlText.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)];
  for (const match of atomEntryMatches) {
    const block = match[1];
    const title = stripHtml(extractTagContent(block, ["title"]));
    const url = extractAtomLink(block);
    const pubDateRaw = extractTagContent(block, ["published", "updated"]);
    const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
    const published_at = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    const rawDesc = extractTagContent(block, ["summary", "content"]);
    const snippet = truncate(stripHtml(rawDesc), 360);
    if (!title || !url) continue;
    items.push({
      source: feedMeta.name || "Unknown",
      title,
      url,
      published_at,
      snippet,
    });
  }

  return items;
}

export function mapWmoCode(code) {
  const table = {
    0: { en: "Clear sky", es: "Despejado" },
    1: { en: "Mainly clear", es: "Mayormente despejado" },
    2: { en: "Partly cloudy", es: "Parcialmente nublado" },
    3: { en: "Overcast", es: "Nublado" },
    45: { en: "Foggy", es: "Neblina" },
    48: { en: "Depositing rime fog", es: "Neblina densa" },
    51: { en: "Light drizzle", es: "Llovizna ligera" },
    53: { en: "Moderate drizzle", es: "Llovizna moderada" },
    55: { en: "Dense drizzle", es: "Llovizna intensa" },
    61: { en: "Light rain", es: "Lluvia ligera" },
    63: { en: "Moderate rain", es: "Lluvia moderada" },
    65: { en: "Heavy rain", es: "Lluvia fuerte" },
    80: { en: "Light rain showers", es: "Chubascos ligeros" },
    81: { en: "Moderate rain showers", es: "Chubascos moderados" },
    82: { en: "Heavy rain showers", es: "Chubascos fuertes" },
    95: { en: "Thunderstorm", es: "Tormenta eléctrica" },
    96: { en: "Thunderstorm with hail", es: "Tormenta con granizo" },
    99: { en: "Severe thunderstorm", es: "Tormenta severa" },
  };
  return table[code] || { en: "Partly cloudy", es: "Parcialmente nublado" };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWeather(weatherConfig) {
  const { city, latitude, longitude } = weatherConfig;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}` +
    `&longitude=${encodeURIComponent(longitude)}` +
    `&current=temperature_2m,weather_code` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
    `&timezone=America%2FCosta_Rica&forecast_days=1`;

  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status}`);
  }
  const data = await response.json();
  const code = data?.current?.weather_code ?? data?.daily?.weather_code?.[0] ?? 2;
  const mapped = mapWmoCode(code);
  const temp_c = Math.round(data?.current?.temperature_2m ?? 21);
  const high_c = Math.round(data?.daily?.temperature_2m_max?.[0] ?? temp_c + 3);
  const low_c = Math.round(data?.daily?.temperature_2m_min?.[0] ?? temp_c - 4);
  const precip_prob = Math.round(data?.daily?.precipitation_probability_max?.[0] ?? 0);

  return {
    city,
    temp_c,
    high_c,
    low_c,
    precip_prob,
    condition: mapped.en,
    summary_es: `${mapped.es} · Máx ${high_c}° / Mín ${low_c}° · Lluvia ${precip_prob}%`,
  };
}

function filterRecentItems(items, maxItems, hoursWindow = DEFAULT_HOURS_WINDOW) {
  const cutoff = Date.now() - hoursWindow * 60 * 60 * 1000;
  const sorted = [...items].sort((a, b) => {
    const ta = a.published_at ? Date.parse(a.published_at) : 0;
    const tb = b.published_at ? Date.parse(b.published_at) : 0;
    return tb - ta;
  });
  const recent = sorted.filter((item) => {
    if (!item.published_at) return false;
    return Date.parse(item.published_at) >= cutoff;
  });
  if (recent.length >= Math.min(2, maxItems)) {
    return recent.slice(0, maxItems);
  }
  return sorted.slice(0, maxItems);
}

async function fetchSingleFeed(feed) {
  const response = await fetch(feed.url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: ACCEPT_HEADER,
    },
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
  }
  const xml = await response.text();
  const parsed = parseFeedXml(xml, feed);
  if (parsed.length === 0) {
    throw new Error("Feed returned 0 parseable items");
  }
  return filterRecentItems(parsed, feed.max_items || 8);
}

export async function runFetchFeeds() {
  const profile = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "config", "profile.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "config", "sources.json"), "utf8"));
  const dateStr = getCostaRicaDate();

  const items_by_section = {};
  const failed_feeds = [];
  const sectionEntries = Object.entries(sources.feeds || {});
  const nonRedditTasks = [];
  const redditTasks = [];

  for (const [sectionId, feedList] of sectionEntries) {
    items_by_section[sectionId] = [];
    for (const feed of feedList) {
      const isReddit = feed.type === "reddit" || feed.url.includes("reddit.com");
      if (isReddit) {
        redditTasks.push({ sectionId, feed });
      } else {
        nonRedditTasks.push({ sectionId, feed });
      }
    }
  }

  const total_feeds = nonRedditTasks.length + redditTasks.length;
  let succeeded_feeds = 0;
  let total_items = 0;

  const weatherPromise = fetchWeather(profile.weather)
    .then((data) => ({ ok: true, data }))
    .catch((err) => ({ ok: false, error: err.message }));

  const nonRedditPromise = Promise.all(
    nonRedditTasks.map(async ({ sectionId, feed }) => {
      try {
        const items = await fetchSingleFeed(feed);
        return { ok: true, sectionId, feed, items };
      } catch (err) {
        return { ok: false, sectionId, feed, error: err.message };
      }
    })
  );

  const redditPromise = (async () => {
    const results = [];
    let lastRedditAt = 0;
    for (const { sectionId, feed } of redditTasks) {
      const elapsed = Date.now() - lastRedditAt;
      if (elapsed < REDDIT_STAGGER_MS) {
        await sleep(REDDIT_STAGGER_MS - elapsed);
      }
      lastRedditAt = Date.now();
      try {
        const items = await fetchSingleFeed(feed);
        results.push({ ok: true, sectionId, feed, items });
      } catch (err) {
        results.push({ ok: false, sectionId, feed, error: err.message });
      }
    }
    return results;
  })();

  const [weatherResult, nonRedditResults, redditResults] = await Promise.all([
    weatherPromise,
    nonRedditPromise,
    redditPromise,
  ]);

  let weather = null;
  if (weatherResult.ok) {
    weather = weatherResult.data;
  } else {
    failed_feeds.push({
      section: "weather",
      name: "Open-Meteo",
      url: "https://api.open-meteo.com/",
      error: weatherResult.error,
    });
  }

  for (const res of [...nonRedditResults, ...redditResults]) {
    if (res.ok) {
      items_by_section[res.sectionId].push(...res.items);
      succeeded_feeds += 1;
      total_items += res.items.length;
    } else {
      failed_feeds.push({
        section: res.sectionId,
        name: res.feed.name,
        url: res.feed.url,
        error: res.error,
      });
    }
  }

  const digest = {
    generated_at: new Date().toISOString(),
    date: dateStr,
    weather,
    items_by_section,
    failed_feeds,
    stats: {
      total_feeds,
      succeeded_feeds,
      failed_count: failed_feeds.length,
      total_items,
    },
  };

  const tmpDir = path.join(ROOT_DIR, "tmp");
  fs.mkdirSync(tmpDir, { recursive: true });
  const outPath = path.join(tmpDir, `feed_digest_${dateStr}.json`);
  fs.writeFileSync(outPath, JSON.stringify(digest, null, 2), "utf8");

  console.log(
    `Fetched ${succeeded_feeds}/${total_feeds} feeds (${total_items} items, ${failed_feeds.length} failed). Saved to ${path.relative(ROOT_DIR, outPath)}`
  );
  if (weather) {
    console.log(`Weather (${weather.city}): ${weather.temp_c}°C, ${weather.condition} (H:${weather.high_c}° L:${weather.low_c}°)`);
  }
  return digest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runFetchFeeds().catch((err) => {
    console.error("Fatal error in fetch_feeds:", err);
    process.exit(1);
  });
}
