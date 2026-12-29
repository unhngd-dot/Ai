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
function buildRehearsalReply(a: StreamArgs): string {
  const userTurns = a.messages.filter((m) => m.role === "user");
  const topic = a.session?.topic || "this topic";
  if (userTurns.length <= 1) {
    return REHEARSAL_TEXT.replace("Good — that tells me where to start.", `Good — let's build **${topic}** from the ground up.`);
  }
  const latest = (userTurns[userTurns.length - 1]?.content ?? "").trim();
  const low = latest.toLowerCase();

  if (/\bi'?m lost\b|\bdifferent analogy\b|\bsimpler\b/.test(low)) {
    return `Let's drop the notation for a moment and switch analogies.

Think of a **vending machine** with numbered buttons $1, 2, 3$ and snacks inside:
- Pressing button $1$ always drops pretzels.
- Pressing button $2$ *also* drops pretzels — that's fine! The machine is still predictable.
- What would break the machine is pressing button $1$ and sometimes getting pretzels, sometimes getting water.

That's the whole idea behind a mathematical function: **one input can never have two conflicting outputs**, even if two different inputs share the same output.

> [!check] Quick check on the new analogy
> If $f(x) = x^2$ is our vending machine, which rule breaks if we try to invert it — going *backwards* from output $4$ to the input button?`;
  }

  if (/\bdiagram\b|\bflowchart\b|\bmermaid\b/.test(low)) {
    return `Here is how the pieces connect visually:

\`\`\`mermaid
flowchart LR
  A["Input x"] --> B["Rule f"]
  B --> C["Unique output f(x)"]
  C -. "only invertible if 1-to-1" .-> A
\`\`\`

And in block form:

\`\`\`diagram
label: Forward rule vs. ambiguity when reversing
[Input x] -> [Apply rule f] -> [Single output y]
[Single output y] -> [Reverse lookup]
[Reverse lookup] note: may map to multiple inputs
\`\`\`

> [!check] Reading the diagram
> Looking at the dashed arrow: why does $f(x) = x^2$ need its domain restricted (say $x \\ge 0$) before an inverse rule works cleanly?`;
  }

  if (/\bplot\b|\bcurve\b|\bgraph\b|\bsliders\b/.test(low)) {
    return `Here is an interactive comparison of a function and its local rate of change:

\`\`\`plot
f(x) = a*sin(b*x)
g(x) = a*b*cos(b*x)
a = 1.5 | 0.2 | 4 | 0.1
b = 1 | 0.5 | 3 | 0.1
label: Compare f(x) (teal) with its derivative g(x) (terracotta)
\`\`\`

Notice that whenever $f(x)$ reaches a peak or trough (horizontal tangent), $g(x) = 0$.

> [!check] Predict before moving the slider
> If you double the frequency parameter $b$, what happens to the *amplitude* (peak height) of the derivative $g(x)$, and why physically?`;
  }

  if (/\bquiz\b|\bpractice\b|\bproblem\b|\btest me\b/.test(low)) {
    return `Here are 3 practice problems of increasing difficulty — try them on the **Practice** board in the Margin before checking solutions:

1. Show why the relation $x^2 + y^2 = 1$ does **not** define $y$ as a single function of $x$ on $[-1, 1]$, and state one minimal restriction that fixes it.
2. Suppose $g(t)$ gives the height of a ball at time $t$. Give a physical reason why $g$ *must* be a function of $t$, whereas $t$ is generally **not** a function of $g$.
3. Construct a function $h: \\mathbb{R} \\to \\mathbb{R}$ that takes every output value *exactly twice* except at a single point, and explain where your construction breaks if we shrink its domain.

> [!check] Pick one to start
> Which of the three looks easiest to argue from intuition first, and what is your first step?`;
  }

  return `> [!note] Rehearsal mode (offline preview)
> I read: *"${latest.slice(0, 140)}${latest.length > 140 ? "…" : ""}"* — connect a real API key in **Margin → API** to have a real model evaluate your reasoning step by step.

Meanwhile, here is how **${topic}** links intuition to formal verification:

$$
\\underbrace{\\text{physical picture}}_{\\text{why it holds}} \\;\\Longrightarrow\\; \\underbrace{\\text{precise rule}}_{\\text{assumptions stated}} \\;\\Longrightarrow\\; \\underbrace{\\text{test on edge case}}_{\\text{where it breaks}}
$$

\`\`\`svg
<svg viewBox="0 0 560 220" xmlns="http://www.w3.org/2000/svg">
  <rect x="20" y="30" width="150" height="72" rx="8" fill="#fbf7ee" stroke="#14655c" stroke-width="1.5"/>
  <text x="95" y="62" text-anchor="middle" font-size="13" fill="#1e1c18" font-family="Georgia, serif">1. Intuition</text>
  <text x="95" y="82" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">physical picture</text>
  <line x1="172" y1="66" x2="205" y2="66" stroke="#433d33" stroke-width="1.5"/>
  <polygon points="205,61 214,66 205,71" fill="#433d33"/>
  <rect x="216" y="30" width="150" height="72" rx="8" fill="#fbf7ee" stroke="#9a3d1b" stroke-width="1.5"/>
  <text x="291" y="62" text-anchor="middle" font-size="13" fill="#1e1c18" font-family="Georgia, serif">2. Formalism</text>
  <text x="291" y="82" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">symbols &amp; limits</text>
  <line x1="368" y1="66" x2="401" y2="66" stroke="#433d33" stroke-width="1.5"/>
  <polygon points="401,61 410,66 401,71" fill="#433d33"/>
  <rect x="412" y="30" width="128" height="72" rx="8" fill="#fbf7ee" stroke="#8a6a08" stroke-width="1.5"/>
  <text x="476" y="62" text-anchor="middle" font-size="13" fill="#1e1c18" font-family="Georgia, serif">3. Edge cases</text>
  <text x="476" y="82" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">where it breaks</text>
  <text x="280" y="155" text-anchor="middle" font-size="12" font-style="italic" fill="#6c6558" font-family="Georgia, serif">Connect any API key in Margin → API for full live tutoring on ${topic.replace(/[<>&"]/g, "")}.</text>
</svg>
\`\`\`

> [!check] Next check
> Try typing **"show a plot"**, **"draw a diagram"**, **"I'm lost"**, or **"quiz me"** — or paste an API key in **Margin → API** to go live.`;
}

async function rehearse(a: StreamArgs, t0: number): Promise<StreamResult> {
  let out = "";
  const text = buildRehearsalReply(a);
  const req = { url: "local://rehearsal", body: { mode: "rehearsal", stream: a.stream } };
  const pieces = text.match(/\s*\S+/g) ?? [text];
  a.onFirstToken?.();
  const d = Math.max(3, 36 / Math.max(0.15, a.demoSpeed));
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

So instead, we look for a **rule** — a compressed description that generates the answers across infinitely many cases.

> [!why] What breaks without a rule
> Memory cannot answer a question nobody has asked you yet — which is the only kind of question an exam, or an experiment, contains.

## Intuition first, notation second

Think of a juicer. Oranges go in, juice comes out. The juicer doesn't care which orange, only how to press. That's exactly what a **function** is — not a formula, but a *rule that assigns exactly one output to each input*.

The notation $f(x)$ is just naming the machine and its input:

$$
f : x \\mapsto f(x)
$$

Read it aloud as "f sends x to f of x". Nothing more mystical than that. The notation is compressed because mathematicians write it thousands of times a day — it's shorthand, not depth.

> [!misconception] "f(x) means f times x"
> That reading comes from arithmetic, where a letter next to a number means multiply. Here $f$ isn't a number, it's a *machine*, so there's nothing to multiply. The test: $f(x+h)$ is the machine fed $x+h$, not $f$ times $(x+h)$.

Here's the shape, and you can move the parameters:

\`\`\`plot
f(x) = a*x^2 + b*x + c
a = 1 | -3 | 3 | 0.1
b = 0 | -5 | 5 | 0.2
c = 0 | -8 | 8 | 0.2
label: a family of parabolas — drag a and watch the curvature
\`\`\`

Notice what $a$ does: it isn't just a number, it controls *how sharply the curve bends*. Change it and watch the curvature, not the position. That's the difference between reading a symbol and understanding it.

\`\`\`diagram
label: the route through any topic
[What you know] -> [Check footing] -> [Why it exists] -> [Intuition] -> [Formal rule]
[Check footing] note: skips what's already solid
\`\`\`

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
  if (pid === "demo" || (!key && providerById(pid).needsKey)) {
    for (const c of ["openai", "gemini", "openrouter", "anthropic", "deepseek", "groq"]) {
      if (args.keys[c]?.trim()) {
        pid = c;
        key = args.keys[c].trim();
        break;
      }
    }
  }

  if (pid === "openai" && key) {
    for (const imgModel of ["gpt-image-2.5-sunburst", "gpt-image-1", "dall-e-3"]) {
      const body =
        imgModel === "dall-e-3"
          ? { model: imgModel, prompt: styled, n: 1, size: "1024x1024", response_format: "b64_json" }
          : { model: imgModel, prompt: styled, n: 1, size: "1536x1024", output_format: "png" };
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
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
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imgModel)}:generateContent`,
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
  if (prov.engine !== "demo" && (!prov.needsKey || key)) {
    let rawOut = "";
    await streamChat({
      providerId: pid,
      model: pid === args.providerId ? args.model : prov.models[0].id,
      systemPrompt:
        'Return ONLY a clean, valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 380"> textbook diagram. Use warm paper tones (#fbf7ee background, #1e1c18 ink, #14655c and #9a3d1b accents), clean arrows, and well-spaced labels >=13px with zero overlapping text.',
      messages: [{ id: "svg", role: "user", content: `Create a labelled educational diagram for: ${cleanPrompt}`, createdAt: Date.now() }],
      temperature: 0.3,
      topP: 1,
      maxTokens: 4096,
      stream: false,
      keys: args.keys,
      customBaseUrl: args.customBaseUrl,
      demoSpeed: 1,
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

  // In demo/rehearsal mode with no keys yet, build a clean educational SVG diagram preview
  if (pid === "demo") {
    const safeLabel = cleanPrompt.replace(/[<>&"]/g, "").slice(0, 68);
    const svg = buildRehearsalSvg(safeLabel);
    return {
      kind: "svg",
      svg,
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      model: "rehearsal-svg (add OpenAI/Gemini key for AI raster)",
    };
  }

  throw new ApiError(`Add a valid API key for ${prov.name} in Margin → API to generate illustrations.`);
}

function buildRehearsalSvg(title: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 300">
  <rect width="640" height="300" rx="10" fill="#fbf7ee" stroke="#d9d1c2"/>
  <text x="320" y="34" text-anchor="middle" font-size="13" font-weight="600" fill="#191714" font-family="Georgia, serif">${title}</text>
  <rect x="44" y="76" width="150" height="84" rx="8" fill="#f4efe4" stroke="#115e56" stroke-width="1.6"/>
  <text x="119" y="114" text-anchor="middle" font-size="13" fill="#191714" font-family="Georgia, serif">Cause / Input</text>
  <text x="119" y="134" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">initial conditions</text>
  <line x1="196" y1="118" x2="238" y2="118" stroke="#433d33" stroke-width="1.6"/>
  <polygon points="238,113 248,118 238,123" fill="#433d33"/>
  <rect x="250" y="76" width="150" height="84" rx="8" fill="#f4efe4" stroke="#a33819" stroke-width="1.6"/>
  <text x="325" y="114" text-anchor="middle" font-size="13" fill="#191714" font-family="Georgia, serif">Mechanism</text>
  <text x="325" y="134" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">governing rule</text>
  <line x1="402" y1="118" x2="444" y2="118" stroke="#433d33" stroke-width="1.6"/>
  <polygon points="444,113 454,118 444,123" fill="#433d33"/>
  <rect x="456" y="76" width="140" height="84" rx="8" fill="#f4efe4" stroke="#966a07" stroke-width="1.6"/>
  <text x="526" y="114" text-anchor="middle" font-size="13" fill="#191714" font-family="Georgia, serif">Result</text>
  <text x="526" y="134" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">observable state</text>
  <path d="M526,162 Q325,222 119,162" fill="none" stroke="#a33819" stroke-width="1.4" stroke-dasharray="5 4"/>
  <text x="325" y="214" text-anchor="middle" font-size="11" font-style="italic" fill="#a33819" font-family="Georgia, serif">consistency check / boundary condition</text>
  <text x="320" y="268" text-anchor="middle" font-size="11" fill="#6c6558" font-family="Georgia, serif">Rehearsal SVG preview · Add an OpenAI, Gemini, or Anthropic key in Margin → API for full AI illustrations</text>
</svg>`;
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
