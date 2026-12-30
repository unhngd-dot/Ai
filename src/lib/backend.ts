import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Attachment, DueMemoryItem, MemoryItem, MemoryKind, Problem, ServerInfo, Session, Settings } from "./types";

const SERVER_URL_KEY = "fp-server-url";
const TOKEN_KEY = "fp-auth-token";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export function getSavedServerUrl(): string {
  const saved = localStorage.getItem(SERVER_URL_KEY);
  const fallback = String(import.meta.env.VITE_SERVER_URL || "");
  return (saved || fallback).trim().replace(/\/+$/, "");
}

export function setSavedServerUrl(url: string) {
  const clean = url.trim().replace(/\/+$/, "");
  if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
  else localStorage.removeItem(SERVER_URL_KEY);
}

export function getAuthToken(): string {
  // Pick up a token returned in the hash after an OAuth redirect. URLSearchParams
  // also handles malformed input without breaking the whole app.
  if (typeof window !== "undefined" && window.location.hash) {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const tok = params.get("fp_token");
    if (tok) {
      localStorage.setItem(TOKEN_KEY, tok);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      return tok;
    }
  }
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setAuthToken(tok: string) {
  if (tok) localStorage.setItem(TOKEN_KEY, tok);
  else localStorage.removeItem(TOKEN_KEY);
}

function apiUrl(base: string, path: string) {
  return `${base}${path}`;
}

async function req<T = any>(base: string, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  const tok = getAuthToken();
  if (tok && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${tok}`);
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(base, path), { ...init, headers, credentials: "include" });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "AbortError") throw cause;
    throw new ApiError("Could not reach the Doraemon server. Check the server URL and your connection.");
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text };
  }
  if (!res.ok) throw new ApiError(json?.error || `Request failed (${res.status})`, res.status);
  return json as T;
}

export async function probeServer(base: string): Promise<ServerInfo | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2200);
  try {
    const res = await fetch(apiUrl(base, "/api/health"), { signal: ctrl.signal, credentials: "include" });
    if (!res.ok) return null;
    const j = await res.json();
    return j?.ok && j?.mode === "fullstack" ? (j as ServerInfo) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ServerUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  hasGoogle: boolean;
  settings: Partial<Settings>;
}

export interface KeyStatusMap {
  [providerId: string]: { masked: string; updatedAt: number };
}

export interface AuthPayload {
  token?: string;
  user: ServerUser;
  sessions: Session[];
  keyStatus: KeyStatusMap;
  dueCount: number;
}

export interface RegisterResult {
  ok: boolean;
  user: ServerUser;
}

export const backendApi = {
  register: (base: string, body: { email: string; password: string; name: string; workspace?: { sessions: Session[]; settings: Settings } }) =>
    req<RegisterResult>(base, "/api/auth/register", { method: "POST", body: JSON.stringify(body) }),

  login: (base: string, body: { email: string; password: string }) =>
    req<AuthPayload>(base, "/api/auth/login", { method: "POST", body: JSON.stringify(body) }),

  logout: (base: string) => req(base, "/api/auth/logout", { method: "POST" }),

  me: (base: string) => req<AuthPayload>(base, "/api/auth/me"),

  saveSettings: (base: string, settings: Partial<Settings>) =>
    req(base, "/api/auth/settings", { method: "PATCH", body: JSON.stringify({ settings }) }),

  googleUrl: (base: string, returnTo: string) =>
    req<{ url: string }>(base, `/api/auth/google/url?returnTo=${encodeURIComponent(returnTo)}`),

  googleVerifyToken: (base: string, idToken: string) =>
    req<AuthPayload>(base, "/api/auth/google/token", { method: "POST", body: JSON.stringify({ idToken }) }),

  saveKey: (base: string, providerId: string, key: string) =>
    req<{ providerId: string; status: { masked: string; updatedAt: number } | null }>(base, `/api/keys/${providerId}`, {
      method: "PUT",
      body: JSON.stringify({ key }),
    }),

  createSession: (base: string, body?: Partial<Session>) =>
    req<{ session: Session }>(base, "/api/sessions", { method: "POST", body: JSON.stringify(body || {}) }),

  patchSession: (base: string, id: string, patch: Partial<Session>) =>
    req<{ session: Session }>(base, `/api/sessions/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),

  duplicateSession: (base: string, id: string) =>
    req<{ session: Session }>(base, `/api/sessions/${id}/duplicate`, { method: "POST" }),

  deleteSession: (base: string, id: string) =>
    req<{ sessions: Session[] }>(base, `/api/sessions/${id}`, { method: "DELETE" }),

  importWorkspace: (base: string, sessions: Session[]) =>
    req<{ imported: number; sessions: Session[] }>(base, "/api/workspace/import", {
      method: "POST",
      body: JSON.stringify({ sessions }),
    }),

  deleteMessage: (base: string, id: string) => req(base, `/api/messages/${id}`, { method: "DELETE" }),

  addMemory: (base: string, sid: string, kind: MemoryKind, text: string, source = "student") =>
    req<{ session: Session }>(base, `/api/sessions/${sid}/memory`, {
      method: "POST",
      body: JSON.stringify({ kind, text, source }),
    }),

  updateMemory: (base: string, id: string, patch: Partial<MemoryItem>) =>
    req<{ session: Session }>(base, `/api/memories/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),

  reviewMemory: (base: string, id: string, recalled: boolean) =>
    req<{ item: MemoryItem; session: Session; dueCount: number }>(base, `/api/memories/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ recalled }),
    }),

  deleteMemory: (base: string, id: string) =>
    req<{ session: Session }>(base, `/api/memories/${id}`, { method: "DELETE" }),

  clearMemory: (base: string, sid: string) =>
    req<{ session: Session }>(base, `/api/sessions/${sid}/memory`, { method: "DELETE" }),

  dueMemories: (base: string) => req<{ items: DueMemoryItem[] }>(base, "/api/memories/due"),

  addProblems: (base: string, sid: string, items: { text: string; tier: number }[]) =>
    req<{ session: Session }>(base, `/api/sessions/${sid}/problems`, {
      method: "POST",
      body: JSON.stringify({ items }),
    }),

  updateProblem: (base: string, id: string, patch: Partial<Problem>) =>
    req<{ session: Session }>(base, `/api/problems/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),

  deleteProblem: (base: string, id: string) =>
    req<{ session: Session }>(base, `/api/problems/${id}`, { method: "DELETE" }),

  addSource: (base: string, sid: string, title: string, text: string) =>
    req<{ session: Session }>(base, `/api/sessions/${sid}/sources`, {
      method: "POST",
      body: JSON.stringify({ title, text }),
    }),

  uploadSource: async (base: string, sid: string, file: File, title: string) => {
    const form = new FormData();
    form.append("title", title);
    form.append("file", file);
    const headers: Record<string, string> = {};
    const tok = getAuthToken();
    if (tok) headers["Authorization"] = `Bearer ${tok}`;
    let res: Response;
    try {
      res = await fetch(apiUrl(base, `/api/sessions/${sid}/sources/upload`), {
        method: "POST",
        headers,
        body: form,
        credentials: "include",
      });
    } catch {
      throw new ApiError("Could not reach the Doraemon server. Check the server URL and your connection.");
    }
    const text = await res.text();
    let j: any = {};
    try {
      j = text ? JSON.parse(text) : {};
    } catch {
      j = {};
    }
    if (!res.ok) throw new ApiError(j?.error || `Upload failed (${res.status})`, res.status);
    return j as { session: Session; chars: number };
  },

  deleteSource: (base: string, id: string) =>
    req<{ session: Session }>(base, `/api/sources/${id}`, { method: "DELETE" }),

  fetchModels: (base: string, providerId: string, key: string, customBaseUrl: string) =>
    req<{ models: string[] }>(base, "/api/models", {
      method: "POST",
      body: JSON.stringify({ providerId, key, customBaseUrl }),
    }),

  testConnection: (base: string, providerId: string, model: string, key: string, customBaseUrl: string) =>
    req<{ ok: boolean; ms: number }>(base, "/api/test-connection", {
      method: "POST",
      body: JSON.stringify({ providerId, model, key, customBaseUrl }),
    }),

  generateImage: (
    base: string,
    body: {
      prompt: string;
      providerId: string;
      model?: string;
      key?: string;
      customBaseUrl?: string;
      sessionId?: string;
    },
  ) =>
    req<{ kind: "raster" | "svg"; dataUrl: string; svg?: string; model?: string; providerId?: string; session?: Session | null }>(
      base,
      "/api/images/generate",
      { method: "POST", body: JSON.stringify(body) },
    ),

  streamChat: async (
    base: string,
    body: {
      sessionId: string;
      action: "send" | "open" | "regenerate" | "edit";
      text?: string;
      messageId?: string;
      attachments?: Attachment[];
      replyTo?: string;
      providerId: string;
      model: string;
      systemPrompt?: string;
      key?: string;
      customBaseUrl?: string;
      temperature: number;
      topP: number;
      maxTokens: number;
      stream: boolean;
      strictCheckpoint: boolean;
    },
    signal: AbortSignal,
    onDelta: (c: string) => void,
  ): Promise<{ session: Session }> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const tok = getAuthToken();
    if (tok) headers["Authorization"] = `Bearer ${tok}`;
    const res = await fetch(apiUrl(base, "/api/chat/stream"), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new ApiError(err?.error || `Stream failed (${res.status})`, res.status);
    }
    if (!res.body) throw new Error("The server returned an empty stream.");
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let finalSession: Session | null = null;
    const handle = (raw: string) => {
      if (!raw) return;
      let ev: any;
      try {
        ev = JSON.parse(raw);
      } catch {
        return;
      }
      if (ev.type === "delta" && ev.text) onDelta(ev.text);
      else if (ev.type === "error") throw new Error(ev.message || "Server stream error");
      else if (ev.type === "done" && ev.session) finalSession = ev.session;
    };
    try {
      while (true) {
        if (signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop() ?? "";
        for (const p of parts) {
          for (const line of p.split(/\r?\n/)) {
            const t = line.trim();
            if (!t.startsWith("data:")) continue;
            handle(t.slice(5).trim());
          }
        }
      }
    } finally {
      try {
        await reader.cancel();
      } catch {
        /* stream already closed */
      }
    }
    if (!finalSession) throw new Error("Stream ended before server saved the reply.");
    return { session: finalSession };
  },
};

/** Browser-side fallback for extracting selectable text from PDFs when running standalone. */
export async function extractPdfInBrowser(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  // Bundle both PDF.js and its worker so extraction also works offline and in
  // the Capacitor WebView, without depending on a CDN at runtime.
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PdfWorker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const text = (tc.items || []).map((x: any) => x.str || "").join(" ").replace(/\s+/g, " ").trim();
    if (text) pages.push(`--- Page ${i} ---\n${text}`);
  }
  return pages.join("\n\n");
}
