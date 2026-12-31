import { isReasoningModel } from "./modelReasoning";
import { providerById } from "./providers";
import type { Attachment, ChatMessage, ProviderDef, Session } from "./types";

export interface StreamArgs {
  providerId: string;
  model: string;
  systemPrompt: string;
  messages: ChatMessage[];
  temperature: number;
  topP: number;
  maxTokens: number;
  stream: boolean;
  keys: Record<string, string>;
  customBaseUrl: string;
  session: Session;
  signal: AbortSignal;
  onDelta: (c: string) => void;
  onFirstToken?: () => void;
}

export interface StreamResult {
  text: string;
  ms: number;
  tokens: number;
  request: { url: string; body: unknown };
}

const est = (s: string) => Math.max(1, Math.round(s.length / 3.8));
const raw = (u: string) => u.slice(u.indexOf(",") + 1);
const trim = (s: string) => s.replace(/\/+$/, "");
const isReasoning = isReasoningModel;

export class ApiError extends Error {
  status: number;
  constructor(m: string, s = 0) {
    super(m);
    this.status = s;
  }
}

function friendly(status: number, rawText: string) {
  const r = rawText.toLowerCase();
  if (status === 401 || status === 403) return `The key was rejected (${status}). Check it is complete, active, and has credit.`;
  if (status === 404) return `Not found (404). That model id probably doesn't exist for your key. Try the Models button in the API panel.`;
  if (status === 429) return "Rate limited (429). You've hit a quota or a per-minute cap. Wait a moment or switch model.";
  if (status === 402) return "Payment required (402) — the account is out of credit.";
  if (status >= 500) return `The provider had an internal error (${status}). Usually temporary — try again.`;
  if (r.includes("cors") || r.includes("failed to fetch") || r.includes("networkerror"))
    return "Blocked by the browser (CORS or network). Most major providers allow browser calls; localhost servers usually need CORS switched on. Check the key, the URL, and that the server is running.";
  return rawText || `Request failed (${status || "network"})`;
}

async function readErr(res: Response) {
  let t = "";
  try {
    t = await res.text();
    try {
      const j = JSON.parse(t);
      return j?.error?.message ?? j?.message ?? j?.[0]?.error?.message ?? t.slice(0, 400);
    } catch {
      /* plain text */
    }
  } catch {
    /* ignore */
  }
  return t.slice(0, 400) || `HTTP ${res.status}`;
}

/** Reads a text/event-stream and yields each `data:` payload. */
async function* sse(res: Response, signal: AbortSignal) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    while (true) {
      if (signal.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const chunks = buf.split(/\r?\n\r?\n/);
      buf = chunks.pop() ?? "";
      for (const c of chunks) {
        for (const line of c.split(/\r?\n/)) {
          const t = line.trim();
          if (!t.startsWith("data:")) continue;
          const p = t.slice(5).trim();
          if (!p || p === "[DONE]") continue;
          try {
            yield JSON.parse(p);
          } catch {
            /* partial */
          }
        }
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* ignore */
    }
  }
}

/* ---------------- OpenAI-shaped ---------------- */
function openAiUrl(a: StreamArgs, p: ProviderDef) {
  const base = p.id === "custom" ? trim(a.customBaseUrl || p.baseUrl) : p.baseUrl;
  if (!base) throw new ApiError("Add your endpoint's base URL in the API panel first.");
  return `${trim(base)}/chat/completions`;
}

function openAiBody(a: StreamArgs, p: ProviderDef) {
  const msgs: any[] = [];
  if (a.systemPrompt.trim()) msgs.push({ role: "system", content: a.systemPrompt.trim() });
  for (const m of a.messages) {
    if (m.role === "system") continue;
    if (m.attachments?.length && p.supportsImages) {
      msgs.push({
        role: m.role,
        content: [
          { type: "text", text: m.content || "What is in this image?" },
          ...m.attachments.map((at) => ({ type: "image_url", image_url: { url: at.dataUrl } })),
        ],
      });
    } else msgs.push({ role: m.role, content: m.content });
  }
  const body: any = { model: a.model, messages: msgs, stream: a.stream };
  if (a.maxTokens > 0) {
    if (isReasoning(a.model)) body.max_completion_tokens = a.maxTokens;
    else body.max_tokens = a.maxTokens;
  }
  if (!isReasoning(a.model)) {
    body.temperature = a.temperature;
    body.top_p = a.topP;
  }
  return body;
}

/* ---------------- Anthropic ---------------- */
function anthropicBody(a: StreamArgs) {
  const msgs: any[] = [];
  for (const m of a.messages) {
    if (m.role === "system") continue;
    if (m.attachments?.length) {
      msgs.push({
        role: m.role,
        content: [
          ...m.attachments.map((at) => ({
            type: "image",
            source: { type: "base64", media_type: at.mime, data: raw(at.dataUrl) },
          })),
          { type: "text", text: m.content || "What is in this image?" },
        ],
      });
    } else msgs.push({ role: m.role, content: m.content });
  }
  return {
    model: a.model,
    max_tokens: a.maxTokens > 0 ? a.maxTokens : 8192,
    system: a.systemPrompt.trim() || undefined,
    messages: msgs,
    temperature: a.temperature,
    top_p: a.topP,
    stream: a.stream,
  };
}

/* ---------------- Gemini ---------------- */
function geminiBody(a: StreamArgs) {
  const contents = a.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [
        ...(m.content ? [{ text: m.content }] : []),
        ...(m.attachments ?? []).map((at: Attachment) => ({
          inlineData: { mimeType: at.mime, data: raw(at.dataUrl) },
        })),
      ],
    }));
  return {
    contents,
    systemInstruction: a.systemPrompt.trim() ? { parts: [{ text: a.systemPrompt.trim() }] } : undefined,
    generationConfig: {
      temperature: a.temperature,
      topP: a.topP,
      maxOutputTokens: a.maxTokens > 0 ? a.maxTokens : 8192,
    },
  };
}

/* ---------------- entry point ---------------- */
export async function streamChat(a: StreamArgs): Promise<StreamResult> {
  const p = providerById(a.providerId);
  const t0 = performance.now();
  let first = true;
  let out = "";

  let url: string;
  let body: unknown;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const key = (a.keys[a.providerId] ?? "").trim();

  if (p.engine === "anthropic") {
    url = `${trim(p.baseUrl)}/messages`;
    body = anthropicBody(a);
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (p.engine === "gemini") {
    url = `${trim(p.baseUrl)}/models/${encodeURIComponent(a.model)}:streamGenerateContent?alt=sse`;
    body = geminiBody(a);
    headers["x-goog-api-key"] = key;
  } else {
    url = openAiUrl(a, p);
    body = openAiBody(a, p);
    if (key) headers["Authorization"] = `Bearer ${key}`;
  }

  if (p.needsKey && !key) throw new ApiError(`No key saved for ${p.name}. Add one in the API panel.`);

  const req = { url, body };
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: a.signal });
  } catch (e: any) {
    if (e?.name === "AbortError") throw e;
    throw new ApiError(friendly(0, String(e?.message ?? e)));
  }
  if (!res.ok) throw new ApiError(friendly(res.status, await readErr(res)));

  if (!a.stream) {
    const j = await res.json().catch(() => null);
    if (!j) throw new ApiError("The provider returned an unreadable response.");
    const text =
      p.engine === "anthropic"
        ? (j.content ?? []).map((c: any) => c.text ?? "").join("")
        : p.engine === "gemini"
          ? (j.candidates?.[0]?.content?.parts ?? []).map((x: any) => x.text ?? "").join("")
          : (j.choices?.[0]?.message?.content ?? "");
    a.onFirstToken?.();
    a.onDelta(text);
    out = text;
    return { text: out, ms: performance.now() - t0, tokens: est(out), request: req };
  }

  if (!res.body) throw new ApiError("The provider returned an empty response stream.");

  for await (const ev of sse(res, a.signal)) {
    let chunk = "";
    if (p.engine === "anthropic") {
      if (ev.type === "content_block_delta") chunk = ev.delta?.text ?? "";
      else if (ev.type === "error") throw new ApiError(ev.error?.message ?? "stream error");
    } else if (p.engine === "gemini") {
      chunk = (ev.candidates?.[0]?.content?.parts ?? []).map((x: any) => x.text ?? "").join("");
    } else {
      const d = ev.choices?.[0]?.delta;
      chunk = typeof d?.content === "string" ? d.content : "";
    }
    if (!chunk) continue;
    if (first) {
      first = false;
      a.onFirstToken?.();
    }
    out += chunk;
    a.onDelta(chunk);
  }

  if (!out.trim() && !a.signal.aborted)
    throw new ApiError("The provider returned nothing. Usually the model id is wrong or your key lacks access to it.");

  return { text: out, ms: performance.now() - t0, tokens: est(out), request: req };
}

/* ---------------- helpers ---------------- */
export async function listModels(p: ProviderDef, key: string, customBaseUrl: string): Promise<string[]> {
  const base = p.id === "custom" ? trim(customBaseUrl || p.baseUrl) : p.baseUrl;
  if (!base) throw new ApiError("Set a base URL first.");
  const h: Record<string, string> = {};
  if (p.engine === "gemini") {
    if (key) h["x-goog-api-key"] = key;
  } else if (p.engine === "anthropic") {
    h["x-api-key"] = key;
    h["anthropic-version"] = "2023-06-01";
    h["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (key) h["Authorization"] = `Bearer ${key}`;
  let res: Response;
  try {
    res = await fetch(`${base}/models`, { headers: h });
  } catch (e: any) {
    throw new ApiError(friendly(0, String(e?.message ?? e)));
  }
  if (!res.ok) throw new ApiError(friendly(res.status, await readErr(res)));
  const j = await res.json().catch(() => null);
  if (!j) throw new ApiError("The provider returned an unreadable model list.");
  if (p.engine === "gemini")
    return (j.models ?? [])
      .map((m: any) => String(m.name).replace(/^models\//, ""))
      .filter((n: string) => /gemini/.test(n) && !/embedding|aqa|image|tts|veo/.test(n));
  return (j.data ?? j.models ?? []).map((m: any) => m.id ?? m.name).filter(Boolean).sort();
}

export async function testConnection(
  p: ProviderDef,
  key: string,
  model: string,
  customBaseUrl: string,
): Promise<number> {
  const t0 = performance.now();
  const a: StreamArgs = {
    providerId: p.id,
    model,
    systemPrompt: "Reply with the single word: ready.",
    messages: [{ id: "t", role: "user", content: "ping", createdAt: Date.now() }],
    temperature: 0,
    topP: 1,
    maxTokens: 24,
    stream: false,
    keys: { [p.id]: key },
    customBaseUrl,
    session: {} as Session,
    signal: new AbortController().signal,
    onDelta: () => {},
  };
  await streamChat(a);
  return performance.now() - t0;
}

export interface GeneratedVisual {
  kind: "raster" | "svg";
  dataUrl: string;
  svg?: string;
  model?: string;
}

/** Browser-side image/illustration generation for standalone mode (no backend). */
export async function generateImageDirect(args: {
  providerId: string;
  model: string;
  keys: Record<string, string>;
  customBaseUrl: string;
  prompt: string;
}): Promise<GeneratedVisual> {
  const cleanPrompt = args.prompt.trim();
  if (!cleanPrompt) throw new Error("Describe what you want drawn.");
  const styled = `Clear university textbook educational diagram / illustration on a clean warm ivory background (#fbf7ee) with crisp labels: ${cleanPrompt}`;

  // Prefer explicit provider if it has a key, otherwise scan keys for OpenAI / Gemini / OpenRouter / Anthropic
  let pid = args.providerId;
  let key = (args.keys[pid] || "").trim();
  if (!key && providerById(pid).needsKey) {
    for (const c of ["openai", "gemini", "openrouter", "anthropic", "deepseek", "groq"]) {
      if (args.keys[c]?.trim()) {
        pid = c;
        key = args.keys[c].trim();
        break;
      }
    }
  }

  const openAiBase =
    pid === "custom" ? trim(args.customBaseUrl || providerById("custom").baseUrl) : trim(providerById(pid).baseUrl);
  if ((pid === "openai" || pid === "custom") && openAiBase && (key || pid === "custom")) {
    for (const imgModel of ["gpt-image-2.5-sunburst", "gpt-image-1", "dall-e-3"]) {
      const body =
        imgModel === "dall-e-3"
          ? { model: imgModel, prompt: styled, n: 1, size: "1024x1024", response_format: "b64_json" }
          : { model: imgModel, prompt: styled, n: 1, size: "1536x1024", output_format: "png" };
      const res = await fetch(`${openAiBase}/images/generations`, {
        method: "POST",
        headers: key
          ? { "Content-Type": "application/json", Authorization: `Bearer ${key}` }
          : { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 400) continue;
        throw new ApiError(friendly(res.status, await readErr(res)));
      }
      const j = await res.json();
      const b64 = j?.data?.[0]?.b64_json;
      if (b64) return { kind: "raster", dataUrl: `data:image/png;base64,${b64}`, model: imgModel };
      if (j?.data?.[0]?.url) return { kind: "raster", dataUrl: j.data[0].url, model: imgModel };
    }
  }

  if (pid === "gemini" && key) {
    for (const imgModel of ["gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-2.5-flash-image"]) {
      const res = await fetch(
        `${trim(providerById("gemini").baseUrl)}/models/${encodeURIComponent(imgModel)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ parts: [{ text: styled }] }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
          }),
        },
      );
      if (!res.ok) {
        if (res.status === 404 || res.status === 400) continue;
        throw new ApiError(friendly(res.status, await readErr(res)));
      }
      const j = await res.json();
      const part = (j?.candidates?.[0]?.content?.parts ?? []).find((pt: any) => pt.inlineData?.data);
      if (part) {
        return {
          kind: "raster",
          dataUrl: `data:${part.inlineData.mimeType || "image/png"};base64,${part.inlineData.data}`,
          model: imgModel,
        };
      }
    }
  }

  // Fallback for text-only providers (Anthropic, DeepSeek, Groq, Ollama, etc.): ask the LLM for a crisp SVG diagram
  const prov = providerById(pid);
  if (!prov.needsKey || key) {
    let rawOut = "";
    await streamChat({
      providerId: pid,
      model: pid === args.providerId ? args.model : prov.models[0].id,
      systemPrompt:
        'Return ONLY a clean, valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 380"> line diagram in drafting style: no background rectangle, no colour fills, all line work stroke="currentColor" fill="none" stroke-width="1.4", hidden edges dashed (stroke-dasharray="5 4"), labels <text font-size="13" fill="currentColor"> placed beside the geometry with zero overlapping text. Wrap the single most important element in <g class="hl">. Never hard-code colours.',
      messages: [{ id: "svg", role: "user", content: `Create a labelled educational diagram for: ${cleanPrompt}`, createdAt: Date.now() }],
      temperature: 0.3,
      topP: 1,
      maxTokens: 4096,
      stream: false,
      keys: args.keys,
      customBaseUrl: args.customBaseUrl,
        session: {} as Session,
      signal: new AbortController().signal,
      onDelta: (c) => {
        rawOut += c;
      },
    });
    const m = /<svg[\s\S]*?<\/svg>/i.exec(rawOut);
    if (m) {
      const svg = m[0]
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
        .replace(/<(iframe|object|embed|link|meta)[\s\S]*?(?:<\/\1>)?/gi, "")
        .replace(/\s(?:xlink:)?href\s*=\s*(["'])\s*(?:javascript|data:text\/html)[^"']*\1/gi, "")
        .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/javascript:/gi, "");
      return {
        kind: "svg",
        svg,
        dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
        model: prov.name,
      };
    }
  }

  throw new ApiError(`Add a valid API key for ${prov.name} in Margin → API to generate illustrations.`);
}

export function toCurl(request: { url: string; body: unknown }, providerId: string): string {
  const p = providerById(providerId);
  const l = [`curl ${request.url} \\`, `  -H "Content-Type: application/json" \\`];
  if (p.engine === "anthropic") {
    l.push(`  -H "x-api-key: $KEY" \\`, `  -H "anthropic-version: 2023-06-01" \\`, `  -H "anthropic-dangerous-direct-browser-access: true" \\`);
  } else if (p.engine === "gemini") {
    l.push(`  -H "x-goog-api-key: $KEY" \\`);
  } else if (p.id !== "ollama") {
    l.push(`  -H "Authorization: Bearer $KEY" \\`);
  }
  l.push(`  -d '${JSON.stringify(request.body)}'`);
  return l.join("\n");
}
