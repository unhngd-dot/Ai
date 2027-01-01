import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);
const databasePath = process.env.DATABASE_PATH || path.resolve(process.env.DATA_DIR || "data", "miko.db");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");
db.pragma("synchronous = NORMAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password_hash TEXT,
    picture TEXT,
    google_sub TEXT UNIQUE,
    settings_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_tokens_user ON auth_tokens(user_id);
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id, updated_at);
  CREATE TABLE IF NOT EXISTS api_keys (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id TEXT NOT NULL,
    encrypted_key TEXT NOT NULL,
    masked TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, provider_id)
  );
  CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    return_to TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_tokens_expires ON auth_tokens(expires_at);
  CREATE INDEX IF NOT EXISTS oauth_states_expires ON oauth_states(expires_at);
`);

export const newId = () => crypto.randomUUID();
export const now = () => Date.now();

/** Removes expired sessions and OAuth states so the tables do not grow forever. */
export function purgeExpiredAuthData() {
  const timestamp = now();
  db.prepare("DELETE FROM auth_tokens WHERE expires_at <= ?").run(timestamp);
  db.prepare("DELETE FROM oauth_states WHERE expires_at <= ?").run(timestamp);
}

purgeExpiredAuthData();

export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${Buffer.from(derived).toString("base64")}`;
}

export async function verifyPassword(password, encoded) {
  if (!encoded || !encoded.startsWith("scrypt$")) return false;
  const [, salt64, hash64] = encoded.split("$");
  if (!salt64 || !hash64) return false;
  try {
    const expected = Buffer.from(hash64, "base64");
    const derived = Buffer.from(await scrypt(password, Buffer.from(salt64, "base64"), expected.length, {
      N: 16384,
      r: 8,
      p: 1,
    }));
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

export function publicUser(row) {
  let settings = {};
  try {
    settings = JSON.parse(row.settings_json || "{}");
  } catch {
    settings = {};
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture || undefined,
    hasGoogle: Boolean(row.google_sub),
    settings,
  };
}

export function userByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(normalizeEmail(email));
}

export function userById(id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export function createUser({ email, name, passwordHash = null, googleSub = null, picture = null }) {
  const row = {
    id: newId(),
    email: normalizeEmail(email),
    name: String(name || "Student").trim().slice(0, 120) || "Student",
    password_hash: passwordHash,
    picture,
    google_sub: googleSub,
    created_at: now(),
  };
  db.prepare(`INSERT INTO users (id, email, name, password_hash, picture, google_sub, created_at)
    VALUES (@id, @email, @name, @password_hash, @picture, @google_sub, @created_at)`).run(row);
  return userById(row.id);
}

export function updateUserSettings(userId, settings) {
  db.prepare("UPDATE users SET settings_json = ? WHERE id = ?").run(JSON.stringify(settings || {}), userId);
  return userById(userId);
}

export function createAuthToken(userId) {
  purgeExpiredAuthData();
  const token = crypto.randomBytes(32).toString("base64url");
  const created = now();
  db.prepare("INSERT INTO auth_tokens (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .run(hashToken(token), userId, created, created + 30 * 86400_000);
  return token;
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

export function deleteAuthToken(token) {
  if (token) db.prepare("DELETE FROM auth_tokens WHERE token_hash = ?").run(hashToken(token));
}

export function tokenFromRequest(req) {
  const header = req.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  const cookie = req.headers.cookie || "";
  const match = /(?:^|;\s*)miko_token=([^;]+)/.exec(cookie);
  return match ? decodeURIComponent(match[1]) : "";
}

export function authenticateRequest(req) {
  const token = tokenFromRequest(req);
  if (!token) return null;
  const row = db.prepare(`SELECT u.*, t.token_hash FROM users u
    JOIN auth_tokens t ON t.user_id = u.id
    WHERE t.token_hash = ? AND t.expires_at > ?`).get(hashToken(token), now());
  if (!row) return null;
  return { user: row, token };
}

export function blankSession(title = "Untitled study") {
  const timestamp = now();
  return {
    id: newId(),
    title: String(title || "Untitled study").slice(0, 240),
    topic: "",
    level: "",
    goal: "",
    timeBudget: "",
    mode: "chat",
    messages: [],
    memory: [],
    problems: [],
    sources: [],
    createdAt: timestamp,
    updatedAt: timestamp,
    started: false,
  };
}

function stringField(value, fallback = "", max = 10000) {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

function arrayField(value) {
  return Array.isArray(value) ? value : [];
}

export function normalizeSession(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) input = {};
  const base = blankSession(stringField(input.title, "Untitled study", 240));
  const session = {
    ...base,
    ...input,
    id: stringField(input.id, base.id, 120) || base.id,
    title: stringField(input.title, base.title, 240),
    topic: stringField(input.topic, "", 2000),
    level: stringField(input.level, "", 4000),
    goal: stringField(input.goal, "", 4000),
    timeBudget: stringField(input.timeBudget, "", 1000),
    // Legacy exam sessions become Direct answers sessions.
    mode: input.mode === "understanding" ? "understanding" : "chat",
    messages: arrayField(input.messages),
    memory: arrayField(input.memory),
    problems: arrayField(input.problems),
    sources: arrayField(input.sources),
    createdAt: Number.isFinite(input.createdAt) ? input.createdAt : base.createdAt,
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : now(),
    started: Boolean(input.started),
  };
  delete session.examStyle;
  if (typeof session.focus === "string") session.focus = session.focus.slice(0, 2000);
  else delete session.focus;
  return session;
}

function sessionRow(id) {
  return db.prepare("SELECT * FROM sessions WHERE id = ?").get(id);
}

export function getSession(userId, id) {
  const row = db.prepare("SELECT * FROM sessions WHERE id = ? AND user_id = ?").get(id, userId);
  if (!row) return null;
  return normalizeSession(JSON.parse(row.data_json));
}

export function listSessions(userId) {
  return db.prepare("SELECT data_json FROM sessions WHERE user_id = ? ORDER BY updated_at DESC").all(userId)
    .map((row) => normalizeSession(JSON.parse(row.data_json)));
}

export function saveSession(userId, session) {
  const existing = sessionRow(session.id);
  if (existing && existing.user_id !== userId) throw httpError(404, "Study not found.");
  const timestamp = now();
  const saved = normalizeSession({ ...session, id: session.id, updatedAt: timestamp });
  db.prepare(`INSERT INTO sessions (id, user_id, data_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`)
    .run(session.id, userId, JSON.stringify(saved), saved.createdAt || timestamp, timestamp);
  return saved;
}

export function deleteSession(userId, id) {
  const result = db.prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?").run(id, userId);
  if (!result.changes) throw httpError(404, "Study not found.");
}

export function createSessionForUser(userId, input = {}) {
  const session = normalizeSession(input);
  if (sessionRow(session.id)) session.id = newId();
  return saveSession(userId, session);
}

export function importSessionForUser(userId, input = {}, replace = false) {
  const session = normalizeSession(input);
  const existing = sessionRow(session.id);
  if (existing && existing.user_id !== userId) session.id = newId();
  if (existing && existing.user_id === userId && !replace) session.id = newId();
  return saveSession(userId, session);
}

export function ensureSession(userId, id) {
  const session = getSession(userId, id);
  if (!session) throw httpError(404, "Study not found.");
  return session;
}

export function findSessionByChild(userId, collection, id) {
  for (const session of listSessions(userId)) {
    if (arrayField(session[collection]).some((item) => item && item.id === id)) return session;
  }
  return null;
}

export function dueMemories(userId) {
  const timestamp = now();
  const items = [];
  for (const session of listSessions(userId)) {
    for (const item of arrayField(session.memory)) {
      if (!item.settled || (item.nextReview && item.nextReview <= timestamp)) {
        items.push({ ...item, sessionId: session.id, sessionTopic: session.topic || session.title });
      }
    }
  }
  return items;
}

export function keyStatus(userId) {
  return Object.fromEntries(db.prepare("SELECT provider_id, masked, updated_at FROM api_keys WHERE user_id = ?").all(userId)
    .map((row) => [row.provider_id, { masked: row.masked, updatedAt: row.updated_at }]));
}

export function getStoredKey(userId, providerId) {
  return db.prepare("SELECT * FROM api_keys WHERE user_id = ? AND provider_id = ?").get(userId, providerId);
}

export function putStoredKey(userId, providerId, encryptedKey, masked) {
  db.prepare(`INSERT INTO api_keys (user_id, provider_id, encrypted_key, masked, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, provider_id) DO UPDATE SET encrypted_key = excluded.encrypted_key,
      masked = excluded.masked, updated_at = excluded.updated_at`)
    .run(userId, providerId, encryptedKey, masked, now());
}

export function deleteStoredKey(userId, providerId) {
  db.prepare("DELETE FROM api_keys WHERE user_id = ? AND provider_id = ?").run(userId, providerId);
}

let ephemeralEncryptionKey;
function encryptionKey() {
  const configured = String(process.env.KEY_ENCRYPTION_KEY || process.env.AUTH_SECRET || "").trim();
  if (configured) {
    const base64 = Buffer.from(configured, "base64");
    if (base64.length === 32 && /^[A-Za-z0-9+/=]+$/.test(configured)) return base64;
    return crypto.createHash("sha256").update(configured).digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("KEY_ENCRYPTION_KEY or AUTH_SECRET must be set in production to encrypt stored API keys.");
  }
  if (!ephemeralEncryptionKey) {
    ephemeralEncryptionKey = crypto.randomBytes(32);
    console.warn("WARNING: KEY_ENCRYPTION_KEY or AUTH_SECRET is not set; saved API keys will not survive a server restart.");
  }
  return ephemeralEncryptionKey;
}

export function encryptApiKey(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64")).join(".");
}

export function decryptApiKey(encoded) {
  try {
    const parts = String(encoded).split(".");
    if (parts.length !== 3) throw new Error("malformed");
    const [iv64, tag64, data64] = parts;
    const iv = Buffer.from(iv64, "base64");
    const tag = Buffer.from(tag64, "base64");
    if (iv.length !== 12 || tag.length !== 16) throw new Error("invalid-length");
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(data64, "base64")), decipher.final()]).toString("utf8");
  } catch (error) {
    if (error?.message?.includes("must be set in production")) throw error;
    throw httpError(503, "The saved key could not be decrypted. Set the same KEY_ENCRYPTION_KEY on this server and save the key again.");
  }
}

export function maskApiKey(value) {
  const text = String(value || "");
  if (text.length <= 8) return "••••";
  return `${text.slice(0, 4)}${"•".repeat(8)}${text.slice(-4)}`;
}

export function saveOAuthState(returnTo) {
  purgeExpiredAuthData();
  const state = crypto.randomBytes(24).toString("base64url");
  db.prepare("INSERT INTO oauth_states (state, return_to, expires_at) VALUES (?, ?, ?)")
    .run(state, returnTo, now() + 10 * 60_000);
  return state;
}

export function consumeOAuthState(state) {
  const row = db.prepare("SELECT * FROM oauth_states WHERE state = ? AND expires_at > ?").get(state, now());
  if (!row) throw httpError(400, "Google sign-in expired. Please try again.");
  db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
  return row.return_to;
}

export function closeDatabase() {
  db.close();
}
