import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateEdition } from "./validate_edition.mjs";
import { buildSite } from "./build_site.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

function parseArgs(argv) {
  let date = null;
  let push = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--date" && argv[i + 1]) {
      date = argv[i + 1];
      i += 1;
    } else if (arg === "--push") {
      push = true;
    }
  }
  return { date, push };
}

function runGit(args) {
  return execFileSync("git", args, {
    cwd: ROOT_DIR,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function main() {
  const { date: requestedDate, push } = parseArgs(process.argv.slice(2));
  const editionsDir = path.join(ROOT_DIR, "editions");
  const files = fs
    .readdirSync(editionsDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .reverse();

  if (files.length === 0) {
    throw new Error("No edition JSON files found in editions/");
  }

  const targetFile = requestedDate ? `${requestedDate}.json` : files[0];
  const targetPath = path.join(editionsDir, targetFile);
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Edition file not found: ${targetPath}`);
  }

  const edition = JSON.parse(fs.readFileSync(targetPath, "utf8"));
  const docsDir = path.join(ROOT_DIR, "docs");
  const check = validateEdition(edition, { docsDir });
  for (const w of check.warnings) {
    console.warn(`WARN: ${w}`);
  }
  if (!check.valid) {
    for (const e of check.errors) {
      console.error(`ERROR: ${e}`);
    }
    process.exit(1);
  }
  console.log(`Validated Edition #${edition.edition_number} (${edition.date}).`);

  buildSite({
    editionsDir,
    srcDir: path.join(ROOT_DIR, "src"),
    docsDir,
  });

  if (!push) {
    console.log("Local build complete (skipped git push; pass --push to publish).");
    return;
  }

  let remoteUrl = "";
  try {
    remoteUrl = runGit(["remote", "get-url", "origin"]);
  } catch {
    console.log("No git 'origin' remote configured yet; skipped commit/push.");
    return;
  }

  runGit(["add", "config", "editions", "prompts", "scripts", "src", "docs", "tests", "README.md", ".gitignore"]);
  const status = runGit(["status", "--porcelain"]);
  if (!status) {
    console.log("No new changes to commit.");
    return;
  }

  const commitMsg = `Edition #${edition.edition_number} — ${edition.date}`;
  runGit(["commit", "-m", commitMsg]);
  runGit(["push", "origin", "main"]);
  console.log(`Published "${commitMsg}" to ${remoteUrl}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    main();
  } catch (err) {
    console.error("Publish failed:", err.message);
    process.exit(1);
  }
}
