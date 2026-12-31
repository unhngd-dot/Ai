/**
 * Classifies the GitHub "latest release" response for the update checker.
 *
 * GitHub answers 404 — not 401 or 403 — for private repositories when the
 * request is unauthenticated, so a private repo and a repo with no
 * published release look identical to the app: no update channel it can
 * see. That is a configuration state to report calmly, not an error.
 * 403/429 on the unauthenticated API means the shared-IP rate limit
 * (60 requests/hour) was hit.
 */
export type ReleaseCheckOutcome =
  | { kind: "release" }
  | { kind: "unavailable" }
  | { kind: "rate-limited" }
  | { kind: "failed"; status: number };

export function classifyReleaseResponse(status: number): ReleaseCheckOutcome {
  if (status >= 200 && status < 300) return { kind: "release" };
  if (status === 404) return { kind: "unavailable" };
  if (status === 403 || status === 429) return { kind: "rate-limited" };
  return { kind: "failed", status };
}

export const RELEASE_RATE_LIMITED_MESSAGE =
  "The update server is rate-limiting checks right now — try again in a little while.";
