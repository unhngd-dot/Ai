import { describe, expect, it } from "vitest";
import {
  decryptKeys,
  encodeBase64,
  decodeBase64,
  encryptKeys,
  extractLegacyKeys,
  scrubLegacyKeysJson,
} from "./keyVault";

async function testKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

describe("extractLegacyKeys", () => {
  it("pulls string keys out of a legacy blob and drops empties/junk", () => {
    const blob = JSON.stringify({ sessions: [], keys: { openai: "sk-1", groq: "", mistral: 42 } });
    expect(extractLegacyKeys(blob)).toEqual({ openai: "sk-1" });
  });

  it("returns {} for missing or malformed blobs", () => {
    expect(extractLegacyKeys(null)).toEqual({});
    expect(extractLegacyKeys(undefined)).toEqual({});
    expect(extractLegacyKeys("not json")).toEqual({});
    expect(extractLegacyKeys(JSON.stringify({ sessions: [] }))).toEqual({});
  });
});

describe("scrubLegacyKeysJson", () => {
  it("removes plaintext keys while keeping the rest of the blob intact", () => {
    const blob = JSON.stringify({ sessions: [{ id: "s1" }], keys: { openai: "sk-secret" } });
    const scrubbed = scrubLegacyKeysJson(blob);
    expect(scrubbed).not.toBeNull();
    expect(scrubbed).not.toContain("sk-secret");
    expect(JSON.parse(scrubbed!)).toEqual({ sessions: [{ id: "s1" }] });
  });

  it("returns null when no keys field exists or input is malformed", () => {
    expect(scrubLegacyKeysJson(null)).toBeNull();
    expect(scrubLegacyKeysJson("not json")).toBeNull();
    expect(scrubLegacyKeysJson(JSON.stringify({ sessions: [] }))).toBeNull();
  });
});

describe("encryptKeys/decryptKeys", () => {
  it("round-trips provider keys", async () => {
    const key = await testKey();
    const payload = await encryptKeys({ openai: "sk-test-123", groq: "gsk_abc" }, key);
    expect(payload.v).toBe(1);
    expect(payload.ct).not.toContain("sk-test-123");
    await expect(decryptKeys(payload, key)).resolves.toEqual({ openai: "sk-test-123", groq: "gsk_abc" });
  });

  it("drops empty keys before encrypting", async () => {
    const key = await testKey();
    const payload = await encryptKeys({ openai: "sk-1", groq: "  " }, key);
    await expect(decryptKeys(payload, key)).resolves.toEqual({ openai: "sk-1" });
  });

  it("rejects when decrypted under the wrong key", async () => {
    const payload = await encryptKeys({ openai: "sk-1" }, await testKey());
    await expect(decryptKeys(payload, await testKey())).rejects.toThrow();
  });
});

describe("base64 helpers", () => {
  it("round-trip arbitrary bytes", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 128, 64]);
    expect(decodeBase64(encodeBase64(bytes))).toEqual(bytes);
  });
});
