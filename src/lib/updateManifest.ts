/**
 * Public update channel.
 *
 * The source repository is private, so an unauthenticated app build can
 * never read its GitHub releases (GitHub answers 404). Instead, the
 * release workflow mirrors each signed APK plus this manifest to a
 * public static location on the owner's GitHub Pages site:
 *
 *   https://unhngd-dot.github.io/doraemon/latest.json
 *   https://unhngd-dot.github.io/doraemon/doraemon-vX.Y.Z.apk
 *
 * The manifest is the only thing the app trusts for updates, so APK URLs
 * are pinned to known HTTPS locations and an optional SHA-256 digest is
 * verified after download before the installer is opened. Nothing about
 * the private source repo is involved at update time.
 */
export interface UpdateManifest {
  version: string;
  notes: string;
  publishedAt?: string;
  apk: {
    url: string;
    sha256?: string;
    size?: number;
  };
}

export interface AvailableUpdate {
  version: string;
  notes: string;
  publishedAt?: string;
  apkUrl: string;
  sha256?: string;
  size?: number;
}

export const DEFAULT_UPDATE_MANIFEST_URL = "https://unhngd-dot.github.io/doraemon/latest.json";

export function updateManifestUrl(): string {
  const configured = String(import.meta.env.VITE_UPDATE_MANIFEST_URL || "").trim();
  return configured || DEFAULT_UPDATE_MANIFEST_URL;
}

const TRUSTED_APK_LOCATIONS: Array<(url: URL) => boolean> = [
  (u) => u.hostname === "unhngd-dot.github.io" && u.pathname.startsWith("/doraemon/"),
  (u) =>
    u.hostname === "github.com" &&
    /^\/unhngd-dot\/(Ai|doraemon-releases)\/releases\/download\//.test(u.pathname),
];

/** HTTPS APK URLs on the pinned public locations only — never from elsewhere. */
export function isTrustedUpdateApkUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (!url.pathname.toLowerCase().endsWith(".apk")) return false;
  return TRUSTED_APK_LOCATIONS.some((matches) => matches(url));
}

const VERSION_RE = /^v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

/** Validates an untrusted manifest payload; null means "not usable". */
export function parseUpdateManifest(data: unknown): UpdateManifest | null {
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  const versionRaw = typeof m.version === "string" ? m.version.trim() : "";
  const versionMatch = VERSION_RE.exec(versionRaw);
  if (!versionMatch) return null;
  const apk = m.apk as Record<string, unknown> | null;
  if (!apk || typeof apk !== "object") return null;
  const url = typeof apk.url === "string" ? apk.url.trim() : "";
  if (!isTrustedUpdateApkUrl(url)) return null;

  const shaRaw = typeof apk.sha256 === "string" ? apk.sha256.trim() : "";
  if (shaRaw && !SHA256_RE.test(shaRaw)) return null;

  const size =
    typeof apk.size === "number" && Number.isFinite(apk.size) && apk.size > 0 ? Math.round(apk.size) : undefined;

  return {
    version: versionMatch[1],
    notes: typeof m.notes === "string" ? m.notes : "",
    publishedAt: typeof m.publishedAt === "string" ? m.publishedAt : undefined,
    apk: {
      url,
      sha256: shaRaw ? shaRaw.toLowerCase() : undefined,
      size,
    },
  };
}

export function toAvailableUpdate(manifest: UpdateManifest): AvailableUpdate {
  return {
    version: manifest.version,
    notes: manifest.notes,
    publishedAt: manifest.publishedAt,
    apkUrl: manifest.apk.url,
    sha256: manifest.apk.sha256,
    size: manifest.apk.size,
  };
}
