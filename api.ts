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
  demoSpeed: number;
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
const isReasoning = (m: string) => /^(o\d|gpt-[56])/i.test(m);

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

  if (p.engine === "demo") return rehearse(a, t0);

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
    const j = await res.json();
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

/* ---------------- offline rehearsal ---------------- */
async function rehearse(a: StreamArgs, t0: number): Promise<StreamResult> {
  let out = "";
  const first = a.messages[0]?.content ?? "";
  const isOpening = a.messages.filter((m) => m.role === "user").length <= 1;
  const text = isOpening
    ? REHEARSAL_TEXT
    : `> [!note] Rehearsal mode
> I'm the offline script, so I can't actually reason about your reply. Connect a real key in the **API** panel and everything you just typed gets sent to a real model with your full memory attached.

You said: *"${(first.split("\n").pop() ?? "").slice(0, 180)}"*

**Check:** In your own words, what is the one thing you most want to be able to *do* after this session?`;

  const req = { url: "local://rehearsal", body: { mode: "rehearsal", stream: a.stream } };
  const pieces = text.match(/\s*\S+/g) ?? [text];
  a.onFirstToken?.();
  const d = Math.max(3, 40 / Math.max(0.15, a.demoSpeed));
  for (const p of pieces) {
    if (a.signal.aborted) break;
    await new Promise((r) => setTimeout(r, d + Math.random() * d));
    if (a.signal.aborted) break;
    out += p;
    a.onDelta(p);
  }
  return { text: out, ms: performance.now() - t0, tokens: est(out), request: req };
}

const REHEARSAL_TEXT = `Good — that tells me where to start. Let's take the smallest piece that's actually interesting.

## Why this exists

Before any formula, here's the problem it solves. Suppose you want to predict something. The naive approach is to remember an answer for every possible question. That works for three questions and fails at four, because the world does not repeat itself politely.

So instead, we look for a **rule** — a compressed description that generates the answers. Compression is the whole point: a rule with four parts can describe infinitely many cases. That trade, more structure for less memory, is behind nearly everything you'll study.

> [!why] Why look for a rule at all
> Because memory doesn't generalise. A rule lets you answer a question nobody has asked you yet — which is the only kind of question an exam, or an experiment, contains.

## Intuition first, notation second

Think of a juicer. Oranges go in, juice comes out. The juicer doesn't care which orange, only how to press. That's exactly what a **function** is — not a formula, but a *rule that assigns exactly one output to each input*.

The notation $f(x)$ is just naming the machine and its input:

$$
f : x \mapsto f(x)
$$

Read it aloud as "f sends x to f of x". Nothing more mystical than that. The notation is compressed because mathematicians write it thousands of times a day — it's shorthand, not depth.

> [!misconception] "f(x) means f times x"
> That reading comes from arithmetic, where a letter next to a number means multiply. Here $f$ isn't a number, it's a *machine*, so there's nothing to multiply. The test: $f(x+h)$ is the machine fed $x+h$, not $f$ times $(x+h)$.

Here's the shape, and you can move the parameters:

\`\`\`plot f(x) = a*x^2 + b*x + c
a = 1 | -3 | 3 | 0.1
b = 0 | -5 | 5 | 0.2
c = 0 | -8 | 8 | 0.2
\`\`\`

Notice what $a$ does: it isn't just a number, it controls *how sharply the curve bends*. Change it and watch the curvature, not the position. That's the difference between reading a symbol and understanding it.

> [!check] One question, then I'll wait
> Using the juicer idea: is $f(x) = x^2$ still a function if two different inputs give the same output? Say what you think, and *why* — I care about the reasoning, not the yes or no.`;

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
  const res = await fetch(`${base}/models`, { headers: h });
  if (!res.ok) throw new ApiError(friendly(res.status, await readErr(res)));
  const j = await res.json();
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
  if (p.engine === "demo") return 0;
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
    demoSpeed: 1,
    session: {} as Session,
    signal: new AbortController().signal,
    onDelta: () => {},
  };
  await streamChat(a);
  return performance.now() - t0;
}

export function toCurl(request: { url: string; body: unknown }, providerId: string): string {
  const p = providerById(providerId);
  const l = [`curl ${request.url} \\`, `  -H "Content-Type: application/json" \\`];
  if (p.engine === "anthropic") {
    l.push(`  -H "x-api-key: $KEY" \\`, `  -H "anthropic-version: 2023-06-01" \\`, `  -H "anthropic-dangerous-direct-browser-access: true" \\`);
  } else if (p.engine === "gemini") {
    l.push(`  -H "x-goog-api-key: $KEY" \\`);
  } else if (p.id !== "rehearsal" && p.id !== "ollama") {
    l.push(`  -H "Authorization: Bearer $KEY" \\`);
  }
  l.push(`  -d '${JSON.stringify(request.body)}'`);
  return l.join("\n");
}
