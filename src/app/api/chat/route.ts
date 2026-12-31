import { db, studies, messages, sourceDocs, memoryItems } from "@/db";
import { asc, desc, eq } from "drizzle-orm";
import { uid } from "@/lib/cn";
import { ensureWorkspaceSeeded } from "@/lib/seed";
import { getRawAppSettings } from "@/lib/serverSettings";
import { buildDoraemonSystemPrompt, getProvider } from "@/lib/providers";
import type { AttachmentItem, MemoryItem, MemoryKind, SourceDocument, StudyMode } from "@/lib/types";

export const dynamic = "force-dynamic";

function makeCleanTitle(text: string): string {
  const cleaned = text
    .replace(/\s+/g, " ")
    .replace(/^[#>*\-\s]+/, "")
    .trim();
  if (cleaned.length <= 54) return cleaned || "New Study";
  return `${cleaned.slice(0, 51).trim()}…`;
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

  if (status === 401 || status === 403) {
    return `${providerName} rejected the API key (${status}). Click the model selector above to update or verify your key.`;
  }
  if (status === 404) {
    return `Model "${model}" was not found for your ${providerName} key (404). Open the Model Picker and click "Fetch Models" to load the exact models enabled on your account.`;
  }
  if (status === 429) {
    return `${providerName} rate limit or quota reached (429). Wait a moment or switch to another model in the Model Picker.${clean ? ` (${clean})` : ""}`;
  }
  if (status === 402) {
    return `${providerName} account has insufficient credits (402). Switch to a free-tier model (e.g. Gemini 2.5 Flash, Groq, or OpenRouter :free).`;
  }
  return `${providerName} error (${status}): ${clean || "Request failed"}`;
}

interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
  attachments?: AttachmentItem[];
}

async function* streamOpenAICompatible(opts: {
  providerName: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: HistoryTurn[];
}): AsyncGenerator<string> {
  const isOReasoning = /^o[134](-|$)/i.test(opts.model);

  const formattedMessages = [
    {
      role: isOReasoning ? "developer" : "system",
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

  const res = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: opts.model,
      stream: true,
      messages: formattedMessages,
    }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(formatProviderError(opts.providerName, opts.model, res.status, errText));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload);
        if (parsed?.error) {
          throw new Error(parsed.error.message || "Provider stream error");
        }
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) {
          yield delta;
        }
      } catch (e) {
        if (e instanceof Error && e.message.includes("Provider")) throw e;
      }
    }
  }
}

async function* streamAnthropic(opts: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: HistoryTurn[];
}): AsyncGenerator<string> {
  const formattedMessages = opts.history.map((turn) => {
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

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": opts.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: opts.model,
      max_tokens: 4096,
      stream: true,
      system: opts.systemPrompt,
      messages: formattedMessages,
    }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(formatProviderError("Anthropic", opts.model, res.status, errText));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      try {
        const parsed = JSON.parse(payload);
        if (parsed?.type === "error") {
          throw new Error(parsed?.error?.message || "Anthropic stream error");
        }
        if (parsed?.type === "content_block_delta" && typeof parsed?.delta?.text === "string") {
          yield parsed.delta.text;
        }
      } catch (e) {
        if (e instanceof Error && e.message.includes("Anthropic")) throw e;
      }
    }
  }
}

async function* streamGemini(opts: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: HistoryTurn[];
}): AsyncGenerator<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    opts.model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(opts.apiKey)}`;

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

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.systemPrompt }] },
      contents,
    }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(formatProviderError("Google Gemini", opts.model, res.status, errText));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      try {
        const parsed = JSON.parse(payload);
        const parts = parsed?.candidates?.[0]?.content?.parts;
        if (Array.isArray(parts)) {
          for (const part of parts) {
            if (typeof part?.text === "string" && part.text && !part.thought) {
              yield part.text;
            }
          }
        }
      } catch {
        // ignore partial chunk
      }
    }
  }
}

export async function POST(req: Request) {
  await ensureWorkspaceSeeded();

  const body = await req.json();
  const rawPrompt = typeof body.content === "string" ? body.content.trim() : "";
  const mode: StudyMode = body.mode === "understanding" ? "understanding" : "chat";
  const attachments: AttachmentItem[] = Array.isArray(body.attachments) ? body.attachments : [];
  const regenerate = Boolean(body.regenerate);

  if (!rawPrompt && attachments.length === 0 && !regenerate) {
    return new Response(JSON.stringify({ error: "Message content is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const settings = await getRawAppSettings();
  const provider = getProvider(settings?.providerId);
  const modelId = settings?.modelId || provider.models[0]?.id || "gemini-2.5-flash";

  const storedKey = settings?.providerKeys?.[provider.id]?.trim() || "";
  const envKey = provider.envKey ? process.env[provider.envKey]?.trim() || "" : "";
  const activeKey = storedKey || envKey;

  if (provider.needsKey && !activeKey) {
    return new Response(
      JSON.stringify({
        code: "NEEDS_API_KEY",
        providerId: provider.id,
        error: `Add an API key for ${provider.name} to chat with ${modelId}.`,
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const now = new Date();
  let studyId = typeof body.studyId === "string" && body.studyId.trim() ? body.studyId.trim() : "";
  let studyTitle = makeCleanTitle(rawPrompt || attachments[0]?.name || "Study Session");
  let studyTopic = rawPrompt.slice(0, 240);
  let studyLevel = typeof body.level === "string" ? body.level.slice(0, 120) : "";
  let studyGoal = typeof body.goal === "string" ? body.goal.slice(0, 160) : "";

  if (!studyId) {
    studyId = uid("study");
    await db.insert(studies).values({
      id: studyId,
      title: studyTitle,
      topic: studyTopic,
      mode,
      level: studyLevel,
      goal: studyGoal,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    const existing = await db.select().from(studies).where(eq(studies.id, studyId)).limit(1);
    if (existing[0]) {
      studyTitle = existing[0].title;
      studyTopic = existing[0].topic || studyTopic;
      studyLevel = existing[0].level || studyLevel;
      studyGoal = existing[0].goal || studyGoal;
      if (studyTitle === "New Study" && rawPrompt) {
        studyTitle = makeCleanTitle(rawPrompt);
      }
      await db
        .update(studies)
        .set({ title: studyTitle, topic: studyTopic, mode, updatedAt: now })
        .where(eq(studies.id, studyId));
    }
  }

  for (const att of attachments) {
    if (att.textExcerpt && att.textExcerpt.trim()) {
      await db.insert(sourceDocs).values({
        id: uid("src"),
        studyId,
        title: att.name || "Attached Note",
        content: att.textExcerpt.slice(0, 40000),
        charCount: att.textExcerpt.length,
        createdAt: now,
      });
    }
  }

  let userMsgId = "";
  if (regenerate) {
    const existingMsgs = await db
      .select()
      .from(messages)
      .where(eq(messages.studyId, studyId))
      .orderBy(asc(messages.createdAt));
    const last = existingMsgs[existingMsgs.length - 1];
    if (last && last.role === "assistant") {
      await db.delete(messages).where(eq(messages.id, last.id));
    }
  } else {
    userMsgId = uid("msg");
    await db.insert(messages).values({
      id: userMsgId,
      studyId,
      role: "user",
      content: rawPrompt || `Attached: ${attachments.map((a) => a.name).join(", ")}`,
      model: modelId,
      attachments,
      stats: null,
      createdAt: now,
    });
  }

  const [historyRows, srcRows, memRows] = await Promise.all([
    db.select().from(messages).where(eq(messages.studyId, studyId)).orderBy(asc(messages.createdAt)),
    db.select().from(sourceDocs).where(eq(sourceDocs.studyId, studyId)).orderBy(desc(sourceDocs.createdAt)),
    db.select().from(memoryItems).orderBy(desc(memoryItems.createdAt)).limit(25),
  ]);

  const formattedSources: SourceDocument[] = srcRows.map((s) => ({
    id: s.id,
    studyId: s.studyId,
    title: s.title,
    content: s.content,
    charCount: s.charCount,
    createdAt: s.createdAt.toISOString(),
  }));

  const formattedMemory: MemoryItem[] = memRows.map((m) => ({
    id: m.id,
    studyId: m.studyId,
    kind: m.kind as MemoryKind,
    text: m.text,
    source: m.source as "student" | "tutor" | "auto",
    settled: m.settled,
    reviews: m.reviews,
    nextReviewAt: m.nextReviewAt.toISOString(),
    createdAt: m.createdAt.toISOString(),
  }));

  const chatHistory: HistoryTurn[] = historyRows
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
      attachments: m.attachments ?? [],
    }));

  const hasAssistantReply = chatHistory.some((m) => m.role === "assistant" && m.content.trim().length > 0);

  const systemPrompt = buildDoraemonSystemPrompt({
    mode,
    topic: studyTopic,
    level: studyLevel,
    goal: studyGoal,
    displayName: settings?.displayName,
    hasAssistantReply,
    strictCheckpoint: true,
    sources: formattedSources,
    memory: formattedMemory,
  });

  const encoder = new TextEncoder();
  const startedAt = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (data: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      sendEvent({
        type: "meta",
        studyId,
        studyTitle,
        userMessageId: userMsgId,
      });

      let fullReply = "";

      try {
        const generator =
          provider.engine === "anthropic"
            ? streamAnthropic({
                apiKey: activeKey,
                model: modelId,
                systemPrompt,
                history: chatHistory,
              })
            : provider.engine === "gemini"
            ? streamGemini({
                apiKey: activeKey,
                model: modelId,
                systemPrompt,
                history: chatHistory,
              })
            : streamOpenAICompatible({
                providerName: provider.name,
                baseUrl:
                  provider.id === "custom"
                    ? settings?.customBaseUrl?.trim() || provider.baseUrl
                    : provider.baseUrl,
                apiKey: activeKey,
                model: modelId,
                systemPrompt,
                history: chatHistory,
              });

        for await (const chunk of generator) {
          fullReply += chunk;
          sendEvent({ type: "delta", text: chunk });
        }

        if (!fullReply.trim()) {
          throw new Error(
            `${provider.name} returned an empty response for "${modelId}". Try selecting another model or clicking "Fetch Models".`
          );
        }

        const elapsedMs = Math.max(120, Date.now() - startedAt);
        const approxTokens = Math.max(8, Math.round(fullReply.length / 4));
        const assistantId = uid("msg");
        const completedAt = new Date();

        const stats = {
          ms: elapsedMs,
          tokens: approxTokens,
          mode,
          provider: provider.id,
        };

        await db.insert(messages).values({
          id: assistantId,
          studyId,
          role: "assistant",
          content: fullReply,
          model: modelId,
          attachments: [],
          stats,
          createdAt: completedAt,
        });

        await db
          .update(studies)
          .set({ updatedAt: completedAt })
          .where(eq(studies.id, studyId));

        sendEvent({
          type: "done",
          studyId,
          studyTitle,
          assistantMessage: {
            id: assistantId,
            studyId,
            role: "assistant",
            content: fullReply,
            model: modelId,
            attachments: [],
            stats,
            createdAt: completedAt.toISOString(),
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to generate reply";
        sendEvent({ type: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
