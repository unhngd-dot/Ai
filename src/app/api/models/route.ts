import { NextResponse } from "next/server";
import { db, appSettings } from "@/db";
import { eq } from "drizzle-orm";
import { ensureWorkspaceSeeded } from "@/lib/seed";
import { getProvider } from "@/lib/providers";
import { buildMaskedSettings, getRawAppSettings } from "@/lib/serverSettings";
import type { FetchedModelOption } from "@/lib/types";

export const dynamic = "force-dynamic";

function isNonChatModelId(providerId: string, id: string): boolean {
  const lower = id.toLowerCase();
  if (
    /embedding|whisper|tts|dall-e|moderation|babbage|davinci|canary|transcribe|realtime|audio-preview|search-api|imagen|veo|aqa/.test(
      lower
    )
  ) {
    return true;
  }
  if (providerId === "openai" && /^(ft:|gpt-image)/.test(lower)) {
    return true;
  }
  return false;
}

export async function POST(req: Request) {
  try {
    await ensureWorkspaceSeeded();
    const body = await req.json();

    const providerId = typeof body.providerId === "string" ? body.providerId : "gemini";
    const provider = getProvider(providerId);
    const current = await getRawAppSettings();

    const typedKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const storedKey = current?.providerKeys?.[provider.id]?.trim() || "";
    const envKey = provider.envKey ? process.env[provider.envKey]?.trim() || "" : "";
    const activeKey = typedKey || storedKey || envKey;

    const customBaseUrl =
      typeof body.customBaseUrl === "string" && body.customBaseUrl.trim()
        ? body.customBaseUrl.trim()
        : current?.customBaseUrl?.trim() || provider.baseUrl;

    if (provider.needsKey && !activeKey) {
      return NextResponse.json(
        { error: `Enter an API key for ${provider.name} first.` },
        { status: 400 }
      );
    }

    let models: FetchedModelOption[] = [];

    if (provider.engine === "gemini") {
      const url = `${provider.baseUrl.replace(/\/$/, "")}/models?pageSize=100&key=${encodeURIComponent(activeKey)}`;
      const res = await fetch(url, { method: "GET" });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            error:
              res.status === 400 || res.status === 401 || res.status === 403
                ? "Invalid Gemini API key. Double-check your key from Google AI Studio."
                : `Gemini returned ${res.status}: ${errText.slice(0, 160)}`,
          },
          { status: 400 }
        );
      }
      const data = await res.json();
      const rawList = Array.isArray(data?.models) ? data.models : [];
      models = rawList
        .filter((m: { name?: string; supportedGenerationMethods?: string[] }) => {
          const id = String(m.name || "").replace(/^models\//, "");
          const supportsChat =
            !Array.isArray(m.supportedGenerationMethods) ||
            m.supportedGenerationMethods.includes("generateContent");
          return id && supportsChat && !isNonChatModelId("gemini", id);
        })
        .map((m: { name?: string; displayName?: string }) => {
          const id = String(m.name || "").replace(/^models\//, "");
          return {
            id,
            label: m.displayName ? `${m.displayName} (${id})` : id,
          };
        });
    } else if (provider.engine === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/models?limit=100", {
        method: "GET",
        headers: {
          "x-api-key": activeKey,
          "anthropic-version": "2023-06-01",
        },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            error:
              res.status === 401 || res.status === 403
                ? "Invalid Anthropic API key. Check your sk-ant-... key."
                : `Anthropic returned ${res.status}: ${errText.slice(0, 160)}`,
          },
          { status: 400 }
        );
      }
      const data = await res.json();
      const rawList = Array.isArray(data?.data) ? data.data : [];
      models = rawList.map((m: { id: string; display_name?: string }) => ({
        id: m.id,
        label: m.display_name ? `${m.display_name}` : m.id,
      }));
    } else {
      const base = (provider.id === "custom" ? customBaseUrl : provider.baseUrl).replace(/\/$/, "");
      if (!base) {
        return NextResponse.json({ error: "Enter a valid Base URL first." }, { status: 400 });
      }
      const headers: Record<string, string> = {};
      if (activeKey) {
        headers.Authorization = `Bearer ${activeKey}`;
      }
      const res = await fetch(`${base}/models`, { method: "GET", headers });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            error:
              res.status === 401 || res.status === 403
                ? `API key rejected by ${provider.name} (${res.status}).`
                : `${provider.name} returned ${res.status}: ${errText.slice(0, 160)}`,
          },
          { status: 400 }
        );
      }
      const data = await res.json();
      const rawList = Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.models)
        ? data.models
        : [];

      models = rawList
        .map((m: { id?: string; name?: string }) => {
          const id = String(m.id || m.name || "").trim();
          return { id, label: m.name && m.name !== id ? `${m.name}` : id };
        })
        .filter((m: FetchedModelOption) => m.id && !isNonChatModelId(provider.id, m.id));
    }

    // Deduplicate and sort cleanly while keeping flagship models near top
    const seen = new Set<string>();
    const uniqueModels: FetchedModelOption[] = [];
    for (const m of models) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        uniqueModels.push(m);
      }
    }

    // Persist fetched models (and optionally save API key + active selection)
    const nextFetched = {
      ...(current?.fetchedModels ?? {}),
      [provider.id]: uniqueModels.slice(0, 250),
    };
    const nextKeys = { ...(current?.providerKeys ?? {}) };
    if (body.saveKey && typedKey) {
      nextKeys[provider.id] = typedKey;
    }

    const chosenModel =
      typeof body.selectedModelId === "string" && body.selectedModelId.trim()
        ? body.selectedModelId.trim()
        : uniqueModels[0]?.id || provider.models[0]?.id || current?.modelId || "";

    await db
      .update(appSettings)
      .set({
        fetchedModels: nextFetched,
        providerKeys: nextKeys,
        ...(body.activateProvider
          ? {
              providerId: provider.id,
              modelId: chosenModel,
            }
          : {}),
        ...(provider.id === "custom" && customBaseUrl ? { customBaseUrl } : {}),
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, "default"));

    const settings = await buildMaskedSettings();
    return NextResponse.json({
      models: uniqueModels.slice(0, 250),
      count: uniqueModels.length,
      settings,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not fetch models";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
