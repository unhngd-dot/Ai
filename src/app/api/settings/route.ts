import { NextResponse } from "next/server";
import { db, appSettings } from "@/db";
import { eq } from "drizzle-orm";
import { ensureWorkspaceSeeded } from "@/lib/seed";
import { buildMaskedSettings, getRawAppSettings } from "@/lib/serverSettings";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    await ensureWorkspaceSeeded();
    const body = await req.json();

    const current = await getRawAppSettings();
    const nextKeys = { ...(current?.providerKeys ?? {}) };

    if (body.setApiKey && typeof body.setApiKey === "object") {
      const { providerId, apiKey } = body.setApiKey as { providerId: string; apiKey: string };
      if (providerId) {
        if (!apiKey || !apiKey.trim()) {
          delete nextKeys[providerId];
        } else {
          nextKeys[providerId] = apiKey.trim();
        }
      }
    }

    await db
      .update(appSettings)
      .set({
        displayName: typeof body.displayName === "string" ? body.displayName.slice(0, 60) : current?.displayName ?? "",
        theme: typeof body.theme === "string" ? body.theme : current?.theme ?? "doraemon-sky",
        providerId: typeof body.providerId === "string" ? body.providerId : current?.providerId ?? "gemini",
        modelId: typeof body.modelId === "string" ? body.modelId : current?.modelId ?? "gemini-2.5-flash",
        companionEnabled:
          typeof body.companionEnabled === "boolean" ? body.companionEnabled : current?.companionEnabled ?? true,
        customBaseUrl: typeof body.customBaseUrl === "string" ? body.customBaseUrl.trim() : current?.customBaseUrl ?? "",
        providerKeys: nextKeys,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, "default"));

    const settings = await buildMaskedSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("PATCH /api/settings failed:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
