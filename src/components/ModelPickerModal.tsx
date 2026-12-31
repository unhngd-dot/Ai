"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AI_PROVIDERS, getProvider } from "@/lib/providers";
import type { WorkspaceSettings } from "@/lib/types";
import { cn } from "@/lib/cn";

export interface ModelPickerModalProps {
  open: boolean;
  onClose: () => void;
  settings: WorkspaceSettings;
  onSettingsUpdated: (next: WorkspaceSettings) => void;
  onUpdateSettings: (patch: Record<string, unknown>) => Promise<void>;
  /** Optional callback invoked right after a valid model + key are ready (e.g., to auto-send a pending prompt) */
  onReady?: () => void;
  promptNotice?: string | null;
}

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
  const [customUrlInput, setCustomUrlInput] = useState(settings.customBaseUrl || "http://localhost:11434/v1");
  const [fetching, setFetching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const keyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setSelectedProviderId(settings.providerId || "gemini");
      setSelectedModelId(settings.modelId || "gemini-2.5-flash");
      setCustomUrlInput(settings.customBaseUrl || "http://localhost:11434/v1");
      setModelSearch("");
      setApiKeyInput("");
      setError(null);
      setStatusNote(null);
    }
  }, [open, settings.providerId, settings.modelId, settings.customBaseUrl]);

  const provider = useMemo(() => getProvider(selectedProviderId), [selectedProviderId]);
  const providerStatus = settings.configuredProviders[provider.id];
  const hasSavedKey = Boolean(providerStatus?.hasKey);

  // Merge live-fetched models (first!) + curated fallback models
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
      (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)
    );
  }, [allModels, modelSearch]);

  const exactMatchExists = useMemo(() => {
    const q = modelSearch.trim();
    if (!q) return true;
    return allModels.some((m) => m.id.toLowerCase() === q.toLowerCase());
  }, [allModels, modelSearch]);

  if (!open) return null;

  const switchProviderTab = (pid: string) => {
    const nextProv = getProvider(pid);
    setSelectedProviderId(pid);
    setError(null);
    setStatusNote(null);
    setModelSearch("");
    setApiKeyInput("");

    const fetched = settings.fetchedModels?.[pid];
    const nextDefaultModel =
      pid === settings.providerId
        ? settings.modelId
        : fetched?.[0]?.id || nextProv.models[0]?.id || "";
    setSelectedModelId(nextDefaultModel);
  };

  const handleFetchModels = async (saveTypedKey = false) => {
    setError(null);
    setStatusNote(null);
    setFetching(true);
    try {
      const res = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: provider.id,
          apiKey: apiKeyInput.trim() || undefined,
          customBaseUrl: provider.id === "custom" ? customUrlInput.trim() : undefined,
          saveKey: saveTypedKey && Boolean(apiKeyInput.trim()),
          activateProvider: saveTypedKey,
          selectedModelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not fetch models from provider.");
        return false;
      }
      if (data.settings) {
        onSettingsUpdated(data.settings);
      }
      if (saveTypedKey && apiKeyInput.trim()) {
        setApiKeyInput("");
      }
      if (Array.isArray(data.models) && data.models.length > 0) {
        const currentExists = data.models.some((m: { id: string }) => m.id === selectedModelId);
        if (!currentExists) {
          setSelectedModelId(data.models[0].id);
        }
        setStatusNote(`Loaded ${data.count} live models from ${provider.shortName}.`);
      } else {
        setStatusNote(`Connected to ${provider.shortName}.`);
      }
      return true;
    } catch {
      setError("Network error while fetching models.");
      return false;
    } finally {
      setFetching(false);
    }
  };

  const handleSelectModel = async (modelId: string) => {
    setSelectedModelId(modelId);
    setError(null);

    const keyAvailable = !provider.needsKey || hasSavedKey || Boolean(apiKeyInput.trim());
    if (!keyAvailable) {
      // Focus the API key field right away: "Pick a model -> enter API key"
      setTimeout(() => keyInputRef.current?.focus(), 30);
      return;
    }

    // If provider already has a saved key and no unsaved typed key, apply right away!
    if (hasSavedKey && !apiKeyInput.trim()) {
      await onUpdateSettings({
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
      keyInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      // If user just entered a new API key, verify & fetch live models automatically too!
      if (trimmedKey && provider.supportsFetchModels) {
        const ok = await handleFetchModels(true);
        if (!ok) {
          setSaving(false);
          return;
        }
      }

      await onUpdateSettings({
        providerId: provider.id,
        modelId: selectedModelId,
        ...(provider.id === "custom" ? { customBaseUrl: customUrlInput.trim() } : {}),
        ...(trimmedKey ? { setApiKey: { providerId: provider.id, apiKey: trimmedKey } } : {}),
      });

      setApiKeyInput("");
      onReady?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveKey = async () => {
    await onUpdateSettings({
      setApiKey: { providerId: provider.id, apiKey: "" },
    });
    setStatusNote(`Removed saved ${provider.shortName} key.`);
  };

  const fetchedCount = settings.fetchedModels?.[provider.id]?.length ?? 0;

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
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Select AI Model & API Key"
        className="relative z-10 flex w-full max-w-[740px] flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          maxHeight: "calc(100dvh - var(--safe-top) - var(--safe-bottom) - 1.5rem)",
          background: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        {/* Top Modal Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2 className="text-[15.5px] font-bold tracking-tight">Select Model & API</h2>
            <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
              {promptNotice || "Pick any model, enter your API key once, or fetch live models from your account."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body: Left Provider Rail + Right Model & Key Pane */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Provider List */}
          <div
            className="flex shrink-0 gap-1 overflow-x-auto border-b p-2.5 sm:w-[205px] sm:flex-col sm:overflow-y-auto sm:border-r sm:border-b-0"
            style={{
              background: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
            }}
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
                    "flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-all",
                    active ? "shadow-2xs" : "opacity-80 hover:bg-[var(--bg-hover)] hover:opacity-100"
                  )}
                  style={
                    active
                      ? {
                          background: "var(--bg-elevated)",
                          color: "var(--text-primary)",
                        }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  <span className="truncate">{p.shortName}</span>
                  {connected && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                      title={`${p.name} key connected`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Pane: Models + Inline API Key */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* Search & Live Fetch Bar */}
            <div
              className="space-y-2.5 border-b px-4 py-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-bold">{provider.name}</span>
                    {fetchedCount > 0 && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                        style={{
                          background: "var(--dora-blue-soft)",
                          color: "var(--dora-blue)",
                        }}
                      >
                        {fetchedCount} live models
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11.5px]" style={{ color: "var(--text-muted)" }}>
                    {provider.subtitle}
                  </p>
                </div>

                {provider.supportsFetchModels && (
                  <button
                    type="button"
                    disabled={fetching}
                    onClick={() => void handleFetchModels(false)}
                    title="Query provider API for all models enabled on your key"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--dora-blue)",
                    }}
                  >
                    <RefreshCw size={13} className={fetching ? "animate-spin" : ""} />
                    <span>{fetching ? "Fetching…" : "Fetch Models"}</span>
                  </button>
                )}
              </div>

              {provider.id === "custom" && (
                <input
                  value={customUrlInput}
                  onChange={(e) => setCustomUrlInput(e.target.value)}
                  placeholder="Base URL (e.g. http://localhost:11434/v1 or https://api.together.xyz/v1)"
                  className="w-full rounded-xl border bg-transparent px-3 py-1.5 font-mono text-[12px] outline-none focus:border-[var(--border-strong)]"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              )}

              {/* Search / Custom Model Input */}
              <div
                className="flex items-center gap-2 rounded-xl border px-3 py-1.5"
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search size={14} style={{ color: "var(--text-muted)" }} />
                <input
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder={`Search ${allModels.length} models or type any model ID…`}
                  className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {modelSearch && (
                  <button type="button" onClick={() => setModelSearch("")} style={{ color: "var(--text-muted)" }}>
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Model Options */}
            <div className="max-h-[240px] flex-1 space-y-1 overflow-y-auto px-3 py-2.5 sm:max-h-[280px]">
              {!exactMatchExists && modelSearch.trim() && (
                <button
                  type="button"
                  onClick={() => void handleSelectModel(modelSearch.trim())}
                  className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-[13px]"
                  style={{
                    background: "var(--dora-blue-soft)",
                    borderColor: "var(--border-strong)",
                  }}
                >
                  <div>
                    <span className="font-semibold">Use custom model ID: </span>
                    <code className="font-mono text-[12.5px]">{modelSearch.trim()}</code>
                  </div>
                  <Check size={14} style={{ color: "var(--dora-blue)" }} />
                </button>
              )}

              {filteredModels.map((m) => {
                const isSelected = m.id === selectedModelId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleSelectModel(m.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all",
                      isSelected ? "font-semibold" : "hover:bg-[var(--bg-hover)]"
                    )}
                    style={
                      isSelected
                        ? {
                            background: "var(--dora-blue-soft)",
                            borderColor: "var(--border-strong)",
                            color: "var(--text-primary)",
                          }
                        : {
                            background: "transparent",
                            borderColor: "transparent",
                            color: "var(--text-primary)",
                          }
                    }
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13px]">{m.label}</div>
                      {m.label !== m.id && (
                        <div className="truncate font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {m.id}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {m.badge && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                          style={{
                            background: "var(--bg-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {m.badge}
                        </span>
                      )}
                      {isSelected && <Check size={15} style={{ color: "var(--dora-blue)" }} />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Inline API Key Step ("Pick a model -> Enter API key") */}
            <div
              className="space-y-2.5 border-t px-4 py-3.5"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <KeyRound size={13.5} style={{ color: "var(--dora-blue)" }} />
                  <span>
                    {provider.needsKey
                      ? hasSavedKey
                        ? `${provider.shortName} API Key Connected (${providerStatus?.masked || "Saved"})`
                        : `Enter ${provider.shortName} API Key for ${selectedModelId}`
                      : "Optional Bearer Token"}
                  </span>
                </span>

                <div className="flex items-center gap-2.5">
                  {hasSavedKey && provider.needsKey && !providerStatus?.fromEnv && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveKey()}
                      className="inline-flex items-center gap-1 text-[11.5px] text-red-500 hover:underline"
                    >
                      <Trash2 size={11.5} /> Remove
                    </button>
                  )}
                  {provider.docsUrl && (
                    <a
                      href={provider.docsUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium hover:underline"
                      style={{ color: "var(--dora-blue)" }}
                    >
                      <span>Get key</span>
                      <ExternalLink size={11.5} />
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div
                  className="flex min-w-0 flex-1 items-center rounded-xl border px-3 py-2"
                  style={{
                    background: "var(--bg-elevated)",
                    borderColor: error ? "#ef4444" : "var(--border-subtle)",
                  }}
                >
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
                    placeholder={
                      hasSavedKey && provider.needsKey
                        ? `Replace saved key (${providerStatus?.masked || "connected"})…`
                        : provider.keyPlaceholder || "Paste API key…"
                    }
                    className="min-w-0 flex-1 bg-transparent font-mono text-[12.5px] outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={saving || fetching}
                  onClick={() => void handleSaveAndUse()}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold text-white shadow-xs transition-all hover:brightness-105 disabled:opacity-50"
                  style={{ background: "var(--dora-blue)" }}
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}
                  <span>{apiKeyInput.trim() ? "Connect & Use" : "Use Model"}</span>
                </button>
              </div>

              {error && (
                <div className="flex items-start gap-1.5 text-[12px] text-red-500">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {statusNote && !error && (
                <p className="text-[12px] font-medium text-emerald-600">{statusNote}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
