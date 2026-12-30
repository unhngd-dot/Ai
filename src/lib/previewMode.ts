/** Preview routes are explicit and never change a normal app launch. */
export function previewMode(search: string): "studio" | "app" | null {
  const mode = new URLSearchParams(search).get("demo");
  if (mode === "doraemon") return "studio";
  if (mode === "doraemon-app") return "app";
  return null;
}

export const IS_DORAEMON_APP_PREVIEW =
  typeof window !== "undefined" && previewMode(window.location.search) === "app";
