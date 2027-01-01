// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const vaultState = vi.hoisted(() => ({
  saved: {} as Record<string, string>,
}));

vi.mock("./keyVault", async () => {
  const actual = await vi.importActual<typeof import("./keyVault")>("./keyVault");
  return {
    ...actual,
    loadBrowserKeys: vi.fn(async () => ({ ...vaultState.saved })),
    saveBrowserKeys: vi.fn(async (keys: Record<string, string>) => {
      vaultState.saved = { ...keys };
    }),
    clearBrowserKeys: vi.fn(async () => {
      vaultState.saved = {};
    }),
  };
});

describe("storage encrypted key vault integration", () => {
  beforeEach(() => {
    vi.resetModules();
    vaultState.saved = {};
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("migrates legacy localStorage keys into keyVault and scrubs plaintext blobs", async () => {
    window.localStorage.setItem(
      "first-principles-v1",
      JSON.stringify({ sessions: [], keys: { openai: "sk-from-v1", gemini: "AIza-from-v1" } }),
    );
    window.localStorage.setItem(
      "doraemon.keys.v2",
      JSON.stringify({ gemini: "AIza-from-v2", groq: "gsk_from_v2" }),
    );

    const storage = await import("./storage");
    await storage.hydrateBrowserKeys();

    expect(storage.getProviderApiKey("openai")).toBe("sk-from-v1");
    expect(storage.getProviderApiKey("gemini")).toBe("AIza-from-v2");
    expect(storage.getProviderApiKey("groq")).toBe("gsk_from_v2");
    expect(vaultState.saved).toEqual({
      openai: "sk-from-v1",
      gemini: "AIza-from-v2",
      groq: "gsk_from_v2",
    });

    // Plaintext localStorage entries must be removed/scrubbed.
    expect(window.localStorage.getItem("doraemon.keys.v2")).toBeNull();
    const scrubbedV1 = window.localStorage.getItem("first-principles-v1") || "";
    expect(scrubbedV1).not.toContain("sk-from-v1");
    expect(scrubbedV1).not.toContain("AIza-from-v1");
  });

  it("never writes newly saved API keys to localStorage in plaintext", async () => {
    const storage = await import("./storage");
    await storage.hydrateBrowserKeys();

    const next = storage.saveLocalSettings({
      setApiKey: { providerId: "nvidia", apiKey: "nvapi-super-secret-123" },
    });
    await storage.flushBrowserKeySaves();

    expect(next.configuredProviders.nvidia?.hasKey).toBe(true);
    expect(vaultState.saved.nvidia).toBe("nvapi-super-secret-123");
    expect(window.localStorage.getItem("doraemon.keys.v2")).toBeNull();
    const allLocalStorage = JSON.stringify(window.localStorage);
    expect(allLocalStorage).not.toContain("nvapi-super-secret-123");
  });

  it("preserves key edits made while hydration is still in flight", async () => {
    const keyVault = await import("./keyVault");
    let releaseLoad!: (val: Record<string, string>) => void;
    vi.mocked(keyVault.loadBrowserKeys).mockImplementationOnce(
      () => new Promise((resolve) => { releaseLoad = resolve; }),
    );

    const storage = await import("./storage");
    const hydration = storage.hydrateBrowserKeys();
    storage.saveLocalSettings({ setApiKey: { providerId: "openai", apiKey: "sk-new-race" } });

    releaseLoad({ openai: "sk-old-vault", groq: "gsk_existing" });
    await hydration;

    expect(storage.getProviderApiKey("openai")).toBe("sk-new-race");
    expect(storage.getProviderApiKey("groq")).toBe("gsk_existing");
    expect(vaultState.saved).toEqual({ openai: "sk-new-race", groq: "gsk_existing" });
  });
});
