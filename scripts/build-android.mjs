import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const androidDir = path.join(root, "android");
const releaseBuild = process.argv.includes("--release");
const bundleBuild = process.argv.includes("--bundle");
const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const appVersionCode = packageJson.android?.versionCode;

if (!Number.isInteger(appVersionCode) || appVersionCode <= 0) {
  throw new Error("package.json must contain a positive integer android.versionCode.");
}
if (bundleBuild && !releaseBuild) {
  throw new Error("Use --release with --bundle to create a signed Android App Bundle.");
}

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`);
}

if (!existsSync(androidDir)) run("npx", ["cap", "add", "android"]);
run("npx", ["cap", "sync", "android"]);

const appGradlePath = path.join(androidDir, "app/build.gradle");
let appGradle = readFileSync(appGradlePath, "utf8");
if (!appGradle.includes("def packageJson =")) {
  appGradle = `def packageJson = new groovy.json.JsonSlurper().parse(file("../../package.json"))\n\n${appGradle}`;
}
appGradle = appGradle
  .replace(/^\s*def appVersionCode\s+.*$/m, "")
  .replace(/^\s*versionCode\s+.*$/m, `        versionCode ${appVersionCode}`)
  .replace(/^\s*versionName\s+.*$/m, "        versionName packageJson.version");

if (!appGradle.includes("signingConfigs {")) {
  appGradle = appGradle.replace(
    "    buildTypes {",
    `    signingConfigs {
        release {
            def keystorePath = System.getenv("KEYSTORE_FILE")
            storeFile keystorePath ? file(keystorePath) : null
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }

    buildTypes {`,
  );
}
appGradle = appGradle.replace(
  /(buildTypes\s*\{\s*release\s*\{)/,
  "$1\n            signingConfig signingConfigs.release",
);
if (
  !appGradle.includes(`versionCode ${appVersionCode}`) ||
  !appGradle.includes("versionName packageJson.version") ||
  !appGradle.includes("signingConfig signingConfigs.release")
) {
  throw new Error("Could not configure Android version tracking and release signing.");
}
writeFileSync(appGradlePath, appGradle);

const resources = path.join(androidDir, "app/src/main/res");
mkdirSync(path.join(resources, "drawable-nodpi"), { recursive: true });
copyFileSync(path.join(root, "public/Doraemon.png"), path.join(resources, "drawable-nodpi/doraemon.png"));

// Preserve the installed app ID, while updating the visible launcher name.
const stringsPath = path.join(resources, "values/strings.xml");
writeFileSync(stringsPath, readFileSync(stringsPath, "utf8").replace(
  /(<string name="app_name">)[^<]*(<\/string>)/, "$1Doraemon$2",
));

const manifestPath = path.join(androidDir, "app/src/main/AndroidManifest.xml");
let manifest = readFileSync(manifestPath, "utf8")
  .replace(/android:icon="@[^"]+"/, 'android:icon="@drawable/doraemon"')
  .replace(/android:roundIcon="@[^"]+"/, 'android:roundIcon="@drawable/doraemon"');
if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace(
    /(<manifest[^>]*>)/,
    '$1\n\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
  );
}
if (!manifest.includes('android:icon="@drawable/doraemon"')) {
  throw new Error("Could not configure Doraemon.png as the Android launcher icon.");
}
writeFileSync(manifestPath, manifest);

const gradleArgs = [bundleBuild ? "bundleRelease" : releaseBuild ? "assembleRelease" : "assembleDebug"];
if (releaseBuild) {
  const requiredSigningVariables = ["KEYSTORE_FILE", "KEYSTORE_PASSWORD", "KEY_ALIAS", "KEY_PASSWORD"];
  const missing = requiredSigningVariables.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Release signing is not configured. Missing environment variables: ${missing.join(", ")}`);
  }
}
run(process.platform === "win32" ? "gradlew.bat" : "./gradlew", gradleArgs, androidDir);
