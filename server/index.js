import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import { OAuth2Client } from "google-auth-library";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  authenticateRequest,
  blankSession,
  closeDatabase,
  consumeOAuthState,
  createAuthToken,
  createSessionForUser,
  createUser,
  db,
  deleteAuthToken,
  deleteSession,
  deleteStoredKey,
  decryptApiKey,
  dueMemories as dueMemoriesForUser,
  encryptApiKey,
  ensureSession,
  findSessionByChild,
  getSession,
  getStoredKey,
  hashPassword,
  httpError,
  importSessionForUser,
  keyStatus,
  listSessions,
  maskApiKey,
  newId,
  normalizeEmail,
  normalizeSession,
  now,
  publicUser,
  putStoredKey,
  saveOAuthState,
  saveSession,
  tokenFromRequest,
  updateUserSettings,
  userByEmail,
  userById,
  verifyPassword,
} from "./db.js";
import {
  configuredProviderIds,
  environmentKey,
  generateProviderImage,
  listProviderModels,
  providerById,
  providerIds,
  providerRequest,
  ProviderError,
  readProviderResponse,
  fetchProvider,
} from "./providers.js";
import { createRateLimiter } from "./rateLimit.js";

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

const configuredOrigins = String(process.env.CORS_ORIGIN || "").split(",").map((value) => value.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || !configuredOrigins.length || configuredOrigins.includes(origin)) callback(null, true);
    else callback(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

// Behind a reverse proxy set TRUST_PROXY (for example "1") so limits bucket on
// the real client address instead of the proxy's.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set("trust proxy", Number.isFinite(hops) && hops > 0 ? hops : process.env.TRUST_PROXY);
}

// Generous ceiling for normal use; provider streaming counts as one request.
const apiLimiter = createRateLimiter({
  windowMs: Number(process.env.API_RATE_WINDOW_MS || 5 * 60 * 1000),
  max: Number(process.env.API_RATE_LIMIT || 900),
});
app.use("/api", apiLimiter);

// Tight limit on credential endpoints: scrypt is deliberately slow, so an
// unthrottled login route is also a cheap way to exhaust the CPU.
const authLimiter = createRateLimiter({
  windowMs: Number(process.env.AUTH_RATE_WINDOW_MS || 15 * 60 * 1000),
  max: Number(process.env.AUTH_RATE_LIMIT || 12),
  message: "Too many sign-in attempts. Wait a few minutes and try again.",
});
const guardAuth = (req, res, next) => authLimiter(req, res, next);

const ttsLimiter = createRateLimiter({
  windowMs: Number(process.env.TTS_RATE_WINDOW_MS || 5 * 60 * 1000),
  max: Number(process.env.TTS_RATE_LIMIT || 60),
  key: (req) => String(req.user?.id || req.ip || "unknown"),
  message: "Too many voice requests. Wait a moment and try again.",
});

app.get("/api/health", (req, res) => {
  const googleClientId = process.env.GOOGLE_CLIENT_ID || "";
  res.json({
    ok: true,
    mode: "fullstack",
    database: "sqlite",
    googleOAuth: Boolean(googleClientId && process.env.GOOGLE_CLIENT_SECRET),
    googleClientId: googleClientId || null,
    serverProviders: configuredProviderIds(),
    voiceProxy: Boolean(String(process.env.FISH_API_KEY || "").trim()),
  });
});

function requireAuth(req, res, next) {
  const authenticated = authenticateRequest(req);
  if (!authenticated) return res.status(401).json({ error: "Please sign in to continue." });
  req.user = authenticated.user;
  req.authToken = authenticated.token;
  next();
}

function cleanValue(value) {
  if (Array.isArray(value)) return value.map(cleanValue);
  if (value && typeof value === "object") return cleanObject(value);
  return value;
}

function cleanObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw httpError(400, "Expected a JSON object.");
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (["__proto__", "prototype", "constructor"].includes(key)) continue;
    result[key] = cleanValue(item);
  }
  return result;
}

function ensureWorkspace(userId) {
  if (!listSessions(userId).length) createSessionForUser(userId, blankSession());
}

function authPayload(user, token) {
  ensureWorkspace(user.id);
  const current = userById(user.id) || user;
  return {
    ...(token ? { token } : {}),
    user: publicUser(current),
    sessions: listSessions(current.id),
    keyStatus: keyStatus(current.id),
    dueCount: dueMemoriesForUser(current.id).length,
  };
}

function credentials(body, registering = false) {
  const email = normalizeEmail(body?.email);
  const password = String(body?.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw httpError(400, "Enter a valid email address.");
  if (registering && password.length < 8) throw httpError(400, "Choose a password with at least 8 characters.");
  if (!password) throw httpError(400, "Enter your password.");
  if (password.length > 1024) throw httpError(400, "That password is too long.");
  return { email, password };
}

// Used to keep login timing similar when the email does not exist.
const DUMMY_PASSWORD_HASH = await hashPassword("miko-dummy-password-for-timing");

function readUserSettings(userId) {
  try {
    return cleanObject(JSON.parse(userById(userId)?.settings_json || "{}"));
  } catch {
    return {};
  }
}

async function googleClient(req) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw httpError(400, "Google sign-in is not configured on this server.");
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${req.protocol}://${req.get("host")}/api/auth/google/callback`;
  return { client: new OAuth2Client(clientId, clientSecret, redirectUri), clientId };
}

async function googleUser(claims) {
  if (!claims?.sub || !claims?.email || claims.email_verified === false) {
    throw httpError(400, "Google did not return a verified email account.");
  }
  const email = normalizeEmail(claims.email);
  let user = db.prepare("SELECT * FROM users WHERE google_sub = ?").get(claims.sub) || userByEmail(email);
  if (user) {
    db.prepare("UPDATE users SET google_sub = ?, picture = COALESCE(?, picture), name = CASE WHEN name = 'Student' THEN ? ELSE name END WHERE id = ?")
      .run(claims.sub, claims.picture || null, claims.name || "Student", user.id);
    user = userById(user.id);
  } else {
    user = createUser({ email, name: claims.name || "Student", googleSub: claims.sub, picture: claims.picture || null });
  }
  return user;
}

app.post("/api/auth/register", guardAuth, asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body, true);
  if (userByEmail(email)) throw httpError(409, "An account with this email already exists. Try signing in.");
  const name = String(req.body.name || "Student").trim().slice(0, 120) || "Student";
  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = createUser({ email, name, passwordHash });
    const workspace = req.body.workspace;
    if (workspace?.settings && typeof workspace.settings === "object") updateUserSettings(user.id, cleanObject(workspace.settings));
    if (Array.isArray(workspace?.sessions)) {
      for (const session of workspace.sessions.slice(0, 100)) importSessionForUser(user.id, session, false);
    }
    ensureWorkspace(user.id);
  } catch (error) {
    if (user) db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
    if (String(error?.code || "").startsWith("SQLITE_CONSTRAINT")) {
      throw httpError(409, "An account with this email already exists. Try signing in.");
    }
    throw error;
  }
  // Creating an account does not sign the student in. They sign in with the
  // same email and password next, which keeps registration and login separate.
  res.status(201).json({ ok: true, user: publicUser(userById(user.id)) });
}));

app.post("/api/auth/login", guardAuth, asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);
  const user = userByEmail(email);
  if (!user?.password_hash) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    throw httpError(401, "Invalid email or password.");
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    throw httpError(401, "Invalid email or password.");
  }
  const token = createAuthToken(user.id);
  res.json(authPayload(user, token));
}));

app.post("/api/auth/logout", requireAuth, (req, res) => {
  deleteAuthToken(req.authToken);
  res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => res.json(authPayload(req.user)));

app.patch("/api/auth/settings", requireAuth, (req, res) => {
  const settings = cleanObject(req.body?.settings || {});
  const current = readUserSettings(req.user.id);
  updateUserSettings(req.user.id, { ...current, ...settings });
  res.json({ settings: readUserSettings(req.user.id) });
});

app.get("/api/auth/google/url", asyncRoute(async (req, res) => {
  const { client } = await googleClient(req);
  const appUrl = process.env.APP_URL;
  const requestOrigin = req.get("origin");
  let returnTo = String(req.query.returnTo || appUrl || "");
  if (!returnTo) throw httpError(400, "Set APP_URL or provide a return URL for Google sign-in.");
  try {
    const parsed = new URL(returnTo);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("protocol");
    const expectedOrigin = appUrl ? new URL(appUrl).origin : requestOrigin;
    if (expectedOrigin && parsed.origin !== expectedOrigin) throw new Error("origin");
  } catch {
    throw httpError(400, "The Google return URL must be an allowed HTTP(S) app URL.");
  }
  const state = saveOAuthState(returnTo);
  const url = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["openid", "email", "profile"],
    state,
  });
  res.json({ url });
}));

app.get("/api/auth/google/callback", asyncRoute(async (req, res) => {
  const { client, clientId } = await googleClient(req);
  const returnTo = consumeOAuthState(String(req.query.state || ""));
  const tokens = await client.getToken(String(req.query.code || ""));
  if (!tokens.id_token) throw httpError(400, "Google did not return an ID token.");
  const verified = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
  const user = await googleUser(verified.getPayload());
  const token = createAuthToken(user.id);
  res.redirect(`${returnTo.split("#")[0]}#fp_token=${encodeURIComponent(token)}`);
}));

app.post("/api/auth/google/token", guardAuth, asyncRoute(async (req, res) => {
  const { client, clientId } = await googleClient(req);
  const verified = await client.verifyIdToken({ idToken: String(req.body?.idToken || ""), audience: clientId });
  const user = await googleUser(verified.getPayload());
  res.json(authPayload(user, createAuthToken(user.id)));
}));

app.use("/api", requireAuth);

app.put("/api/keys/:providerId", (req, res) => {
  const providerId = req.params.providerId;
  if (!providerIds().includes(providerId)) throw httpError(400, "Unknown provider.");
  const key = String(req.body?.key || "").trim();
  if (!key) {
    deleteStoredKey(req.user.id, providerId);
    return res.json({ providerId, status: null });
  }
  const masked = maskApiKey(key);
  putStoredKey(req.user.id, providerId, encryptApiKey(key), masked);
  res.json({ providerId, status: { masked, updatedAt: now() } });
});

app.post("/api/sessions", (req, res) => {
  const session = createSessionForUser(req.user.id, req.body || {});
  res.status(201).json({ session });
});

app.get("/api/sessions", (req, res) => res.json({ sessions: listSessions(req.user.id) }));

app.patch("/api/sessions/:id", (req, res) => {
  const session = ensureSession(req.user.id, req.params.id);
  const allowed = ["title", "topic", "level", "goal", "timeBudget", "mode", "messages", "memory", "problems", "sources", "focus", "started"];
  const patch = {};
  for (const key of allowed) if (Object.hasOwn(req.body || {}, key)) patch[key] = req.body[key];
  const updated = normalizeSession({ ...session, ...patch, id: session.id, createdAt: session.createdAt });
  res.json({ session: saveSession(req.user.id, updated) });
});

app.post("/api/sessions/:id/duplicate", (req, res) => {
  const source = ensureSession(req.user.id, req.params.id);
  const copy = normalizeSession({
    ...source,
    id: newId(),
    title: `${source.title} (copy)`,
    createdAt: now(),
    updatedAt: now(),
    messages: (source.messages || []).map((message) => ({ ...message, id: newId(), streaming: false })),
    memory: (source.memory || []).map((item) => ({ ...item, id: newId() })),
    problems: (source.problems || []).map((item) => ({ ...item, id: newId() })),
    sources: (source.sources || []).map((item) => ({ ...item, id: newId() })),
  });
  res.status(201).json({ session: saveSession(req.user.id, copy) });
});

app.delete("/api/sessions/:id", (req, res) => {
  deleteSession(req.user.id, req.params.id);
  res.json({ sessions: listSessions(req.user.id) });
});

app.post("/api/workspace/import", (req, res) => {
  if (!Array.isArray(req.body?.sessions)) throw httpError(400, "Expected a sessions array.");
  const imported = req.body.sessions.slice(0, 100).map((session) => importSessionForUser(req.user.id, session, false));
  res.json({ imported: imported.length, sessions: listSessions(req.user.id) });
});

app.delete("/api/messages/:id", (req, res) => {
  const session = findSessionByChild(req.user.id, "messages", req.params.id);
  if (!session) throw httpError(404, "Message not found.");
  session.messages = session.messages.filter((message) => message.id !== req.params.id);
  res.json({ ok: true, session: saveSession(req.user.id, session) });
});

const memoryKinds = new Set(["known", "gap", "misconception", "preference", "goal", "term"]);
const memorySources = new Set(["student", "tutor", "setup", "check", "auto"]);

app.post("/api/sessions/:sid/memory", (req, res) => {
  const session = ensureSession(req.user.id, req.params.sid);
  const kind = String(req.body?.kind || "");
  const text = String(req.body?.text || "").trim();
  const source = String(req.body?.source || "student");
  if (!memoryKinds.has(kind)) throw httpError(400, "Unknown memory type.");
  if (!text) throw httpError(400, "Memory text cannot be empty.");
  if (!memorySources.has(source)) throw httpError(400, "Unknown memory source.");
  const item = { id: newId(), kind, text: text.slice(0, 5000), source, createdAt: now(), reviews: 0 };
  session.memory = [item, ...(session.memory || [])];
  res.status(201).json({ session: saveSession(req.user.id, session) });
});

app.patch("/api/memories/:id", (req, res) => {
  const session = findSessionByChild(req.user.id, "memory", req.params.id);
  if (!session) throw httpError(404, "Memory not found.");
  const item = session.memory.find((entry) => entry.id === req.params.id);
  const allowed = ["kind", "text", "source", "settled", "nextReview", "intervalDays"];
  for (const key of allowed) if (Object.hasOwn(req.body || {}, key)) item[key] = req.body[key];
  if (!memoryKinds.has(item.kind)) throw httpError(400, "Unknown memory type.");
  res.json({ session: saveSession(req.user.id, session) });
});

app.post("/api/memories/:id/review", (req, res) => {
  const session = findSessionByChild(req.user.id, "memory", req.params.id);
  if (!session) throw httpError(404, "Memory not found.");
  const item = session.memory.find((entry) => entry.id === req.params.id);
  const recalled = Boolean(req.body?.recalled);
  const timestamp = now();
  const days = recalled ? (item.reviews === 0 ? 1 : item.reviews === 1 ? 4 : Math.round((item.intervalDays ?? 1) * 2.5)) : 0.5;
  Object.assign(item, {
    reviews: (item.reviews || 0) + 1,
    lastReview: timestamp,
    intervalDays: days,
    nextReview: timestamp + days * 86400_000,
    settled: recalled,
    kind: recalled ? "known" : item.kind,
  });
  saveSession(req.user.id, session);
  res.json({ item, session: getSession(req.user.id, session.id), dueCount: dueMemoriesForUser(req.user.id).length });
});

app.delete("/api/memories/:id", (req, res) => {
  const session = findSessionByChild(req.user.id, "memory", req.params.id);
  if (!session) throw httpError(404, "Memory not found.");
  session.memory = session.memory.filter((item) => item.id !== req.params.id);
  res.json({ session: saveSession(req.user.id, session) });
});

app.delete("/api/sessions/:sid/memory", (req, res) => {
  const session = ensureSession(req.user.id, req.params.sid);
  session.memory = [];
  res.json({ session: saveSession(req.user.id, session) });
});

app.get("/api/memories/due", (req, res) => res.json({ items: dueMemoriesForUser(req.user.id) }));

app.post("/api/sessions/:sid/problems", (req, res) => {
  const session = ensureSession(req.user.id, req.params.sid);
  if (!Array.isArray(req.body?.items)) throw httpError(400, "Expected a problems array.");
  const existing = new Set((session.problems || []).map((item) => item.text));
  const fresh = req.body.items.slice(0, 100).filter((item) => item && String(item.text || "").trim() && !existing.has(item.text))
    .map((item) => ({
      id: newId(),
      text: String(item.text).trim().slice(0, 10000),
      tier: Math.max(1, Math.min(3, Number(item.tier) || 1)),
      status: "untried",
      attempt: "",
      hints: [],
      createdAt: now(),
    }));
  session.problems = [...(session.problems || []), ...fresh];
  res.status(201).json({ session: saveSession(req.user.id, session) });
});

app.patch("/api/problems/:id", (req, res) => {
  const session = findSessionByChild(req.user.id, "problems", req.params.id);
  if (!session) throw httpError(404, "Problem not found.");
  const item = session.problems.find((entry) => entry.id === req.params.id);
  const allowed = ["text", "tier", "status", "attempt", "hints"];
  for (const key of allowed) if (Object.hasOwn(req.body || {}, key)) item[key] = req.body[key];
  if (!["untried", "attempted", "solved"].includes(item.status)) throw httpError(400, "Unknown problem status.");
  res.json({ session: saveSession(req.user.id, session) });
});

app.delete("/api/problems/:id", (req, res) => {
  const session = findSessionByChild(req.user.id, "problems", req.params.id);
  if (!session) throw httpError(404, "Problem not found.");
  session.problems = session.problems.filter((item) => item.id !== req.params.id);
  res.json({ session: saveSession(req.user.id, session) });
});

app.post("/api/sessions/:sid/sources", (req, res) => {
  const session = ensureSession(req.user.id, req.params.sid);
  const text = String(req.body?.text || "");
  if (!text.trim()) throw httpError(400, "Source text cannot be empty.");
  const source = {
    id: newId(),
    title: String(req.body?.title || "Untitled source").trim().slice(0, 240) || "Untitled source",
    text: text.slice(0, 2_000_000),
    chars: text.length,
    addedAt: now(),
  };
  session.sources = [...(session.sources || []), source];
  res.status(201).json({ session: saveSession(req.user.id, session) });
});

app.post("/api/sessions/:sid/sources/upload", upload.single("file"), asyncRoute(async (req, res) => {
  const session = ensureSession(req.user.id, req.params.sid);
  if (!req.file) throw httpError(400, "Choose a file to upload.");
  let text;
  if (req.file.mimetype === "application/pdf" || /\.pdf$/i.test(req.file.originalname)) {
    const parser = new PDFParse({ data: req.file.buffer });
    try {
      const parsed = await parser.getText();
      text = parsed.text || "";
    } finally {
      await parser.destroy();
    }
  } else {
    text = req.file.buffer.toString("utf8");
  }
  if (!text.trim()) throw httpError(400, "No selectable text was found. The file may be scanned images.");
  const title = String(req.body.title || req.file.originalname.replace(/\.[^.]+$/, "")).trim().slice(0, 240) || "Uploaded document";
  const source = { id: newId(), title, text: text.slice(0, 2_000_000), chars: text.length, addedAt: now() };
  session.sources = [...(session.sources || []), source];
  const saved = saveSession(req.user.id, session);
  res.status(201).json({ session: saved, chars: text.length });
}));

app.delete("/api/sources/:id", (req, res) => {
  const session = findSessionByChild(req.user.id, "sources", req.params.id);
  if (!session) throw httpError(404, "Source not found.");
  session.sources = session.sources.filter((item) => item.id !== req.params.id);
  res.json({ session: saveSession(req.user.id, session) });
});

function resolveProviderKey(req, providerId, supplied) {
  const suppliedKey = String(supplied || "").trim();
  if (suppliedKey) return suppliedKey;
  const stored = getStoredKey(req.user.id, providerId);
  if (stored) return decryptStoredKey(stored.encrypted_key);
  return environmentKey(providerId);
}

function decryptStoredKey(encoded) {
  // Imported lazily to keep the route module's public surface small.
  return decryptApiKey(encoded);
}

function requireProviderKey(req, providerId, supplied) {
  const key = resolveProviderKey(req, providerId, supplied);
  const provider = providerById(providerId);
  if (!key && provider.env) throw httpError(400, `Add a ${providerId} API key in Margin → API.`);
  return key;
}

app.post("/api/models", asyncRoute(async (req, res) => {
  const providerId = String(req.body?.providerId || "openai");
  if (!providerIds().includes(providerId)) throw httpError(400, "Unknown provider.");
  const key = requireProviderKey(req, providerId, req.body.key);
  const models = await listProviderModels({ providerId, key, customBaseUrl: req.body.customBaseUrl });
  res.json({ models });
}));

app.post("/api/test-connection", asyncRoute(async (req, res) => {
  const started = performance.now();
  const providerId = String(req.body?.providerId || "openai");
  if (!providerIds().includes(providerId)) throw httpError(400, "Unknown provider.");
  const key = requireProviderKey(req, providerId, req.body.key);
  const request = providerRequest({
    providerId,
    model: String(req.body.model || "gpt-4o-mini"),
    key,
    customBaseUrl: req.body.customBaseUrl,
    systemPrompt: "Reply with the single word: ready.",
    messages: [{ role: "user", content: "ping" }],
    temperature: 0,
    topP: 1,
    maxTokens: 24,
    stream: false,
  });
  const response = await fetchProvider(request);
  const text = await readProviderResponse(response, providerById(providerId));
  res.json({ ok: Boolean(text), ms: Math.round(performance.now() - started) });
}));

app.post("/api/chat/stream", asyncRoute(async (req, res) => {
  const body = req.body || {};
  const providerId = String(body.providerId || "openai");
  if (!providerIds().includes(providerId)) throw httpError(400, "Unknown provider.");
  const session = ensureSession(req.user.id, body.sessionId);
  const action = ["send", "open", "regenerate", "edit"].includes(body.action) ? body.action : "send";
  const key = requireProviderKey(req, providerId, body.key);
  const provider = providerById(providerId);
  const startedAt = performance.now();
  const controller = new AbortController();
  const onClose = () => { if (!res.writableEnded) controller.abort(); };
  res.on("close", onClose);
  let working;
  let assistantId;
  let output = "";
  let request;
  const sendEvent = (event) => {
    if (!res.writableEnded && !controller.signal.aborted) res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    working = normalizeSession(session);
    working.messages = (working.messages || []).filter((message) => !message.streaming);
    assistantId = newId();
    const timestamp = now();
    if (action === "send" || action === "open") {
      const text = String(body.text || "");
      const attachments = Array.isArray(body.attachments) ? body.attachments : [];
      if (!text.trim() && !attachments.length) throw httpError(400, "Write a message or attach an image first.");
      working.messages.push({
        id: newId(), role: "user", content: text, createdAt: timestamp,
        attachments: attachments.length ? attachments : undefined,
        replyTo: body.replyTo || undefined, hidden: action === "open" ? true : undefined,
      });
    } else if (action === "edit") {
      const index = working.messages.findIndex((message) => message.id === body.messageId);
      if (index < 0) throw httpError(404, "Message not found.");
      working.messages[index] = { ...working.messages[index], content: String(body.text || "") };
      working.messages = working.messages.slice(0, index + 1);
    } else {
      while (working.messages.length && working.messages.at(-1).role === "assistant") working.messages.pop();
    }
    working.messages.push({ id: assistantId, role: "assistant", content: "", createdAt: timestamp, streaming: true, model: body.model });
    working.started = true;
    working = saveSession(req.user.id, working);

    const history = working.messages.filter((message) => !message.streaming);
    request = providerRequest({
      providerId,
      model: String(body.model || "gpt-4o-mini"),
      key,
      customBaseUrl: body.customBaseUrl,
      systemPrompt: body.systemPrompt || "You are Doraemon, a warm, patient blue robot-cat study companion. Answer the student directly and clearly. Explain the why, keep encouragement gentle, and never invent facts or claim fictional gadgets are real tools.",
      messages: history,
      temperature: Number(body.temperature ?? 0.6),
      topP: Number(body.topP ?? 1),
      maxTokens: Number(body.maxTokens ?? 8192),
      stream: Boolean(body.stream),
    });
    const response = await fetchProvider(request, controller.signal);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    const text = await readProviderResponse(response, provider, (delta) => {
      output += delta;
      sendEvent({ type: "delta", text: delta });
    });
    output = text;
    const savedAssistant = {
      id: assistantId,
      role: "assistant",
      content: text,
      createdAt: now(),
      model: body.model,
      streaming: false,
      request: { url: request.url, body: request.body },
      stats: {
        ms: Math.max(1, Math.round(performance.now() - startedAt)),
        chars: text.length,
        tokens: Math.max(1, Math.round(text.length / 3.8)),
        tps: Math.round((Math.max(1, Math.round(text.length / 3.8)) / Math.max(0.05, (performance.now() - startedAt) / 1000)) * 10) / 10,
      },
    };
    working.messages = working.messages.map((message) => message.id === assistantId ? savedAssistant : message);
    const saved = saveSession(req.user.id, working);
    sendEvent({ type: "done", session: saved });
    res.end();
  } catch (error) {
    if (working && assistantId) {
      working.messages = working.messages.map((message) => message.id === assistantId ? {
        ...message,
        content: output,
        streaming: false,
        stopped: controller.signal.aborted || error?.name === "AbortError",
        error: controller.signal.aborted ? undefined : String(error?.message || error),
      } : message);
      try { saveSession(req.user.id, working); } catch { /* best effort */ }
    }
    if (res.headersSent) {
      if (!controller.signal.aborted) sendEvent({ type: "error", message: String(error?.message || error) });
      res.end();
    } else {
      throw error;
    }
  } finally {
    res.off("close", onClose);
  }
}));

app.post("/api/images/generate", asyncRoute(async (req, res) => {
  const providerId = String(req.body?.providerId || "openai");
  if (!providerIds().includes(providerId)) throw httpError(400, "Unknown provider.");
  const key = requireProviderKey(req, providerId, req.body.key);
  const visual = await generateProviderImage({
    providerId,
    key,
    customBaseUrl: req.body.customBaseUrl,
    model: req.body.model,
    prompt: req.body.prompt,
  });
  let session = null;
  if (req.body.sessionId) {
    const current = ensureSession(req.user.id, req.body.sessionId);
    const prompt = String(req.body.prompt || "");
    current.messages = [...(current.messages || []),
      { id: newId(), role: "user", content: `Illustrate: ${prompt}`, createdAt: now() },
      { id: newId(), role: "assistant", content: visual.kind === "svg" && visual.svg ? `\`\`\`svg\n${visual.svg}\n\`\`\`` : `![${prompt.replace(/[\[\]]/g, "")}](${visual.dataUrl})`, createdAt: now() + 1, model: visual.model },
    ];
    session = saveSession(req.user.id, current);
  }
  res.json({ ...visual, providerId, session });
}));

const TTS_FORMATS = new Map([
  ["mp3", "audio/mpeg"],
  ["wav", "audio/wav"],
  ["opus", "audio/ogg"],
]);
const DEFAULT_VOICE_ID = "83db483434e2412099047e34c58fc53c";

app.post("/api/tts", ttsLimiter, asyncRoute(async (req, res) => {
  const fishKey = String(process.env.FISH_API_KEY || "").trim();
  if (!fishKey) throw httpError(503, "Voice synthesis is not configured on this server.");

  const text = String(req.body?.text || "").trim();
  if (!text) throw httpError(400, "Text is required for voice synthesis.");
  if (text.length > 1000) throw httpError(400, "Voice text must be 1000 characters or fewer.");

  const requestedFormat = String(req.body?.format || "mp3").trim().toLowerCase();
  const contentType = TTS_FORMATS.get(requestedFormat);
  if (!contentType) throw httpError(400, "Unsupported audio format.");

  const rawRef = String(req.body?.reference_id || DEFAULT_VOICE_ID).trim();
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(rawRef)) throw httpError(400, "Invalid voice reference ID.");

  const upstream = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${fishKey}`,
      "Content-Type": "application/json",
      model: "s2.1-pro-free",
    },
    body: JSON.stringify({ text, reference_id: rawRef, format: requestedFormat }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!upstream.ok) {
    throw new ProviderError(`Voice provider error (${upstream.status}).`, 502);
  }
  const audio = Buffer.from(await upstream.arrayBuffer());
  res.setHeader("Content-Type", contentType);
  res.send(audio);
}));

// When deployed together, serve the production frontend from the same origin.
const distPath = path.resolve("dist");
if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api/")) return res.sendFile(path.join(distPath, "index.html"));
    next();
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) return res.end();
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE"
      ? "The uploaded file is too large (20 MB max)."
      : "The uploaded file could not be processed.";
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: message });
  }
  const status = Number(error.status) || Number(error.statusCode) || (error instanceof ProviderError ? 502 : 500);
  if (status >= 500) console.error(error);
  // Never expose internals of unexpected errors to clients.
  const message = status < 500 || error instanceof ProviderError
    ? String(error.message || error).slice(0, 1000)
    : "Something went wrong on the server. Please try again.";
  res.status(status).json({ error: message });
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => console.log(`Doraemon backend listening on http://0.0.0.0:${port}`));
}

export { app, closeDatabase };
