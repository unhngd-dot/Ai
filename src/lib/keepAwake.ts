/**
 * Screen wake lock, best effort.
 *
 * A long answer takes tens of seconds; if the screen sleeps mid-stream the OS
 * may freeze the WebView and the reply stalls. Holding a wake lock keeps the
 * device awake while Doraemon is writing, and releases it the moment he stops.
 * Every browser that lacks the API simply ignores this.
 */

type Sentinel = { released: boolean; release: () => Promise<void> };

export interface WakeLockHandle {
  release: () => void;
}

let sentinel: Sentinel | null = null;
let releaseOnVisible: (() => void) | null = null;

export async function acquireWakeLock(): Promise<WakeLockHandle | null> {
  if (typeof navigator === "undefined" || typeof document === "undefined") return null;
  const api = (navigator as Navigator & {
    wakeLock?: { request: (type: "screen") => Promise<Sentinel> };
  }).wakeLock;
  if (!api?.request) return null;

  try {
    sentinel = await api.request("screen");
    // Wake locks are dropped whenever the page is hidden; take it back on return.
    const reacquire = async () => {
      if (document.visibilityState !== "visible" || !releaseOnVisible) return;
      try {
        sentinel = await api.request("screen");
      } catch {
        /* ignore */
      }
    };
    releaseOnVisible = () => {
      void reacquire();
    };
    document.addEventListener("visibilitychange", releaseOnVisible);
  } catch {
    return null;
  }

  const release = () => {
    if (releaseOnVisible) {
      document.removeEventListener("visibilitychange", releaseOnVisible);
      releaseOnVisible = null;
    }
    const current = sentinel;
    sentinel = null;
    if (current && !current.released) void current.release().catch(() => {});
  };

  return { release };
}
