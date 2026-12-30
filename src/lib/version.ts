export interface ParsedVersion {
  numbers: number[];
  prerelease: string[] | null;
}

/** Accept public tags and both legacy Miko and Doraemon display labels. */
export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^(?:miko|doraemon)-v/i, "").replace(/^v/i, "");
}

export function formatAppVersion(raw: string): string {
  const version = normalizeVersion(raw);
  return version ? `doraemon-v${version}` : "";
}

export function parseVersion(raw: string): ParsedVersion {
  const match = normalizeVersion(raw).match(
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/,
  );
  if (!match) throw new Error(`Unsupported app version: ${raw}`);

  return {
    numbers: match.slice(1, 4).map(Number),
    prerelease: match[4]?.split(".") ?? null,
  };
}

export function isNewerVersion(candidate: string, current: string): boolean {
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
