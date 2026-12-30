import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem, type ProgressStatus } from "@capacitor/filesystem";
import { FileOpener } from "@capacitor-community/file-opener";
import { Download, LoaderCircle, Sparkles } from "lucide-react";
import { Btn, Modal } from "./ui";
import { getCurrentAppVersion } from "../lib/appVersion";

const RELEASES_URL = "https://api.github.com/repos/unhngd-dot/Ai/releases/latest";

type ReleaseAsset = {
  name: string;
  browser_download_url: string;
};

type GitHubRelease = {
  tag_name: string;
  body: string | null;
  assets: ReleaseAsset[];
};

function parseVersion(raw: string) {
  const match = raw.trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) throw new Error(`Unsupported app version: ${raw}`);

  return {
    numbers: match.slice(1, 4).map(Number),
    prerelease: match[4]?.split(".") ?? null,
  };
}

function isNewerVersion(candidate: string, current: string) {
  const next = parseVersion(candidate);
  const installed = parseVersion(current);

  for (let index = 0; index < 3; index += 1) {
    if (next.numbers[index] !== installed.numbers[index]) {
      return next.numbers[index] > installed.numbers[index];
    }
  }

  if (next.prerelease === null || installed.prerelease === null) {
    return next.prerelease === null && installed.prerelease !== null;
  }

  const length = Math.max(next.prerelease.length, installed.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const nextPart = next.prerelease[index];
    const installedPart = installed.prerelease[index];
    if (nextPart === undefined || installedPart === undefined) return nextPart !== undefined;
    if (nextPart === installedPart) continue;

    const nextNumber = /^\d+$/.test(nextPart) ? Number(nextPart) : null;
    const installedNumber = /^\d+$/.test(installedPart) ? Number(installedPart) : null;
    if (nextNumber !== null && installedNumber !== null) return nextNumber > installedNumber;
    if (nextNumber !== null) return true;
    if (installedNumber !== null) return false;
    return nextPart > installedPart;
  }
  return false;
}

export default function UpdateChecker() {
  const [currentVersion, setCurrentVersion] = useState("");
  const [release, setRelease] = useState<GitHubRelease | null>(null);
  const [progress, setProgress] = useState<ProgressStatus | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    let active = true;

    const checkForUpdate = async () => {
      try {
        const installedVersion = await getCurrentAppVersion();
        if (!active) return;
        setCurrentVersion(installedVersion);

        const response = await fetch(RELEASES_URL, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!response.ok) throw new Error(`GitHub Releases returned HTTP ${response.status}.`);

        const latest = (await response.json()) as GitHubRelease;
        if (isNewerVersion(latest.tag_name, installedVersion) && active) setRelease(latest);
      } catch (error) {
        console.error("Could not check for app updates.", error);
      }
    };

    void checkForUpdate();
    return () => {
      active = false;
    };
  }, []);

  const downloadAndInstall = async () => {
    if (!release || downloading) return;
    const apk = release.assets.find((asset) => asset.name.toLowerCase().endsWith(".apk"));
    if (!apk) {
      setDownloadError("This release does not include an APK file.");
      return;
    }

    setDownloading(true);
    setDownloadError("");
    setProgress(null);

    let progressListener: Awaited<ReturnType<typeof Filesystem.addListener>> | undefined;
    const safeTag = release.tag_name.replace(/[^0-9A-Za-z.-]/g, "-");
    const apkPath = `miko-${safeTag}-${Date.now()}.apk`;

    try {
      const assetUrl = new URL(apk.browser_download_url);
      if (
        assetUrl.protocol !== "https:" ||
        assetUrl.hostname !== "github.com" ||
        !assetUrl.pathname.startsWith("/unhngd-dot/Ai/releases/download/")
      ) {
        throw new Error("The release APK URL is not a trusted GitHub release asset.");
      }

      progressListener = await Filesystem.addListener("progress", setProgress);
      await Filesystem.downloadFile({
        url: assetUrl.toString(),
        path: apkPath,
        directory: Directory.Cache,
        progress: true,
      });

      const { uri } = await Filesystem.getUri({ path: apkPath, directory: Directory.Cache });
      await FileOpener.open({
        filePath: uri,
        contentType: "application/vnd.android.package-archive",
        openWithDefault: true,
      });
    } catch (error) {
      console.error("Could not download or open the app update.", error);
      setDownloadError(error instanceof Error ? error.message : "The update could not be installed.");
    } finally {
      if (progressListener) {
        try {
          await progressListener.remove();
        } catch (error) {
          console.error("Could not stop the update download progress listener.", error);
        }
      }
      setDownloading(false);
    }
  };

  const apkAvailable = release?.assets.some((asset) => asset.name.toLowerCase().endsWith(".apk")) ?? false;
  const progressPercent =
    progress && progress.contentLength > 0 ? Math.min(100, Math.round((progress.bytes / progress.contentLength) * 100)) : null;

  return (
    <Modal open={release !== null} onClose={() => !downloading && setRelease(null)} title="A new Miko update is ready">
      {release && (
        <div className="thin overflow-y-auto px-5 py-4">
          <div className="mb-4 flex items-center gap-3 rounded-lg bg-paper2 p-3">
            <Sparkles size={18} className="shrink-0 text-accent2" />
            <div className="min-w-0 flex-1 text-[13px] text-ink2">
              <span className="font-mono">v{currentVersion}</span>
              <span className="mx-2 text-ink3">→</span>
              <span className="font-mono font-semibold text-ink">{release.tag_name}</span>
            </div>
          </div>

          <h4 className="smallcaps mb-2 text-ink3">Release notes</h4>
          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border border-line bg-paper2 p-3 text-[12.5px] leading-relaxed text-ink2">
            {release.body?.trim() || "This update includes improvements and fixes."}
          </div>

          {downloading && (
            <div className="mt-4" aria-live="polite">
              <div className="mb-1.5 flex justify-between font-mono text-[11px] text-ink3">
                <span>Downloading update…</span>
                <span>{progressPercent === null ? "" : `${progressPercent}%`}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <div
                  className={`h-full rounded-full bg-accent2 transition-[width] ${progressPercent === null ? "w-1/3 animate-pulse" : ""}`}
                  style={progressPercent === null ? undefined : { width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {downloadError && <p role="alert" className="mt-3 text-[12px] leading-relaxed text-err">{downloadError}</p>}
          {!apkAvailable && <p className="mt-3 text-[12px] text-warn">No APK is attached to this release yet.</p>}

          <div className="mt-5 flex justify-end gap-2">
            <Btn variant="quiet" onClick={() => setRelease(null)} disabled={downloading}>Not now</Btn>
            <Btn variant="ink" onClick={() => void downloadAndInstall()} disabled={downloading || !apkAvailable}>
              {downloading ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}
              {downloading ? "Preparing…" : "Update now"}
            </Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}
