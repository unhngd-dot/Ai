import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Server,
  Trash2,
  X,
} from "lucide-react";
import { AI_PROVIDERS, getProvider } from "@/lib/providers";
import { fetchLiveProviderModels } from "@/lib/clientAi";
import {
  flushBrowserKeySaves,
  getProviderApiKey,
  hydrateBrowserKeys,
  saveLocalFetchedModels,
} from "@/lib/storage";
import type { WorkspaceSettings } from "@/lib/types";
import { cn } from "@/lib/cn";

export interface ModelPickerModalProps {
  open: boolean;
  onClose: () => void;
  settings: WorkspaceSettings;
  onSettingsUpdated: (next: WorkspaceSettings) => void;
  onUpdateSettings: (patch: Record<string, unknown>) => void;
  onReady?: () => void;
  promptNotice?: string | null;
}

const MODEL_PAGE_SIZE = 60;

export function ModelPickerModal({
  open,
  onClose,
  settings,
  onSettingsUpdated,
  onUpdateSettings,
  onReady,
  promptNotice,
}: ModelPickerModalProps) {
  const [selectedProviderId, setSelectedProviderId] = useState(settings.providerId || "gemini");
  const [selectedModelId, setSelectedModelId] = useState(settings.modelId || "gemini-2.5-flash");
  const [modelSearch, setModelSearch] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [keyEditorOpen, setKeyEditorOpen] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState(settings.customBaseUrl || "http://localhost:11434/v1");
  const [fetching, setFetching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [visibleModelCount, setVisibleModelCount] = useState(MODEL_PAGE_SIZE);

  const keyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const initialProvider = getProvider(settings.providerId);
    setSelectedProviderId(settings.providerId || "gemini");
    setSelectedModelId(settings.modelId || "gemini-2.5-flash");
    setCustomUrlInput(settings.customBaseUrl || "http://localhost:11434/v1");
    setModelSearch("");
    setApiKeyInput("");
    setShowKey(false);
    setKeyEditorOpen(initialProvider.needsKey && !settings.configuredProviders[initialProvider.id]?.hasKey);
    setVisibleModelCount(MODEL_PAGE_SIZE);
    setError(null);
    setStatusNote(null);
  }, [open, settings.providerId, settings.modelId, settings.customBaseUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const provider = useMemo(() => getProvider(selectedProviderId), [selectedProviderId]);
  const providerStatus = settings.configuredProviders[provider.id];
  const hasSavedKey = Boolean(providerStatus?.hasKey);
  const keyAvailable = !provider.needsKey || hasSavedKey || Boolean(apiKeyInput.trim());

  // Key hydration can finish after the dialog opens. Close only the editor
  // chrome; an in-progress replacement key remains visible and untouched.
  useEffect(() => {
    if (open && hasSavedKey) setKeyEditorOpen(false);
  }, [open, hasSavedKey, provider.id]);

  const allModels = useMemo(() => {
    const fetched = settings.fetchedModels?.[provider.id] ?? [];
    const map = new Map<string, { id: string; label: string; badge?: string; live?: boolean }>();

    for (const fm of fetched) {
      map.set(fm.id, { id: fm.id, label: fm.label || fm.id, badge: "Live", live: true });
    }
    for (const cm of provider.models) {
      if (!map.has(cm.id)) {
        map.set(cm.id, { id: cm.id, label: cm.label, badge: cm.badge });
      } else {
        const existing = map.get(cm.id)!;
        map.set(cm.id, { ...existing, badge: cm.badge ? `${cm.badge} · Verified` : "Verified" });
      }
    }
    return Array.from(map.values());
  }, [provider, settings.fetchedModels]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return allModels;
    return allModels.filter(
      (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q),
    );
  }, [allModels, modelSearch]);

  const exactMatchExists = useMemo(() => {
    const q = modelSearch.trim();
    if (!q) return true;
    return allModels.some((m) => m.id.toLowerCase() === q.toLowerCase());
  }, [allModels, modelSearch]);

  const visibleModels = filteredModels.slice(0, visibleModelCount);
  const fetchedCount = settings.fetchedModels?.[provider.id]?.length ?? 0;

  if (!open) return null;

  const switchProviderTab = (pid: string) => {
    const nextProvider = getProvider(pid);
    setSelectedProviderId(pid);
    setError(null);
    setStatusNote(null);
    setModelSearch("");
    setApiKeyInput("");
    setShowKey(false);
    setKeyEditorOpen(nextProvider.needsKey && !settings.configuredProviders[pid]?.hasKey);
    setVisibleModelCount(MODEL_PAGE_SIZE);

    const fetched = settings.fetchedModels?.[pid];
    const nextDefaultModel =
      pid === settings.providerId
        ? settings.modelId
        : fetched?.[0]?.id || nextProvider.models[0]?.id || "";
    setSelectedModelId(nextDefaultModel);
  };

  const handleFetchModels = async (
    saveTypedKey = false,
  ): Promise<{ ok: boolean; modelId: string }> => {
    setError(null);
    setStatusNote(null);
    setFetching(true);
    try {
      await hydrateBrowserKeys();
      const typedKey = apiKeyInput.trim();
      const storedKey = getProviderApiKey(provider.id);
      const activeKey = typedKey || storedKey;

      const models = await fetchLiveProviderModels({
        providerId: provider.id,
        apiKey: activeKey,
        customBaseUrl: provider.id === "custom" ? customUrlInput.trim() : undefined,
      });

      // If the current model is not offered by this key, activate the first
      // live model in both React state and the persisted workspace settings.
      const currentExists = models.some((m) => m.id === selectedModelId);
      const nextModelId = currentExists ? selectedModelId : models[0]?.id || selectedModelId;
      const nextSettings = saveLocalFetchedModels({
        providerId: provider.id,
        models,
        apiKey: typedKey || undefined,
        saveKey: saveTypedKey && Boolean(typedKey),
        activateProvider: saveTypedKey,
        selectedModelId: nextModelId,
        customBaseUrl: provider.id === "custom" ? customUrlInput.trim() : undefined,
      });

      if (saveTypedKey && typedKey) {
        await flushBrowserKeySaves();
      }

      onSettingsUpdated(nextSettings);
      setSelectedModelId(nextModelId);

      if (saveTypedKey && typedKey) {
        setApiKeyInput("");
      }
      if (models.length > 0) {
        setStatusNote(`Loaded ${models.length} live models from ${provider.shortName}.`);
      } else {
        setStatusNote(`Connected to ${provider.shortName}.`);
      }
      return { ok: true, modelId: nextModelId };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not fetch models from provider.");
      return { ok: false, modelId: selectedModelId };
    } finally {
      setFetching(false);
    }
  };

  const handleSelectModel = (modelId: string) => {
    setSelectedModelId(modelId);
    setError(null);
    setStatusNote(null);

    if (!keyAvailable) {
      setKeyEditorOpen(true);
      setTimeout(() => keyInputRef.current?.focus(), 30);
      return;
    }

    if (hasSavedKey && !apiKeyInput.trim()) {
      onUpdateSettings({
        providerId: provider.id,
        modelId,
        ...(provider.id === "custom" ? { customBaseUrl: customUrlInput.trim() } : {}),
      });
      onReady?.();
      onClose();
    }
  };

  const handleSaveAndUse = async () => {
    setError(null);
    const trimmedKey = apiKeyInput.trim();

    if (provider.needsKey && !hasSavedKey && !trimmedKey) {
      setError(`Paste your ${provider.name} API key to use ${selectedModelId}.`);
      setKeyEditorOpen(true);
      keyInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      let nextModelId = selectedModelId;
      let keySavedByFetch = false;
      if (trimmedKey && provider.supportsFetchModels) {
        const result = await handleFetchModels(true);
        if (!result.ok) return;
        nextModelId = result.modelId || selectedModelId;
        keySavedByFetch = true;
      }

      onUpdateSettings({
        providerId: provider.id,
        modelId: nextModelId,
        ...(provider.id === "custom" ? { customBaseUrl: customUrlInput.trim() } : {}),
        // The fetch path already saved the key through saveLocalFetchedModels.
        // Avoid queueing a duplicate encrypted write.
        ...(trimmedKey && !keySavedByFetch
          ? { setApiKey: { providerId: provider.id, apiKey: trimmedKey } }
          : {}),
      });
      if (trimmedKey) {
        await flushBrowserKeySaves();
      }

      setApiKeyInput("");
      setKeyEditorOpen(false);
      onReady?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveKey = () => {
    onUpdateSettings({
      setApiKey: { providerId: provider.id, apiKey: "" },
    });
    setKeyEditorOpen(true);
    setStatusNote(`Removed saved ${provider.shortName} key.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        paddingTop: "max(0.75rem, calc(var(--safe-top) + 0.5rem))",
        paddingBottom: "max(0.75rem, calc(var(--safe-bottom) + 0.5rem))",
        paddingLeft: "max(0.75rem, calc(var(--safe-left) + 0.5rem))",
        paddingRight: "max(0.75rem, calc(var(--safe-right) + 0.5rem))",
      }}
    >
      <div
        onClick={onClose}
        className="animate-fade-in fixed inset-0 bg-black/45 backdrop-blur-[3px]"
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose AI model"
        className="ui-panel model-picker-dialog animate-scale-in relative z-10 flex w-full max-w-[880px] flex-col overflow-hidden rounded-[24px] border shadow-[var(--shadow-float)]"
        style={{
          maxHeight: "calc(100dvh - var(--safe-top) - var(--safe-bottom) - 1.5rem)",
          background: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <div className="model-picker-header relative flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="pointer-events-none absolute inset-x-8 top-0 h-px" style={{ background: "var(--header-line)" }} aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="model-picker-header-icon inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{ background: "var(--primary-button-bg)", color: "var(--primary-button-text)" }}
            >
              <Bot size={19} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-extrabold tracking-tight">Choose your AI model</h2>
              <p className="mt-0.5 truncate text-[11.5px]" style={{ color: "var(--text-muted)" }}>
                {promptNotice || "Connect once. Switch models anytime."}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn h-9 w-9 shrink-0 rounded-xl">
            <X size={17} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div
            className="model-provider-nav flex shrink-0 gap-2 overflow-x-auto border-b p-3 md:w-[218px] md:flex-col md:overflow-y-auto md:border-r md:border-b-0"
            style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
            aria-label="AI providers"
          >
            {AI_PROVIDERS.map((p) => {
              const active = p.id === provider.id;
              const connected = Boolean(settings.configuredProviders[p.id]?.hasKey) && p.needsKey;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => switchProviderTab(p.id)}
                  className={cn(
                    "ui-select-row model-provider-button flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all md:w-full",
                    active
                      ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]"
                      : "border-transparent hover:bg-[var(--bg-hover)]",
                  )}
                  style={{ color: active ? "var(--text-primary)" : "var(--text-secondary)" }}
                  aria-pressed={active}
                >
                  <span
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold"
                    style={{ background: active ? "var(--dora-blue-soft)" : "var(--bg-elevated)", color: active ? "var(--accent-text)" : "var(--text-muted)" }}
                  >
                    {p.shortName.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold">{p.shortName}</span>
                  {connected ? (
                    <CheckCircle2 size={13} className="shrink-0 text-emerald-500" aria-label="Key connected" />
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" title="Key required" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="model-provider-header shrink-0 space-y-3 border-b px-4 py-4" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[14px] font-extrabold tracking-tight">{provider.name}</h3>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        background: keyAvailable ? "rgba(16, 185, 129, 0.10)" : "rgba(245, 158, 11, 0.12)",
                        color: keyAvailable ? "#059669" : "#b45309",
                      }}
                    >
                      {keyAvailable ? <CheckCircle2 size={11} /> : <KeyRound size={11} />}
                      {keyAvailable ? (provider.needsKey ? "Connected" : "Local ready") : "Key required"}
                    </span>
                    {fetchedCount > 0 && (
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}>
                        {fetchedCount} live
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-[11.5px]" style={{ color: "var(--text-muted)" }}>
                    {provider.subtitle}
                  </p>
                </div>
                {provider.supportsFetchModels && (
                  <button
                    type="button"
                    disabled={fetching}
                    onClick={() => void handleFetchModels(false)}
                    title="Load the models available to this key"
                    className="btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold disabled:opacity-50"
                    style={{ color: "var(--accent-text)" }}
                  >
                    <RefreshCw size={13} className={fetching ? "animate-spin" : ""} />
                    <span>{fetching ? "Fetching…" : "Fetch models"}</span>
                  </button>
                )}
              </div>

              {provider.id === "custom" && (
                <label className="block">
                  <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--text-muted)" }}>
                    Endpoint
                  </span>
                  <div className="flex items-center gap-2 rounded-xl border px-3 py-2" style={{ borderColor: "var(--border-subtle)", background: "var(--bg-subtle)" }}>
                    <Server size={13} style={{ color: "var(--text-muted)" }} />
                    <input
                      value={customUrlInput}
                      onChange={(e) => setCustomUrlInput(e.target.value)}
                      placeholder="http://localhost:11434/v1"
                      aria-label="Custom API base URL"
                      className="min-w-0 flex-1 bg-transparent font-mono text-[11.5px] outline-none placeholder:text-[var(--text-muted)]"
                      style={{ color: "var(--text-primary)" }}
                    />
                  </div>
                </label>
              )}

              <div className="model-search flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors focus-within:border-[var(--border-strong)]" style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}>
                <Search size={15} style={{ color: "var(--text-muted)" }} />
                <input
                  value={modelSearch}
                  onChange={(e) => {
                    setModelSearch(e.target.value);
                    setVisibleModelCount(MODEL_PAGE_SIZE);
                  }}
                  placeholder={`Search ${allModels.length} models or enter a model ID…`}
                  aria-label="Search models"
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
                  style={{ color: "var(--text-primary)" }}
                />
                {modelSearch && (
                  <button type="button" onClick={() => setModelSearch("")} aria-label="Clear model search" style={{ color: "var(--text-muted)" }}>
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="model-list min-h-[170px] flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
              {!exactMatchExists && modelSearch.trim() && (
                <button
                  type="button"
                  onClick={() => handleSelectModel(modelSearch.trim())}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-3 text-left"
                  style={{ background: "var(--dora-blue-soft)", borderColor: "var(--border-strong)" }}
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold" style={{ color: "var(--accent-text)" }}>Use this model ID</span>
                    <code className="block truncate font-mono text-[12px]">{modelSearch.trim()}</code>
                  </span>
                  <ChevronRight size={15} style={{ color: "var(--accent-text)" }} />
                </button>
              )}

              {visibleModels.map((m) => {
                const isSelected = m.id === selectedModelId;
                const isCurrent = settings.providerId === provider.id && settings.modelId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectModel(m.id)}
                    className={cn(
                      "ui-select-row model-row flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all",
                      isSelected ? "border-[var(--border-strong)] bg-[var(--dora-blue-soft)] shadow-[var(--shadow-card)]" : "border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]",
                    )}
                    aria-pressed={isSelected}
                  >
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ background: isSelected ? "var(--bg-elevated)" : "var(--bg-subtle)", color: isSelected ? "var(--accent-text)" : "var(--text-muted)" }}
                    >
                      <Bot size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="model-row-label flex items-center gap-1.5">
                        <span className="truncate text-[12.5px] font-semibold">{m.label}</span>
                        {isCurrent && <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "var(--bg-elevated)", color: "var(--accent-text)" }}>Current</span>}
                      </span>
                      {m.label !== m.id && <span className="model-row-id block truncate font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>{m.id}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {m.badge && <span className="hidden rounded-full px-2 py-0.5 text-[9.5px] font-medium sm:inline" style={{ background: "var(--bg-subtle)", color: "var(--text-secondary)" }}>{m.badge}</span>}
                      {isSelected && <Check size={15} style={{ color: "var(--accent-text)" }} />}
                    </span>
                  </button>
                );
              })}

              {filteredModels.length === 0 && (
                <div className="flex flex-col items-center justify-center px-4 py-10 text-center" style={{ color: "var(--text-muted)" }}>
                  <Search size={22} className="mb-2 opacity-60" />
                  <p className="text-[12.5px] font-semibold" style={{ color: "var(--text-secondary)" }}>No matching models</p>
                  <p className="mt-1 text-[11px]">Try another name, or use the model ID above.</p>
                </div>
              )}

              {filteredModels.length > visibleModelCount && (
                <button
                  type="button"
                  onClick={() => setVisibleModelCount((count) => count + MODEL_PAGE_SIZE)}
                  className="w-full rounded-xl py-2 text-[11.5px] font-bold"
                  style={{ color: "var(--accent-text)" }}
                >
                  Show more models ({filteredModels.length - visibleModelCount} remaining)
                </button>
              )}
            </div>

            <div className="model-picker-footer shrink-0 space-y-3 border-t px-4 py-4" style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span
                  className="inline-flex min-w-0 items-center gap-1.5 font-semibold"
                  title={hasSavedKey ? "Encrypted with AES-256-GCM in IndexedDB. Direct browser calls decrypt in memory on this device." : undefined}
                >
                  <KeyRound size={13} style={{ color: "var(--accent-text)" }} />
                  <span className="truncate">
                    {provider.needsKey
                      ? hasSavedKey
                        ? `${provider.shortName} key encrypted locally (${providerStatus?.masked || "saved"})`
                        : `Enter ${provider.shortName} API key`
                      : "Optional bearer token"}
                  </span>
                </span>
                <div className="flex items-center gap-2.5">
                  {hasSavedKey && provider.needsKey && (
                    <button type="button" onClick={() => setKeyEditorOpen((value) => !value)} className="font-semibold hover:underline" style={{ color: "var(--accent-text)" }}>
                      {keyEditorOpen ? "Hide" : "Replace"}
                    </button>
                  )}
                  {!provider.needsKey && (
                    <button type="button" onClick={() => setKeyEditorOpen((value) => !value)} className="font-semibold hover:underline" style={{ color: "var(--accent-text)" }}>
                      {keyEditorOpen ? "Hide token" : "Add token"}
                    </button>
                  )}
                  {hasSavedKey && provider.needsKey && (
                    <button type="button" onClick={handleRemoveKey} className="inline-flex items-center gap-1 text-red-500 hover:underline">
                      <Trash2 size={11} /> Remove
                    </button>
                  )}
                  {provider.docsUrl && (
                    <a href={provider.docsUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium hover:underline" style={{ color: "var(--accent-text)" }}>
                      Get key <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>

              {(keyEditorOpen || apiKeyInput.trim()) && (
                <div className="flex items-center rounded-xl border px-3 py-2" style={{ background: "var(--bg-elevated)", borderColor: error ? "#ef4444" : "var(--border-subtle)" }}>
                  <input
                    ref={keyInputRef}
                    type={showKey ? "text" : "password"}
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value);
                      if (error) setError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSaveAndUse();
                      }
                    }}
                    placeholder={hasSavedKey && provider.needsKey ? `Replace saved key (${providerStatus?.masked || "connected"})…` : provider.keyPlaceholder || "Paste API key…"}
                    aria-label={`${provider.name} API key`}
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 bg-transparent font-mono text-[12px] outline-none placeholder:text-[var(--text-muted)]"
                    style={{ color: "var(--text-primary)" }}
                  />
                  <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "Hide API key" : "Show API key"} style={{ color: "var(--text-muted)" }}>
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[9.5px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>Selected model</div>
                  <div className="truncate font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>{selectedModelId || "Choose a model"}</div>
                </div>
                <button
                  type="button"
                  disabled={saving || fetching || !selectedModelId}
                  onClick={() => void handleSaveAndUse()}
                  className="btn-primary inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-[11.5px] font-bold disabled:opacity-50"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}
                  <span>{saving ? "Connecting…" : apiKeyInput.trim() ? "Connect & use" : "Use model"}</span>
                </button>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] text-red-500" style={{ background: "rgba(239, 68, 68, 0.07)", borderColor: "rgba(239, 68, 68, 0.22)" }} role="alert">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}
              {statusNote && !error && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600" role="status">
                  <Check size={13} /> {statusNote}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
