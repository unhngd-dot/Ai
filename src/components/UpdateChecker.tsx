import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem, type ProgressStatus } from "@capacitor/filesystem";
import { FileOpener } from "@capacitor-community/file-opener";
import { Download, LoaderCircle, Sparkles } from "lucide-react";
import { Btn, Modal } from "./ui";
import { getCurrentAppVersionInfo, packageVersion } from "../lib/appVersion";
import { formatAppVersion, isNewerVersion } from "../lib/version";
import {
  classifyReleaseResponse,
  RELEASE_RATE_LIMITED_MESSAGE,
} from "../lib/releaseCheck";
import {
  isTrustedUpdateApkUrl,
  parseUpdateManifest,
  toAvailableUpdate,
  updateManifestUrl,
  type AvailableUpdate,
} from "../lib/updateManifest";
import { decodeBase64 } from "../lib/keyVault";

// Updates come from the public manifest channel (see updateManifest.ts):
// the source repo is private, so its GitHub releases are invisible to
// unauthenticated app builds.

interface UpdateContextValue {
  currentVersion: string;
  currentBuild: string;
  release: AvailableUpdate | null;
  checking: boolean;
  checked: boolean;
  downloading: boolean;
  progress: ProgressStatus | null;
  error: string;
  /** True when GitHub exposes no release to this unauthenticated build (e.g. private repo). */
  unavailable: boolean;
  checkForUpdates: () => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  dismiss: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

export function useUpdates() {
  const value = useContext(UpdateContext);
  if (!value) throw new Error("useUpdates outside UpdateProvider");
  return value;
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [currentVersion, setCurrentVersion] = useState(packageVersion);
  const [currentBuild, setCurrentBuild] = useState("");
  const [release, setRelease] = useState<AvailableUpdate | null>(null);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<ProgressStatus | null>(null);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const mounted = useRef(true);
  const checkingRef = useRef(false);

  const checkForUpdates = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    setError("");
    setUnavailable(false);

    try {
      const info = await getCurrentAppVersionInfo();
      if (!mounted.current) return;
      setCurrentVersion(info.version);
      setCurrentBuild(info.build);

      if (Capacitor.getPlatform() !== "android") {
        setRelease(null);
        setChecked(true);
        return;
      }

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 10_000);
      let response: Response;
      try {
        response = await fetch(updateManifestUrl(), {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timer);
      }
      const outcome = classifyReleaseResponse(response.status);
      if (outcome.kind === "unavailable") {
        // 404 from GitHub: this unauthenticated build cannot see any
        // release (private repo, or none published yet). Report it as an
        // unavailable update channel, not a scary HTTP error.
        if (!mounted.current) return;
        setUnavailable(true);
        setRelease(null);
        setChecked(true);
        return;
      }
      if (outcome.kind === "rate-limited") throw new Error(RELEASE_RATE_LIMITED_MESSAGE);
      if (outcome.kind === "failed") throw new Error(`Update server returned HTTP ${outcome.status}.`);

      const manifest = parseUpdateManifest(await response.json().catch(() => null));
      if (!mounted.current) return;
      if (!manifest) throw new Error("The update channel returned something unreadable.");
      let newer: boolean;
      try {
        newer = isNewerVersion(manifest.version, info.version);
      } catch {
        throw new Error("The update channel returned an unsupported version.");
      }
      setRelease(newer ? toAvailableUpdate(manifest) : null);
      setChecked(true);
    } catch (cause) {
      if (!mounted.current) return;
      console.error("Could not check for app updates.", cause);
      setError(cause instanceof Error ? cause.message : "Could not check for updates.");
    } finally {
      checkingRef.current = false;
      if (mounted.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void checkForUpdates();
    return () => {
      mounted.current = false;
    };
  }, [checkForUpdates]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkForUpdates();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [checkForUpdates]);

  const downloadAndInstall = useCallback(async () => {
    if (!release || downloading) return;
    setDownloading(true);
    setError("");
    setProgress(null);

    let progressListener: Awaited<ReturnType<typeof Filesystem.addListener>> | undefined;
    const safeTag = release.version.replace(/[^0-9A-Za-z.-]/g, "-");
    const apkPath = `doraemon-${safeTag}-${Date.now()}.apk`;

    try {
      if (!isTrustedUpdateApkUrl(release.apkUrl)) {
        throw new Error("The update download location is not trusted.");
      }
      const assetUrl = new URL(release.apkUrl);

      progressListener = await Filesystem.addListener("progress", setProgress);
      await Filesystem.downloadFile({
        url: assetUrl.toString(),
        path: apkPath,
        directory: Directory.Cache,
        progress: true,
      });

      if (release.sha256) {
        // Fail closed: only open the installer for a byte-exact download.
        // No encoding option: readFile returns the file as a base64 string.
        const { data } = await Filesystem.readFile({ path: apkPath, directory: Directory.Cache });
        const bytes = decodeBase64(data as string);
        const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
        const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
        if (hex !== release.sha256.toLowerCase()) {
          throw new Error("The downloaded update failed its integrity check and was not installed.");
        }
      }

      const { uri } = await Filesystem.getUri({ path: apkPath, directory: Directory.Cache });
      await FileOpener.open({
        filePath: uri,
        contentType: "application/vnd.android.package-archive",
        openWithDefault: true,
      });
    } catch (cause) {
      console.error("Could not download or open the app update.", cause);
      setError(cause instanceof Error ? cause.message : "The update could not be installed.");
      await Filesystem.deleteFile({ path: apkPath, directory: Directory.Cache }).catch(() => {});
    } finally {
      if (progressListener) {
        try {
          await progressListener.remove();
        } catch (cause) {
          console.error("Could not stop the update download progress listener.", cause);
        }
      }
      setDownloading(false);
      setProgress(null);
    }
  }, [downloading, release]);

  const dismiss = useCallback(() => {
    if (!downloading) setRelease(null);
  }, [downloading]);

  const value = useMemo<UpdateContextValue>(
    () => ({
      currentVersion,
      currentBuild,
      release,
      checking,
      checked,
      downloading,
      progress,
      error,
      unavailable,
      checkForUpdates,
      downloadAndInstall,
      dismiss,
    }),
    [
      currentVersion,
      currentBuild,
      release,
      checking,
      checked,
      downloading,
      progress,
      error,
      unavailable,
      checkForUpdates,
      downloadAndInstall,
      dismiss,
    ],
  );

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export default function UpdateChecker() {
  const {
    currentVersion,
    currentBuild,
    release,
    downloading,
    progress,
    error,
    downloadAndInstall,
    dismiss,
  } = useUpdates();

  const progressPercent =
    progress && progress.contentLength > 0 ? Math.min(100, Math.round((progress.bytes / progress.contentLength) * 100)) : null;

  return (
    <Modal open={release !== null} onClose={dismiss} title="A new Doraemon update is ready">
      {release && (
        <div className="thin overflow-y-auto px-5 py-4">
          <div className="mb-4 flex items-start gap-3 rounded-lg bg-paper2 p-3">
            <Sparkles size={18} className="mt-0.5 shrink-0 text-accent2" />
            <div className="min-w-0 flex-1 text-[13px] text-ink2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono">{formatAppVersion(currentVersion)}</span>
                <span className="text-ink3">→</span>
                <span className="font-mono font-semibold text-ink">{formatAppVersion(release.version)}</span>
              </div>
              {currentBuild && <p className="mt-1 font-mono text-[10.5px] text-ink3">Installed build {currentBuild}</p>}
            </div>
          </div>

          <h4 className="smallcaps mb-2 text-ink3">Release notes</h4>
          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border border-line bg-paper2 p-3 text-[12.5px] leading-relaxed text-ink2">
            {release.notes?.trim() || "This update includes improvements and fixes."}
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

          {error && <p role="alert" className="mt-3 text-[12px] leading-relaxed text-err">{error}</p>}

          <div className="mt-5 flex justify-end gap-2">
            <Btn variant="quiet" onClick={dismiss} disabled={downloading}>Not now</Btn>
            <Btn variant="ink" onClick={() => void downloadAndInstall()} disabled={downloading}>
              {downloading ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}
              {downloading ? "Preparing…" : "Update now"}
            </Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}
