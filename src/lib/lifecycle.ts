import { Capacitor } from "@capacitor/core";

/**
 * "The app is in front of me again" — one callback, wired for both worlds.
 *
 * A browser tab and an Android WebView report this differently: the web fires
 * `visibilitychange`, Capacitor fires `appStateChange` (and the WebView can be
 * paused so the DOM event never arrives). Both paths funnel into the same
 * handler so the answer on screen is refreshed the moment the user returns.
 */
export function onAppForeground(callback: () => void): () => void {
  if (typeof document === "undefined") return () => {};

  const onVisibility = () => {
    if (document.visibilityState === "visible") callback();
  };
  document.addEventListener("visibilitychange", onVisibility);

  let removeNative: (() => void) | null = null;
  let cancelled = false;

  if (Capacitor.isNativePlatform()) {
    void import("@capacitor/app")
      .then(({ App }) =>
        App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) callback();
        })
      )
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
          return;
        }
        removeNative = () => {
          void handle.remove();
        };
      })
      .catch(() => {
        /* plugin missing: the DOM event still covers us */
      });
  }

  return () => {
    cancelled = true;
    document.removeEventListener("visibilitychange", onVisibility);
    removeNative?.();
  };
}
