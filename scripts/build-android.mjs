import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const androidDir = path.join(root, "android");

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`);
}

if (!existsSync(androidDir)) run("npx", ["cap", "add", "android"]);
run("npx", ["cap", "sync", "android"]);

const resources = path.join(androidDir, "app/src/main/res");
mkdirSync(path.join(resources, "drawable-nodpi"), { recursive: true });
copyFileSync(path.join(root, "public/Miko.png"), path.join(resources, "drawable-nodpi/miko.png"));

const manifestPath = path.join(androidDir, "app/src/main/AndroidManifest.xml");
const manifest = readFileSync(manifestPath, "utf8")
  .replace(/android:icon="@[^"]+"/, 'android:icon="@drawable/miko"')
  .replace(/android:roundIcon="@[^"]+"/, 'android:roundIcon="@drawable/miko"');
if (!manifest.includes('android:icon="@drawable/miko"')) {
  throw new Error("Could not configure Miko.png as the Android launcher icon.");
}
writeFileSync(manifestPath, manifest);

run(process.platform === "win32" ? "gradlew.bat" : "./gradlew", ["assembleDebug"], androidDir);
