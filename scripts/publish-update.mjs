#!/usr/bin/env node
/**
 * Stages a release APK + latest.json manifest into a checkout of the
 * public update-channel site repo (unhngd-dot/unhngd-dot.github.io),
 * which GitHub Pages serves at /doraemon/. Commit and push the result
 * to publish. Used by .github/workflows/android-build.yml and can be
 * run manually:
 *
 *   node scripts/publish-update.mjs --apk doraemon-v1.2.0.apk \
 *     --version 1.2.0 --notes notes.md --site /path/to/site-checkout
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC_BASE = "https://unhngd-dot.github.io/doraemon";

function arg(name, fallback = "") {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apkArg = arg("--apk");
const version = arg("--version").replace(/^v/, "");
const notesFile = arg("--notes");
const siteDir = path.resolve(arg("--site", path.join(root, "update-site")));
const base = arg("--url", PUBLIC_BASE).replace(/\/$/, "");

if (!apkArg || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error("Usage: publish-update.mjs --apk <path> --version <x.y.z> [--notes <file>] [--site <dir>] [--url <base>]");
  process.exit(2);
}

const apkPath = path.resolve(apkArg);
if (!existsSync(apkPath)) {
  console.error(`APK not found: ${apkPath}`);
  process.exit(2);
}

const fileName = `doraemon-v${version}.apk`;
const outDir = path.join(siteDir, "doraemon");
mkdirSync(outDir, { recursive: true });
copyFileSync(apkPath, path.join(outDir, fileName));

const sha256 = createHash("sha256").update(readFileSync(apkPath)).digest("hex");
const manifest = {
  version,
  notes: notesFile && existsSync(notesFile) ? readFileSync(path.resolve(notesFile), "utf8").trim() : "",
  publishedAt: new Date().toISOString(),
  apk: {
    url: `${base}/${fileName}`,
    sha256,
    size: statSync(apkPath).size,
  },
};
writeFileSync(path.join(outDir, "latest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Staged ${fileName} (${manifest.apk.size} bytes, sha256 ${sha256.slice(0, 12)}…)`);
console.log(`Manifest: ${path.join(outDir, "latest.json")}`);
