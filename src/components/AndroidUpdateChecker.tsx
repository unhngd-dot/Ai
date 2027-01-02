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
import { Download, Loader2, Sparkles, X } from "lucide-react";
import { getCurrentAppVersionInfo, packageVersion } from "@/lib/appVersion";
import { formatAppVersion, isNewerVersion } from "@/lib/version";
import {
  classifyReleaseResponse,
  RELEASE_RATE_LIMITED_MESSAGE,
} from "@/lib/releaseCheck";
import {
  isTrustedUpdateApkUrl,
  parseUpdateManifest,
  toAvailableUpdate,
  updateManifestUrl,
  type AvailableUpdate,
} from "@/lib/updateManifest";
import { decodeBase64 } from "@/lib/keyVault";

interface UpdateContextValue {
  currentVersion: string;
  currentBuild: string;
  isAndroid: boolean;
  release: AvailableUpdate | null;
  checking: boolean;
  checked: boolean;
  downloading: boolean;
  progress: ProgressStatus | null;
  error: string;
  unavailable: boolean;
  checkForUpdates: () => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  dismiss: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

export function useAppUpdates() {
  const value = useContext(UpdateContext);
  if (!value) throw new Error("useAppUpdates must be used inside UpdateProvider");
  return value;
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const isAndroid = Capacitor.getPlatform() === "android";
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
      if (!manifest) throw new Error("The update channel returned an unreadable manifest.");

      let newer = false;
      try {
        newer = isNewerVersion(manifest.version, info.version);
      } catch {
        throw new Error("The update channel returned an unsupported version.");
      }

      setRelease(newer ? toAvailableUpdate(manifest) : null);
      setChecked(true);
    } catch (cause) {
      if (!mounted.current) return;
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
    if (!isAndroid) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkForUpdates();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [checkForUpdates, isAndroid]);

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
        const { data } = await Filesystem.readFile({ path: apkPath, directory: Directory.Cache });
        const bytes = decodeBase64(data as string);
        const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
        const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
        if (hex !== release.sha256.toLowerCase()) {
          throw new Error("The downloaded update failed its SHA-256 check and was not installed.");
        }
      }

      const { uri } = await Filesystem.getUri({ path: apkPath, directory: Directory.Cache });
      await FileOpener.open({
        filePath: uri,
        contentType: "application/vnd.android.package-archive",
        openWithDefault: true,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The update could not be installed.");
      await Filesystem.deleteFile({ path: apkPath, directory: Directory.Cache }).catch(() => {});
    } finally {
      if (progressListener) {
        await progressListener.remove().catch(() => {});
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
      isAndroid,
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
      isAndroid,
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
    ]
  );

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function AndroidUpdateModal() {
  const {
    currentVersion,
    currentBuild,
    release,
    downloading,
    progress,
    error,
    downloadAndInstall,
    dismiss,
  } = useAppUpdates();

  if (!release) return null;

  const progressPercent =
    progress && progress.contentLength > 0
      ? Math.min(100, Math.round((progress.bytes / progress.contentLength) * 100))
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        paddingTop: "max(1rem, calc(var(--safe-top) + 0.5rem))",
        paddingBottom: "max(1rem, calc(var(--safe-bottom) + 0.5rem))",
        paddingLeft: "max(1rem, calc(var(--safe-left) + 0.5rem))",
        paddingRight: "max(1rem, calc(var(--safe-right) + 0.5rem))",
      }}
    >
      <div onClick={dismiss} className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="New Doraemon update ready"
        className="ui-panel relative z-10 w-full max-w-md overflow-hidden rounded-[14px] border p-5 shadow-[var(--shadow-float)]"
        style={{
          background: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={17} style={{ color: "var(--bell-text)" }} />
            <h3 className="text-[15px] font-bold">New Doraemon Update Ready</h3>
          </div>
          <button
            type="button"
            onClick={dismiss}
            disabled={downloading}
            className="rounded-lg p-1 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="mt-3 rounded-2xl border px-3.5 py-2.5 text-[12.5px]"
          style={{
            background: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 font-mono">
            <span style={{ color: "var(--text-muted)" }}>{formatAppVersion(currentVersion)}</span>
            <span style={{ color: "var(--text-muted)" }}>→</span>
            <span className="font-bold" style={{ color: "var(--accent-text)" }}>
              {formatAppVersion(release.version)}
            </span>
          </div>
          {currentBuild && (
            <p className="mt-0.5 font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
              Installed build {currentBuild}
            </p>
          )}
        </div>

        <div
          className="mt-3 max-h-44 overflow-y-auto rounded-2xl border p-3 text-[12.5px] leading-relaxed whitespace-pre-wrap"
          style={{
            background: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {release.notes?.trim() || "Includes the latest Doraemon improvements and fixes."}
        </div>

        {downloading && (
          <div className="mt-3.5" aria-live="polite">
            <div className="mb-1 flex justify-between font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
              <span>Downloading APK…</span>
              <span>{progressPercent === null ? "" : `${progressPercent}%`}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full" style={{ background: "var(--border-subtle)" }}>
              <div
                className={progressPercent === null ? "h-full w-1/3 animate-pulse rounded-full" : "h-full rounded-full transition-[width]"}
                style={{
                  background: "var(--dora-blue)",
                  ...(progressPercent === null ? {} : { width: `${progressPercent}%` }),
                }}
              />
            </div>
          </div>
        )}

        {error && <p className="mt-3 text-[12px] text-red-500">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={dismiss}
            disabled={downloading}
            className="rounded-xl px-3.5 py-2 text-[12.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            Not now
          </button>
          <button
            type="button"
            onClick={() => void downloadAndInstall()}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold disabled:opacity-50"
            style={{ background: "var(--primary-button-bg)", color: "var(--primary-button-text)" }}
          >
            {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            <span>{downloading ? "Installing…" : "Update now"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
