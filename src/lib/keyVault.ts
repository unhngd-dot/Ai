/**
 * Browser-direct API keys, encrypted at rest.
 *
 * Keys used to live in plaintext inside the localStorage workspace blob
 * ("first-principles-v1"), where any localStorage dump — a shared machine,
 * a browser-profile backup, a stray XSS elsewhere on the origin — exposed
 * every provider key verbatim.
 *
 * Now the blob carries no keys at all. Browser keys are AES-256-GCM
 * encrypted under a non-extractable CryptoKey kept in IndexedDB, so a
 * localStorage-only leak yields ciphertext. (Code running in this origin
 * can still ask the key to decrypt — that is inherent to browser-direct
 * mode; the server vault remains the right answer on shared machines.)
 *
 * Where IndexedDB/WebCrypto is unavailable the fallback is sessionStorage
 * (tab-scoped, cleared on close) rather than persistent plaintext.
 * Legacy plaintext keys found in the old blob are migrated on first load
 * and scrubbed when the store next persists the blob without them.
 */

const DB_NAME = "fp-keyvault";
const STORE = "kv";
const CRYPTO_KEY_ID = "cryptoKey";
const VAULT_ID = "vault";
const SESSION_KEY = "fp-browser-keys-session";

export interface VaultPayload {
  v: 1;
  iv: string;
  ct: string;
}

const nonEmpty = (keys: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(keys).filter(([, v]) => typeof v === "string" && v.trim() !== ""));

/* ---------------- pure helpers (unit-tested) ---------------- */

export function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Pulls legacy plaintext keys out of an old workspace blob, if present. */
export function extractLegacyKeys(rawBlob: string | null | undefined): Record<string, string> {
  if (!rawBlob) return {};
  try {
    const parsed = JSON.parse(rawBlob) as { keys?: unknown };
    if (!parsed || typeof parsed !== "object" || !parsed.keys || typeof parsed.keys !== "object") return {};
    const out: Record<string, string> = {};
    for (const [pid, value] of Object.entries(parsed.keys as Record<string, unknown>)) {
      if (typeof value === "string" && value.trim() !== "") out[pid] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** Returns the legacy workspace blob JSON with any plaintext `keys` field removed, or null if unchanged. */
export function scrubLegacyKeysJson(rawBlob: string | null | undefined): string | null {
  if (!rawBlob) return null;
  try {
    const parsed = JSON.parse(rawBlob) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !("keys" in parsed)) return null;
    delete parsed.keys;
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

export async function encryptKeys(
  keys: Record<string, string>,
  cryptoKey: CryptoKey,
): Promise<VaultPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(nonEmpty(keys)));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, data);
  return { v: 1, iv: encodeBase64(iv), ct: encodeBase64(new Uint8Array(ct)) };
}

export async function decryptKeys(payload: VaultPayload, cryptoKey: CryptoKey): Promise<Record<string, string>> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decodeBase64(payload.iv) as BufferSource },
    cryptoKey,
    decodeBase64(payload.ct) as BufferSource,
  );
  const parsed = JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [pid, value] of Object.entries(parsed ?? {})) {
    if (typeof value === "string" && value.trim() !== "") out[pid] = value;
  }
  return out;
}

/* ---------------- IndexedDB storage layer ---------------- */

function idbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && typeof crypto !== "undefined" && !!crypto.subtle;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet<T>(db: IDBDatabase, id: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, id: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readwrite").objectStore(STORE).put(value, id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function idbDelete(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deviceCryptoKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>(db, CRYPTO_KEY_ID);
  if (existing) return existing;
  const fresh = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
  await idbPut(db, CRYPTO_KEY_ID, fresh);
  return fresh;
}

function sessionAvailable(): boolean {
  try {
    return typeof sessionStorage !== "undefined";
  } catch {
    return false;
  }
}

function readSessionKeys(): Record<string, string> {
  if (!sessionAvailable()) return {};
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return nonEmpty(
      Object.fromEntries(Object.entries(parsed ?? {}).filter(([, v]) => typeof v === "string")) as Record<string, string>,
    );
  } catch {
    return {};
  }
}

function writeSessionKeys(keys: Record<string, string>): void {
  if (!sessionAvailable()) return;
  try {
    const clean = nonEmpty(keys);
    if (Object.keys(clean).length) sessionStorage.setItem(SESSION_KEY, JSON.stringify(clean));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode / quota — keys simply won't persist */
  }
}

/* ---------------- public API ---------------- */

/**
 * Loads browser keys: encrypted vault first, then legacy plaintext from
 * the old blob (migrated into the vault), then the session fallback.
 */
export async function loadBrowserKeys(legacyRawBlob: string | null): Promise<Record<string, string>> {
  const legacy = extractLegacyKeys(legacyRawBlob);
  if (idbAvailable()) {
    try {
      const db = await openDb();
      const payload = await idbGet<VaultPayload>(db, VAULT_ID);
      if (payload?.v === 1 && typeof payload.iv === "string" && typeof payload.ct === "string") {
        const cryptoKey = await deviceCryptoKey(db);
        try {
          return await decryptKeys(payload, cryptoKey);
        } catch {
          /* corrupted payload or rotated key — fall through to legacy/session */
        }
      }
      if (Object.keys(legacy).length) {
        try {
          await idbPut(db, VAULT_ID, await encryptKeys(legacy, await deviceCryptoKey(db)));
        } catch {
          writeSessionKeys(legacy);
        }
        return legacy;
      }
      return readSessionKeys();
    } catch {
      /* IndexedDB blocked (private mode etc.) — fall through */
    }
  }
  if (Object.keys(legacy).length) {
    writeSessionKeys(legacy);
    return legacy;
  }
  return readSessionKeys();
}

/** Persists browser keys encrypted (or session-only as a last resort). */
export async function saveBrowserKeys(keys: Record<string, string>): Promise<void> {
  const clean = nonEmpty(keys);
  if (idbAvailable()) {
    try {
      const db = await openDb();
      if (!Object.keys(clean).length) {
        await idbDelete(db, VAULT_ID);
        writeSessionKeys({});
        return;
      }
      await idbPut(db, VAULT_ID, await encryptKeys(clean, await deviceCryptoKey(db)));
      writeSessionKeys({});
      return;
    } catch {
      /* fall through to session storage */
    }
  }
  writeSessionKeys(clean);
}

/** Removes every stored browser key (used by "erase local data"). */
export async function clearBrowserKeys(): Promise<void> {
  writeSessionKeys({});
  if (!idbAvailable()) return;
  try {
    const db = await openDb();
    await idbDelete(db, VAULT_ID);
    await idbDelete(db, CRYPTO_KEY_ID);
  } catch {
    /* already gone */
  }
}
