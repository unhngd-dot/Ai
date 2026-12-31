export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const providers = {
  openai: { engine: "openai", baseUrl: "https://api.openai.com/v1", env: "OPENAI_API_KEY", images: true },
  anthropic: { engine: "anthropic", baseUrl: "https://api.anthropic.com/v1", env: "ANTHROPIC_API_KEY", images: true },
  gemini: { engine: "gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", env: "GEMINI_API_KEY", images: true },
  groq: { engine: "openai", baseUrl: "https://api.groq.com/openai/v1", env: "GROQ_API_KEY", images: false },
  openrouter: { engine: "openai", baseUrl: "https://openrouter.ai/api/v1", env: "OPENROUTER_API_KEY", images: true },
  deepseek: { engine: "openai", baseUrl: "https://api.deepseek.com/v1", env: "DEEPSEEK_API_KEY", images: false },
  mistral: { engine: "openai", baseUrl: "https://api.mistral.ai/v1", env: "MISTRAL_API_KEY", images: false },
  ollama: { engine: "openai", baseUrl: "http://localhost:11434/v1", env: null, images: false },
  custom: { engine: "openai", baseUrl: "", env: null, images: false },
};

export function providerById(id) {
  return providers[id] || providers.openai;
}

export function providerIds() {
  return Object.keys(providers);
}

export function configuredProviderIds() {
  return providerIds().filter((id) => {
    const provider = providers[id];
    return Boolean(provider.env && process.env[provider.env]?.trim());
  });
}

export function environmentKey(providerId) {
  const provider = providerById(providerId);
  return provider.env ? process.env[provider.env]?.trim() || "" : "";
}

function cleanBase(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function validateBase(value) {
  const base = cleanBase(value);
  if (!base) throw new ProviderError("Add the provider endpoint URL first.", 400);
  let parsed;
  try {
    parsed = new URL(base);
  } catch {
    throw new ProviderError("The provider endpoint is not a valid URL.", 400);
  }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new ProviderError("Only HTTP(S) provider endpoints are supported.", 400);
  return base;
}

/**
 * Detects OpenAI-style reasoning models (reject temperature/top_p, expect
 * max_completion_tokens). Handles vendor-prefixed ids ("openai/gpt-5.2")
 * and excludes chat/gpt-oss variants that accept sampling parameters.
 * Keep in sync with isReasoningModel() in src/lib/modelReasoning.ts.
 */
export function reasoningModel(model) {
  const bare = String(model || "").trim().toLowerCase().split("/").pop() || "";
  if (!bare) return false;
  if (/^gpt-oss(?:\b|-)/.test(bare)) return false;
  if (/^gpt-\d+-chat(?:\b|-)/.test(bare)) return false;
  if (/^o\d/.test(bare)) return true;
  if (/^gpt-[5-9](?:\.|-|$)/.test(bare)) return true;
  return false;
}

function messageContent(message, provider) {
  const attachments = Array.isArray(message.attachments) ? message.attachments : [];
  const text = String(message.content || "");
  if (!attachments.length) return text;
  if (provider.engine === "gemini") {
    return [
      ...(text ? [{ text }] : []),
      ...attachments.map((attachment) => ({
        inlineData: {
          mimeType: attachment.mime || "image/png",
          data: String(attachment.dataUrl || "").split(",").pop() || "",
        },
      })),
    ];
  }
  if (provider.engine === "anthropic") {
    return [
      ...attachments.map((attachment) => ({
        type: "image",
        source: {
          type: "base64",
          media_type: attachment.mime || "image/png",
          data: String(attachment.dataUrl || "").split(",").pop() || "",
        },
      })),
      { type: "text", text: text || "What is in this image?" },
    ];
  }
  if (provider.images) {
    return [
      { type: "text", text: text || "What is in this image?" },
      ...attachments.map((attachment) => ({
        type: "image_url",
        image_url: { url: attachment.dataUrl },
      })),
    ];
  }
  return text || "Please describe the attached image.";
}

function providerMessages(messages, systemPrompt, provider) {
  const result = [];
  if (systemPrompt?.trim()) {
    if (provider.engine === "gemini") result.push({ role: "system", content: systemPrompt.trim() });
    else result.push({ role: "system", content: systemPrompt.trim() });
  }
  for (const message of (messages || []).slice(-100)) {
    if (!message || message.role === "system" || message.streaming) continue;
    if (message.role !== "user" && message.role !== "assistant") continue;
    result.push({ role: message.role, content: messageContent(message, provider) });
  }
  return result;
}

export function providerRequest({ providerId, model, key, customBaseUrl, messages, systemPrompt, temperature, topP, maxTokens, stream }) {
  const provider = providerById(providerId);
  const base = validateBase(providerId === "custom" ? customBaseUrl : provider.baseUrl);
  const apiKey = String(key || "").trim();
  const headers = { "Content-Type": "application/json" };
  const history = providerMessages(messages, systemPrompt, provider);
  let url;
  let body;

  if (provider.engine === "anthropic") {
    url = `${base}/messages`;
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model,
      max_tokens: maxTokens > 0 ? maxTokens : 8192,
      system: systemPrompt?.trim() || undefined,
      messages: history.filter((message) => message.role !== "system"),
      temperature,
      top_p: topP,
      stream: Boolean(stream),
    };
  } else if (provider.engine === "gemini") {
    const action = stream ? "streamGenerateContent?alt=sse" : "generateContent";
    url = `${base}/models/${encodeURIComponent(model)}:${action}`;
    headers["x-goog-api-key"] = apiKey;
    body = {
      contents: history.filter((message) => message.role !== "system").map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: Array.isArray(message.content) ? message.content : [{ text: String(message.content || "") }],
      })),
      systemInstruction: systemPrompt?.trim() ? { parts: [{ text: systemPrompt.trim() }] } : undefined,
      generationConfig: {
        temperature,
        topP,
        maxOutputTokens: maxTokens > 0 ? maxTokens : 8192,
      },
    };
  } else {
    url = `${base}/chat/completions`;
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const bodyMessages = history.map((message) => ({ role: message.role, content: message.content }));
    body = { model, messages: bodyMessages, stream: Boolean(stream) };
    if (maxTokens > 0) body[reasoningModel(model) ? "max_completion_tokens" : "max_tokens"] = maxTokens;
    if (!reasoningModel(model)) {
      body.temperature = temperature;
      body.top_p = topP;
    }
  }
  return { url, headers, body, provider };
}

async function errorFromResponse(response) {
  const text = await response.text().catch(() => "");
  let message = text.slice(0, 500);
  try {
    const json = JSON.parse(text);
    message = json?.error?.message || json?.message || json?.[0]?.error?.message || message;
  } catch {
    // Plain-text provider errors are already useful.
  }
  if (response.status === 401 || response.status === 403) message = `The provider rejected the API key (${response.status}).`;
  else if (response.status === 429) message = "The provider rate limit or quota was reached. Wait and try again.";
  else if (response.status === 402) message = "The provider account has no available credit.";
  return new ProviderError(message || `Provider request failed (${response.status}).`, response.status);
}

export async function fetchProvider(request, signal) {
  let response;
  try {
    response = await fetch(request.url, {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify(request.body),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ProviderError(`Could not reach the provider. Check its URL, network, and CORS/server access. ${error?.message || ""}`.trim(), 502);
  }
  if (!response.ok) throw await errorFromResponse(response);
  return response;
}

function eventText(engine, event) {
  if (engine === "anthropic") {
    if (event.type === "error") throw new ProviderError(event.error?.message || "Provider stream error", 502);
    return event.type === "content_block_delta" ? event.delta?.text || "" : "";
  }
  if (engine === "gemini") {
    return (event.candidates?.[0]?.content?.parts || []).map((part) => part.text || "").join("");
  }
  const delta = event.choices?.[0]?.delta;
  return typeof delta?.content === "string" ? delta.content : "";
}

function jsonText(engine, json) {
  if (engine === "anthropic") return (json.content || []).map((part) => part.text || "").join("");
  if (engine === "gemini") return (json.candidates?.[0]?.content?.parts || []).map((part) => part.text || "").join("");
  return json.choices?.[0]?.message?.content || "";
}

async function* sseEvents(response) {
  if (!response.body) throw new ProviderError("The provider returned an empty response.", 502);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split(/\r?\n\r?\n/);
      buffer = chunks.pop() || "";
      for (const chunk of chunks) {
        for (const line of chunk.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const data = trimmed.slice(5).trim();
          if (!data || data === "[DONE]") continue;
          try {
            yield JSON.parse(data);
          } catch {
            // Ignore incomplete/non-JSON SSE comments from some providers.
          }
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function readProviderResponse(response, provider, onDelta = () => {}) {
  const contentType = response.headers.get("content-type") || "";
  if (!response.body || !contentType.includes("text/event-stream")) {
    const json = await response.json().catch(() => null);
    if (!json) throw new ProviderError("The provider returned an unreadable response.", 502);
    const text = jsonText(provider.engine, json);
    if (text) onDelta(text);
    return text;
  }
  let output = "";
  for await (const event of sseEvents(response)) {
    const text = eventText(provider.engine, event);
    if (!text) continue;
    output += text;
    onDelta(text);
  }
  if (!output.trim()) throw new ProviderError("The provider returned no text. Check the model id and your key access.", 502);
  return output;
}

export async function listProviderModels({ providerId, key, customBaseUrl }) {
  const provider = providerById(providerId);
  const base = validateBase(providerId === "custom" ? customBaseUrl : provider.baseUrl);
  const headers = {};
  const apiKey = String(key || "").trim();
  if (provider.engine === "gemini") headers["x-goog-api-key"] = apiKey;
  else if (provider.engine === "anthropic") {
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  let response;
  try {
    response = await fetch(`${base}/models`, { headers });
  } catch (error) {
    throw new ProviderError(`Could not reach the provider: ${error?.message || error}`, 502);
  }
  if (!response.ok) throw await errorFromResponse(response);
  const json = await response.json().catch(() => null);
  if (!json) throw new ProviderError("The provider returned an unreadable model list.", 502);
  if (provider.engine === "gemini") {
    return (json.models || []).map((model) => String(model.name || "").replace(/^models\//, ""))
      .filter((name) => /gemini/.test(name) && !/embedding|aqa|image|tts|veo/.test(name));
  }
  return (json.data || json.models || []).map((model) => model.id || model.name).filter(Boolean).sort();
}

export async function generateProviderImage({ providerId, key, customBaseUrl, model, prompt }) {
  const provider = providerById(providerId);
  const apiKey = String(key || "").trim();
  if (!apiKey && provider.env) throw new ProviderError(`Add a ${providerId} API key first.`, 400);
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) throw new ProviderError("Describe the illustration first.", 400);
  const styled = `Clear university textbook educational diagram on a warm ivory background with crisp labels: ${cleanPrompt}`;

  if (providerId === "openai" || providerId === "openrouter" || providerId === "custom") {
    // Respect the configured endpoint: custom gateways/proxies may front the
    // images API, and the catalog base URL is the single source of truth.
    const base = providerId === "custom" ? validateBase(customBaseUrl) : cleanBase(provider.baseUrl);
    for (const imageModel of ["gpt-image-1", "dall-e-3"]) {
      let response;
      try {
        response = await fetch(`${base}/images/generations`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model: imageModel, prompt: styled, n: 1, size: "1024x1024", response_format: "b64_json" }),
        });
      } catch (error) {
        throw new ProviderError(`Could not reach the image provider: ${error?.message || error}`, 502);
      }
      if (!response.ok) continue;
      const json = await response.json().catch(() => null);
      const item = json?.data?.[0];
      if (item?.b64_json) return { kind: "raster", dataUrl: `data:image/png;base64,${item.b64_json}`, model: imageModel };
      if (item?.url) return { kind: "raster", dataUrl: item.url, model: imageModel };
    }
  }

  if (providerId === "gemini") {
    let response;
    try {
      response = await fetch(`${provider.baseUrl}/models/gemini-2.5-flash-image:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: styled }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      });
    } catch (error) {
      throw new ProviderError(`Could not reach the image provider: ${error?.message || error}`, 502);
    }
    if (response.ok) {
      const json = await response.json().catch(() => null);
      const part = (json?.candidates?.[0]?.content?.parts || []).find((item) => item.inlineData?.data);
      if (part) return { kind: "raster", dataUrl: `data:${part.inlineData.mimeType || "image/png"};base64,${part.inlineData.data}`, model: "gemini-2.5-flash-image" };
    }
  }

  // Text-only providers can return a safe SVG diagram instead of a raster image.
  const request = providerRequest({
    providerId,
    model,
    key: apiKey,
    customBaseUrl,
    systemPrompt: 'Return ONLY a valid SVG textbook diagram with no scripts or event handlers. Use a viewBox of 0 0 680 380.',
    messages: [{ role: "user", content: `Create a labelled educational diagram for: ${cleanPrompt}` }],
    temperature: 0.3,
    topP: 1,
    maxTokens: 4096,
    stream: false,
  });
  const response = await fetchProvider(request);
  const text = await readProviderResponse(response, provider);
  const match = /<svg[\s\S]*?<\/svg>/i.exec(text);
  if (match) {
    const svg = match[0]
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/<(iframe|object|embed|link|meta)[\s\S]*?(?:<\/\1>)?/gi, "")
      .replace(/\s(?:xlink:)?href\s*=\s*(["'])\s*(?:javascript|data:text\/html)[^"']*\1/gi, "")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/javascript:/gi, "");
    return { kind: "svg", svg, dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, model: providerId };
  }
  throw new ProviderError("The provider did not return an image or SVG diagram.", 502);
}
