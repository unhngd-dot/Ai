import { CapacitorHttp } from "@capacitor/core";

/** Socket-level failures on mobile that usually succeed when the request is sent again. */
const TRANSIENT_NETWORK_ERROR = /connection abort|connection reset|broken pipe|unexpected end|socket|timed? ?out|network/i;

export function isTransientNetworkError(message: string): boolean {
  return TRANSIENT_NETWORK_ERROR.test(message);
}

const NATIVE_POST_ATTEMPTS = 3;

function abortError(): Error {
  return new DOMException("The request was aborted.", "AbortError");
}

async function nativeAwareFetch(url: string, init?: RequestInit): Promise<Response> {
  if (!url.includes("nvidia.com")) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Request timed out after 35s (free model queue busy)")), 35000);
    if (init?.signal) {
      init.signal.addEventListener("abort", () => controller.abort(init.signal?.reason));
    }
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }
  const method = (init?.method || "GET").toUpperCase();
  const headers = (init?.headers || {}) as Record<string, string>;
  if (method === "GET") {
    const r = await CapacitorHttp.get({ url, headers, connectTimeout: 10000, readTimeout: 15000 });
    const body = typeof r.data === "string" ? r.data : JSON.stringify(r.data);
    return new Response(body, { status: r.status, headers: { "Content-Type": "application/json" } });
  }
  const rawBody = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  const isKimi = String(rawBody.model || "").includes("kimi");
  const isStudy = Boolean(rawBody.max_completion_tokens);
  const cleanBody: Record<string, unknown> = {
    model: rawBody.model,
    messages: rawBody.messages,
    stream: false,
    max_tokens: 4096,
    ...(isKimi && !isStudy ? { chat_template_kwargs: { thinking: false } } : {}),
  };
  const signal = init?.signal;
  if (signal?.aborted) throw abortError();

  let r: Awaited<ReturnType<typeof CapacitorHttp.post>> | null = null;
  for (let attempt = 1; ; attempt++) {
    try {
      r = await CapacitorHttp.post({
        url,
        headers,
        data: cleanBody,
        connectTimeout: 15000,
        readTimeout: 90000,
      });
      break;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (attempt >= NATIVE_POST_ATTEMPTS || !isTransientNetworkError(message) || signal?.aborted) throw e;
      // Brief pause, then send the same request again.
      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
      if (signal?.aborted) throw abortError();
    }
  }
  if (r.status < 200 || r.status >= 300) {
    const errBody = typeof r.data === "string" ? r.data : JSON.stringify(r.data);
    return new Response(errBody, { status: r.status, headers: { "Content-Type": "application/json" } });
  }
  const data = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
  const msg = data?.choices?.[0]?.message;
  const rawContent = msg?.content || msg?.reasoning_content || "(Empty reply)";
  const actualModel = data?.model || cleanBody.model || "unknown";
  const content = `${rawContent}\n\n_Model: ${actualModel}_`;
  const ssePayload = `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`;
  return new Response(ssePayload, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

import { getProvider, type ProviderDefinition } from "./providers";
import type { AttachmentItem, FetchedModelOption } from "./types";

export interface ClientChatTurn {
  role: "user" | "assistant";
  content: string;
  attachments?: AttachmentItem[];
}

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

export function isReasoningModelId(modelId: string): boolean {
  const bare = modelId.trim().toLowerCase().replace(/^[^/]+\//, "");
  if (bare.includes("chat-latest") || bare.startsWith("gpt-oss")) return false;
  return /^(o1|o3|o4|gpt-5)(\b|-)/.test(bare);
}

function formatProviderError(providerName: string, model: string, status: number, raw: string): string {
  let parsedMsg = raw;
  try {
    const j = JSON.parse(raw);
    parsedMsg = j?.error?.message || j?.message || j?.[0]?.error?.message || raw;
  } catch {
    // keep raw
  }
  const clean = String(parsedMsg || "").trim().slice(0, 260);
  const lower = clean.toLowerCase();

  if (status === 401 || status === 403) {
    return `${providerName} rejected the API key (${status}). Tap the model selector above to check or update your key.`;
  }
  if (status === 404) {
    return `Model "${model}" was not found on ${providerName} (404). Open the Model Picker and click "Fetch Models" to load the exact models enabled on your key.`;
  }
  if (status === 429) {
    return `${providerName} rate limit or quota reached (429). Wait a moment or switch to another model.${clean ? ` (${clean})` : ""}`;
  }
  if (status === 402) {
    return `${providerName} account has insufficient credits (402). Switch to a free-tier model (e.g. Gemini 2.5 Flash, Groq, or OpenRouter :free).`;
  }
  if (
    status === 0 ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("cors")
  ) {
    return `Could not reach ${providerName} (network or CORS). Check your internet connection, API key, and Base URL.`;
  }
  return `${providerName} error (${status}): ${clean || "Request failed"}`;
}

/**
 * Queries the AI provider's `/models` endpoint directly from the browser / Capacitor WebView.
 */
export async function fetchLiveProviderModels(opts: {
  providerId: string;
  apiKey: string;
  customBaseUrl?: string;
}): Promise<FetchedModelOption[]> {
  const provider = getProvider(opts.providerId);
  const activeKey = opts.apiKey.trim();

  if (provider.needsKey && !activeKey) {
    throw new Error(`Enter an API key for ${provider.name} first.`);
  }

  let models: FetchedModelOption[] = [];

  if (provider.engine === "gemini") {
    const url = `${provider.baseUrl.replace(/\/$/, "")}/models?pageSize=100`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        headers: { "x-goog-api-key": activeKey },
      });
    } catch (e) {
      throw new Error(formatProviderError(provider.name, "", 0, String(e)));
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        res.status === 400 || res.status === 401 || res.status === 403
          ? "Invalid Gemini API key. Double-check your key from Google AI Studio."
          : formatProviderError(provider.name, "", res.status, errText)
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
    let res: Response;
    try {
      res = await fetch("https://api.anthropic.com/v1/models?limit=100", {
        method: "GET",
        headers: {
          "x-api-key": activeKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
      });
    } catch (e) {
      throw new Error(formatProviderError(provider.name, "", 0, String(e)));
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        res.status === 401 || res.status === 403
          ? "Invalid Anthropic API key. Check your sk-ant-... key."
          : formatProviderError(provider.name, "", res.status, errText)
      );
    }
    const data = await res.json();
    const rawList = Array.isArray(data?.data) ? data.data : [];
    models = rawList.map((m: { id: string; display_name?: string }) => ({
      id: m.id,
      label: m.display_name ? `${m.display_name}` : m.id,
    }));
  } else {
    const base = (
      provider.id === "custom" ? opts.customBaseUrl?.trim() || provider.baseUrl : provider.baseUrl
    ).replace(/\/$/, "");
    if (!base) {
      throw new Error("Enter a valid Base URL first.");
    }
    const headers: Record<string, string> = {};
    if (activeKey) {
      headers.Authorization = `Bearer ${activeKey}`;
    }
    let res: Response;
    try {
      res = await nativeAwareFetch(`${base}/models`, { method: "GET", headers });
    } catch (e) {
      throw new Error(formatProviderError(provider.name, "", 0, String(e)));
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(formatProviderError(provider.name, "", res.status, errText));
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

  const seen = new Set<string>();
  const unique: FetchedModelOption[] = [];
  for (const m of models) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      unique.push(m);
    }
  }
  return unique.slice(0, 250);
}

async function* readSseFrames(res: Response, signal: AbortSignal): AsyncGenerator<string> {
  if (!res.body) throw new Error("Provider returned an empty stream.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      if (signal.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        yield payload;
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
  }
}

async function* streamOpenAiDirect(opts: {
  provider: ProviderDefinition;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ClientChatTurn[];
  signal: AbortSignal;
}): AsyncGenerator<string> {
  const isReasoning = isReasoningModelId(opts.model);

  const messagesPayload = [
    {
      role: isReasoning ? "developer" : "system",
      content: opts.systemPrompt,
    },
    ...opts.history.map((turn) => {
      const images = (turn.attachments ?? []).filter((a) => a.dataUrl?.startsWith("data:image/"));
      if (turn.role === "user" && images.length > 0) {
        return {
          role: "user",
          content: [
            ...(turn.content ? [{ type: "text", text: turn.content }] : []),
            ...images.map((img) => ({
              type: "image_url",
              image_url: { url: img.dataUrl! },
            })),
          ],
        };
      }
      return { role: turn.role, content: turn.content };
    }),
  ];

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (opts.apiKey) {
    headers.Authorization = `Bearer ${opts.apiKey}`;
  }

  let res: Response;
  try {
    res = await nativeAwareFetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers,
      signal: opts.signal,
      body: JSON.stringify({
        model: opts.model,
        stream: true,
        messages: messagesPayload,
        ...(isReasoning ? { max_completion_tokens: 4096 } : {}),
      }),
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new Error(`REAL ERROR [${opts.provider.name} / ${opts.model}]: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(formatProviderError(opts.provider.name, opts.model, res.status, errText));
  }

  for await (const payload of readSseFrames(res, opts.signal)) {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    const errObj = parsed?.error as { message?: string } | undefined;
    if (errObj?.message) {
      throw new Error(errObj.message);
    }
    const choices = parsed?.choices as Array<{ delta?: { content?: string } }> | undefined;
    const delta = choices?.[0]?.delta?.content;
    if (typeof delta === "string" && delta) {
      yield delta;
    }
  }
}

async function* streamAnthropicDirect(opts: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ClientChatTurn[];
  signal: AbortSignal;
}): AsyncGenerator<string> {
  const messagesPayload = opts.history.map((turn) => {
    const images = (turn.attachments ?? []).filter((a) => a.dataUrl?.startsWith("data:image/"));
    if (turn.role === "user" && images.length > 0) {
      return {
        role: "user",
        content: [
          ...images.map((img) => {
            const commaIdx = img.dataUrl!.indexOf(",");
            return {
              type: "image",
              source: {
                type: "base64",
                media_type: img.mime || "image/png",
                data: img.dataUrl!.slice(commaIdx + 1),
              },
            };
          }),
          ...(turn.content ? [{ type: "text", text: turn.content }] : []),
        ],
      };
    }
    return { role: turn.role, content: turn.content };
  });

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": opts.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      signal: opts.signal,
      body: JSON.stringify({
        model: opts.model,
        max_tokens: 4096,
        stream: true,
        system: opts.systemPrompt,
        messages: messagesPayload,
      }),
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new Error(formatProviderError("Anthropic", opts.model, 0, String(e)));
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(formatProviderError("Anthropic", opts.model, res.status, errText));
  }

  for await (const payload of readSseFrames(res, opts.signal)) {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    if (parsed?.type === "error") {
      const err = parsed.error as { message?: string } | undefined;
      throw new Error(err?.message || "Anthropic stream error");
    }
    if (parsed?.type === "content_block_delta") {
      const delta = parsed.delta as { text?: string } | undefined;
      if (typeof delta?.text === "string" && delta.text) {
        yield delta.text;
      }
    }
  }
}

async function* streamGeminiDirect(opts: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ClientChatTurn[];
  signal: AbortSignal;
}): AsyncGenerator<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    opts.model
  )}:streamGenerateContent?alt=sse`;

  const contents = opts.history.map((turn) => {
    const parts: Record<string, unknown>[] = [];
    if (turn.content) {
      parts.push({ text: turn.content });
    }
    for (const img of turn.attachments ?? []) {
      if (img.dataUrl?.startsWith("data:image/")) {
        const commaIdx = img.dataUrl.indexOf(",");
        parts.push({
          inlineData: {
            mimeType: img.mime || "image/png",
            data: img.dataUrl.slice(commaIdx + 1),
          },
        });
      }
    }
    return {
      role: turn.role === "assistant" ? "model" : "user",
      parts: parts.length > 0 ? parts : [{ text: " " }],
    };
  });

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": opts.apiKey,
      },
      signal: opts.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.systemPrompt }] },
        contents,
      }),
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new Error(formatProviderError("Google Gemini", opts.model, 0, String(e)));
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(formatProviderError("Google Gemini", opts.model, res.status, errText));
  }

  for await (const payload of readSseFrames(res, opts.signal)) {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    const candidates = parsed?.candidates as
      | Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
      | undefined;
    const parts = candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (typeof part?.text === "string" && part.text && !part.thought) {
          yield part.text;
        }
      }
    }
  }
}

/**
 * Streams a chat completion directly from the browser / Capacitor Android WebView.
 */
export async function streamDirectAiChat(opts: {
  providerId: string;
  modelId: string;
  apiKey: string;
  customBaseUrl?: string;
  systemPrompt: string;
  history: ClientChatTurn[];
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ fullText: string; ms: number; tokens: number }> {
  const provider = getProvider(opts.providerId);
  const activeKey = opts.apiKey.trim();

  if (provider.needsKey && !activeKey) {
    throw new Error(`Add an API key for ${provider.name} to chat with ${opts.modelId}.`);
  }

  const startedAt = performance.now();
  let fullText = "";

  const generator =
    provider.engine === "anthropic"
      ? streamAnthropicDirect({
          apiKey: activeKey,
          model: opts.modelId,
          systemPrompt: opts.systemPrompt,
          history: opts.history,
          signal: opts.signal,
        })
      : provider.engine === "gemini"
      ? streamGeminiDirect({
          apiKey: activeKey,
          model: opts.modelId,
          systemPrompt: opts.systemPrompt,
          history: opts.history,
          signal: opts.signal,
        })
      : streamOpenAiDirect({
          provider,
          baseUrl:
            provider.id === "custom"
              ? opts.customBaseUrl?.trim() || provider.baseUrl
              : provider.baseUrl,
          apiKey: activeKey,
          model: opts.modelId,
          systemPrompt: opts.systemPrompt,
          history: opts.history,
          signal: opts.signal,
        });

  for await (const chunk of generator) {
    fullText += chunk;
    opts.onDelta(chunk);
  }

  if (!fullText.trim() && !opts.signal.aborted) {
    throw new Error(
      `${provider.name} returned an empty response for "${opts.modelId}". Try selecting another model or clicking "Fetch Models".`
    );
  }

  const ms = Math.max(80, Math.round(performance.now() - startedAt));
  const tokens = Math.max(6, Math.round(fullText.length / 4));
  return { fullText, ms, tokens };
}
