import { db, studies, appSettings } from "@/db";
import { eq, inArray } from "drizzle-orm";
import { AI_PROVIDERS } from "./providers";

let seededPromise: Promise<void> | null = null;

function pickInitialProvider() {
  for (const p of AI_PROVIDERS) {
    if (p.envKey && process.env[p.envKey]?.trim()) {
      return { providerId: p.id, modelId: p.models[0].id };
    }
  }
  return { providerId: "gemini", modelId: "gemini-2.5-flash" };
}

export async function ensureWorkspaceSeeded(): Promise<void> {
  if (seededPromise) return seededPromise;
  seededPromise = (async () => {
    try {
      const initial = pickInitialProvider();
      const existingSettings = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.id, "default"))
        .limit(1);

      if (existingSettings.length === 0) {
        await db
          .insert(appSettings)
          .values({
            id: "default",
            displayName: "",
            theme: "doraemon-sky",
            providerId: initial.providerId,
            modelId: initial.modelId,
            companionEnabled: true,
            customBaseUrl: "",
            providerKeys: {},
            fetchedModels: {},
          })
          .onConflictDoNothing();
      } else if (existingSettings[0].providerId === "doraemon-builtin") {
        await db
          .update(appSettings)
          .set({
            providerId: initial.providerId,
            modelId: initial.modelId,
            updatedAt: new Date(),
          })
          .where(eq(appSettings.id, "default"));
      }

      // Remove legacy scripted non-AI sample studies if present
      await db
        .delete(studies)
        .where(inArray(studies.id, ["study_derivatives_intuition", "study_blue_sky_rayleigh"]));
    } catch (err) {
      seededPromise = null;
      console.error("Workspace init error:", err);
    }
  })();
  return seededPromise;
}
