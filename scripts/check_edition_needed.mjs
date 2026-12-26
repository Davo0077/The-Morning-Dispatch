import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getCostaRicaDate } from "./fetch_feeds.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

export const DEFAULT_COOLDOWN_MS = 45 * 60 * 1000;

export const DEFAULT_PROMPT =
  "Read c:\\Users\\DAVE\\Agents\\Newspaper\\prompts\\daily_edition.md and follow every step to produce, validate, build, and publish today's edition of The Morning Dispatch: run node scripts/fetch_feeds.mjs, launch the 4 parallel Gemini Helium (Medium) beat research subagents via invoke_subagent, resolve any redirect URLs, write editions/YYYY-MM-DD.json, generate the lead hero and 5 section woodcuts in parallel via image-generator if available, and run node scripts/publish_edition.mjs --date YYYY-MM-DD --push.";

export function shouldTriggerEdition({
  editionsDir = path.join(ROOT_DIR, "editions"),
  tmpDir = path.join(ROOT_DIR, "tmp"),
  dateStr = getCostaRicaDate(),
  nowMs = Date.now(),
  cooldownMs = DEFAULT_COOLDOWN_MS,
  force = false,
} = {}) {
  if (force) {
    return { trigger: true, reason: "forced" };
  }

  const editionPath = path.join(editionsDir, `${dateStr}.json`);
  if (fs.existsSync(editionPath)) {
    return { trigger: false, reason: "edition-exists" };
  }

  const cooldownPath = path.join(tmpDir, `last_trigger_${dateStr}.txt`);
  if (fs.existsSync(cooldownPath)) {
    const raw = fs.readFileSync(cooldownPath, "utf8").trim();
    const lastTs = Number(raw);
    if (Number.isFinite(lastTs) && nowMs - lastTs < cooldownMs) {
      return { trigger: false, reason: "cooldown-active" };
    }
  }

  return { trigger: true, reason: "missing-edition" };
}

function parseArgs(argv) {
  let dryRun = false;
  let force = false;
  let date = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--date" && argv[i + 1]) {
      date = argv[i + 1];
      i += 1;
    }
  }
  return { dryRun, force, date };
}

export function parseAgentApiBat(content = "") {
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("@") || /^rem\b/i.test(line)) continue;
    const match = line.match(/^"([^"]+\.exe)"(?:\s+([a-zA-Z0-9_-]+))?(?:\s+%\*)?\s*$/i);
    if (match) {
      return {
        cmd: match[1],
        prefixArgs: match[2] ? [match[2]] : [],
      };
    }
  }
  return null;
}

export function resolveAgentApiCommand({
  platform = process.platform,
  envPath = process.env.PATH || "",
  homeDir = os.homedir(),
} = {}) {
  if (platform !== "win32") {
    return { cmd: "agentapi", prefixArgs: [] };
  }

  const dirs = envPath
    .split(";")
    .map((d) => d.trim().replace(/^"|"$/g, ""))
    .filter(Boolean);
  const fallbackDir = path.join(homeDir, ".gemini", "antigravity", "bin");
  if (!dirs.some((d) => d.toLowerCase() === fallbackDir.toLowerCase())) {
    dirs.push(fallbackDir);
  }

  for (const dir of dirs) {
    const exePath = path.join(dir, "agentapi.exe");
    if (fs.existsSync(exePath)) {
      return { cmd: exePath, prefixArgs: [] };
    }
  }

  for (const dir of dirs) {
    const batPath = path.join(dir, "agentapi.bat");
    if (fs.existsSync(batPath)) {
      const content = fs.readFileSync(batPath, "utf8");
      const parsed = parseAgentApiBat(content);
      if (parsed) {
        return parsed;
      }
      return { cmd: "cmd.exe", prefixArgs: ["/d", "/s", "/c", batPath] };
    }
  }

  return { cmd: "agentapi", prefixArgs: [] };
}

function main() {
  const { dryRun, force, date: requestedDate } = parseArgs(process.argv.slice(2));
  const dateStr = requestedDate || getCostaRicaDate();
  const editionsDir = path.join(ROOT_DIR, "editions");
  const tmpDir = path.join(ROOT_DIR, "tmp");

  const decision = shouldTriggerEdition({ editionsDir, tmpDir, dateStr, force });
  if (!decision.trigger) {
    console.log(`[gate] ${dateStr}: skipping (${decision.reason}).`);
    return;
  }

  const { cmd, prefixArgs } = resolveAgentApiCommand();
  if (dryRun) {
    console.log(
      `[gate] DRY RUN: would invoke "${cmd}" ${JSON.stringify([...prefixArgs, "new-conversation", "--", "<prompt>"])} for ${dateStr} (${decision.reason}).`
    );
    return;
  }

  fs.mkdirSync(tmpDir, { recursive: true });
  const cooldownPath = path.join(tmpDir, `last_trigger_${dateStr}.txt`);
  fs.writeFileSync(cooldownPath, String(Date.now()), "utf8");

  try {
    console.log(`[gate] ${dateStr}: triggering daily edition (${decision.reason}) via "${cmd}".`);
    execFileSync(cmd, [...prefixArgs, "new-conversation", "--", DEFAULT_PROMPT], {
      cwd: ROOT_DIR,
      stdio: "inherit",
      env: process.env,
    });
  } catch (err) {
    fs.rmSync(cooldownPath, { force: true });
    console.error(`[gate] Failed to invoke agentapi for ${dateStr}: ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
