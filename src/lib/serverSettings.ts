import { db, appSettings } from "@/db";
import { eq } from "drizzle-orm";
import { AI_PROVIDERS, getProvider } from "@/lib/providers";
import type { ThemeId, WorkspaceSettings } from "@/lib/types";

function maskKey(k?: string): string | undefined {
  if (!k || k.trim().length < 6) return undefined;
  const clean = k.trim();
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

export async function getRawAppSettings() {
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, "default"))
    .limit(1);
  return rows[0] ?? null;
}

export async function buildMaskedSettings(): Promise<WorkspaceSettings> {
  const row = await getRawAppSettings();
  const storedKeys = row?.providerKeys ?? {};

  const configuredProviders: Record<string, { hasKey: boolean; masked?: string; fromEnv?: boolean }> = {};
  for (const p of AI_PROVIDERS) {
    if (!p.needsKey) {
      const dbVal = storedKeys[p.id];
      configuredProviders[p.id] = {
        hasKey: true,
        masked: dbVal ? maskKey(dbVal) : undefined,
      };
      continue;
    }
    const envVal = p.envKey ? process.env[p.envKey] : undefined;
    const dbVal = storedKeys[p.id];
    if (dbVal?.trim()) {
      configuredProviders[p.id] = { hasKey: true, masked: maskKey(dbVal), fromEnv: false };
    } else if (envVal?.trim()) {
      configuredProviders[p.id] = { hasKey: true, masked: maskKey(envVal), fromEnv: true };
    } else {
      configuredProviders[p.id] = { hasKey: false };
    }
  }

  const provider = getProvider(row?.providerId);

  return {
    displayName: row?.displayName ?? "",
    theme: (row?.theme ?? "doraemon-sky") as ThemeId,
    providerId: provider.id,
    modelId: row?.modelId || provider.models[0].id,
    companionEnabled: row?.companionEnabled ?? true,
    customBaseUrl: row?.customBaseUrl ?? "",
    configuredProviders,
    fetchedModels: row?.fetchedModels ?? {},
  };
}
