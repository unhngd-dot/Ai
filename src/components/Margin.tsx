import { useEffect, useMemo, useState } from "react";
import {
  Brain,
  Check,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  LogIn,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { AccountPanel, useAuth, type Backup } from "../lib/auth";
import { backendApi } from "../lib/backend";
import { useStore } from "../lib/store";
import { PROVIDERS, providerById } from "../lib/providers";
import { listModels, testConnection, toCurl } from "../lib/api";
import { DEEP_MODE_LABEL, DIRECT_MODE_LABEL } from "../lib/brand";
import { MEMORY_META, type MemoryKind } from "../lib/types";
import { uid } from "../lib/types";
import { cn } from "../utils/cn";
import AboutPanel from "./AboutPanel";
import { Btn, Empty, Field, Tag, areaCls, inputCls } from "./ui";

import { IS_DORAEMON_APP_PREVIEW } from "../lib/previewMode";

export type MarginTab = "memory" | "source" | "api" | "account" | "about";

const TABS: { id: MarginTab; label: string; icon: React.ReactNode }[] = [
  { id: "memory", label: "Memory", icon: <Brain size={14} /> },
  { id: "source", label: "Notes", icon: <FileText size={14} /> },
  { id: "api", label: "API", icon: <Zap size={14} /> },
  { id: "about", label: "About", icon: <Info size={14} /> },
];

export default function Margin({
  tab = "memory",
  onTabChange,
  onClose,
}: {
  tab?: MarginTab;
  onTabChange?: (t: MarginTab) => void;
  onClose: () => void;
}) {
  const s = useStore();
  const auth = useAuth();
  const [localTab, setLocalTab] = useState<MarginTab>("memory");
  const activeTab = onTabChange ? tab : localTab;
  const setTab = (t: MarginTab) => {
    setLocalTab(t);
    onTabChange?.(t);
  };

  return (
    <div className="flex h-full flex-col bg-rail">
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
        <span className="display text-[13.5px]">The pocket</span>
        <span className="truncate text-[11px] text-ink3">
          {auth.fullstackActive ? "synced to server" : "notes, problems, keys"}
        </span>
        <button
          type="button"
          onClick={() => setTab("account")}
          className={cn(
            "story-action story-door-action focus-ring ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium",
            activeTab === "account" ? "bg-accent/10 text-accent" : "text-ink2 hover:bg-raise",
          )}
        >
          {auth.profile && <LogIn size={13} />}
          {auth.profile ? "Account" : "Sign in"}
        </button>
        <button onClick={onClose} className="focus-ring shrink-0 rounded p-1 text-ink3 hover:text-ink">
          <X size={14} />
        </button>
      </div>

      <div className="grid grid-cols-4 border-b border-line">
        {TABS.map((t) => {
          const badge = t.id === "memory" && s.dueCount > 0 ? s.dueCount : undefined;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "focus-ring relative flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10.5px] transition-colors",
                active
                  ? "border-b-2 border-accent font-medium text-ink"
                  : "border-b-2 border-transparent text-ink3 hover:text-ink2",
              )}
            >
              <span className="relative">
                {t.icon}
                {badge != null && (
                  <span className="absolute -right-2.5 -top-1.5 rounded-full bg-accent px-1 text-[8.5px] leading-[12px] font-medium text-paper">
                    {badge}
                  </span>
                )}
              </span>
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="thin flex-1 overflow-y-auto">
        {activeTab === "memory" && <MemoryTab />}
        {activeTab === "source" && <SourceTab />}
        {activeTab === "api" && (IS_DORAEMON_APP_PREVIEW ? <PreviewConnectionNotice /> : <ApiTab />)}
        {activeTab === "account" && (IS_DORAEMON_APP_PREVIEW ? <PreviewConnectionNotice /> : <AccountTab />)}
        {activeTab === "about" && <AboutPanel />}
      </div>
    </div>
  );
}

function PreviewConnectionNotice() {
  return <div className="p-4 text-[13px] leading-relaxed text-ink2">
    <p className="display mb-2 text-[17px] text-ink">Just a local test drive.</p>
    <p>This preview uses a fixed, scripted gravity lesson to show Doraemon’s reactions inside the real app interface.</p>
    <p className="mt-3">No sign-in, API keys, provider requests, or cloud sync. Your existing studies and settings are not read or changed.</p>
    <a className="mt-4 inline-block text-accent underline" href="?app">Open the original app</a>
  </div>;
}

/* ============================================================
   ACCOUNT — sign in, and carry studies between devices
   ============================================================ */
function AccountTab() {
  const s = useStore();
  return (
    <div className="space-y-4 p-3">
      <AccountPanel
        getWorkspaceSnapshot={() => ({ sessions: s.sessions, settings: s.settings })}
        onRestore={(b: Backup) => {
          try {
            const payload = b.payload as { sessions?: unknown[] };
            if (!payload?.sessions?.length) throw new Error("That backup has no studies in it.");
            const { keys: _backedUpKeys, ...withoutKeys } = payload as { sessions?: unknown[]; keys?: unknown };
            localStorage.setItem("first-principles-v1", JSON.stringify(withoutKeys));
            s.toast("ok", "Backup restored — reloading");
            setTimeout(() => location.reload(), 600);
          } catch (e: any) {
            s.toast("err", String(e?.message ?? e));
          }
        }}
      />
      <div className="border-t border-line pt-3">
        <Btn
          size="sm"
          variant="danger"
          onClick={() => {
            if (confirm("Erase all local studies, memories, and keys from this browser?")) s.wipe();
          }}
        >
          Erase local browser data
        </Btn>
      </div>
    </div>
  );
}

/* ============================================================
   MEMORY
   ============================================================ */
function MemoryTab() {
  const s = useStore();
  const [draft, setDraft] = useState("");
  const [kind, setKind] = useState<MemoryKind>("known");
  const [filter, setFilter] = useState<MemoryKind | "all">("all");

  const items = s.session.memory.filter((m) => filter === "all" || m.kind === filter);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const m of s.session.memory) c[m.kind] = (c[m.kind] ?? 0) + 1;
    return c;
  }, [s.session.memory]);

  return (
    <div className="p-3">
      <p className="mb-3 text-[12.5px] leading-relaxed text-ink3">
        This is what the tutor knows about you. It gets sent with every message, so nothing is re-taught that you
        already understand — and anything shaky comes back later without being asked.
      </p>

      <div className="sheet mb-3 rounded-md p-2.5">
        <div className="mb-2 flex flex-wrap gap-1">
          {(Object.keys(MEMORY_META) as MemoryKind[]).map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={cn(
                "focus-ring rounded-sm border px-1.5 py-0.5 text-[10.5px] transition-colors",
                kind === k ? "border-accent text-accent" : "border-line text-ink3 hover:text-ink2",
              )}
            >
              {MEMORY_META[k].label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && draft.trim()) {
                s.addMemory(kind, draft);
                setDraft("");
              }
            }}
            placeholder="e.g. I can rearrange equations but panic with logs"
            className={inputCls}
          />
          <Btn
            size="icon"
            variant="outline"
            title="Add"
            onClick={() => {
              if (!draft.trim()) return;
              s.addMemory(kind, draft);
              setDraft("");
            }}
          >
            <Plus size={14} />
          </Btn>
        </div>
        <p className="mt-1.5 text-[11.5px] italic text-ink3">{MEMORY_META[kind].blurb}</p>
      </div>

      <div className="mb-2 flex items-center gap-1">
        <button
          onClick={() => setFilter("all")}
          className={cn("focus-ring rounded-sm px-1.5 py-0.5 text-[10.5px]", filter === "all" ? "bg-raise text-ink" : "text-ink3")}
        >
          all · {s.session.memory.length}
        </button>
        {(Object.keys(MEMORY_META) as MemoryKind[]).map((k) =>
          counts[k] ? (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={cn("focus-ring rounded-sm px-1.5 py-0.5 text-[10.5px]", filter === k ? "bg-raise text-ink" : "text-ink3")}
            >
              {MEMORY_META[k].label.toLowerCase()} · {counts[k]}
            </button>
          ) : null,
        )}
        {!!s.session.memory.length && (
          <button
            onClick={() => {
              if (confirm("Clear the whole memory ledger for this session?")) s.clearMemory();
            }}
            className="focus-ring ml-auto rounded-sm text-[10.5px] text-ink3 hover:text-err"
          >
            clear
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {items.map((m) => (
          <Item key={m.id} id={m.id} />
        ))}
        {!items.length && (
          <Empty title="Nothing logged yet">
            Answer a Check and the tutor will ask whether it clicked. Anything you say here shapes every later
            explanation.
          </Empty>
        )}
      </div>

      {!!s.session.memory.filter((m) => m.kind === "gap" || m.kind === "misconception").length && (
        <Btn variant="outline" size="sm" className="mt-3 w-full justify-center" onClick={s.recallAsk}>
          <RefreshCw size={12} /> Test me on the shaky items
        </Btn>
      )}

      {s.dueItems.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="smallcaps text-ink3">Due for review across studies</span>
            <span className="font-mono text-[10px] text-accent">{s.dueItems.length}</span>
          </div>
          <div className="space-y-1.5">
            {s.dueItems.slice(0, 6).map((item) => (
              <div key={item.id} className="rounded-md border border-line bg-paper2 px-2.5 py-2">
                <p className="text-[12px] leading-snug text-ink">{item.text}</p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="truncate text-[10px] italic text-ink3">{item.sessionTopic || "study"}</span>
                  <div className="ml-auto flex gap-1">
                    <button
                      onClick={() => s.reviewMemory(item.id, false)}
                      className="focus-ring rounded border border-line px-1.5 py-0.5 text-[10px] text-ink3 hover:border-err/40 hover:text-err"
                    >
                      fuzzy
                    </button>
                    <button
                      onClick={() => s.reviewMemory(item.id, true)}
                      className="focus-ring rounded border border-ok/40 px-1.5 py-0.5 text-[10px] text-ok hover:bg-ok/10"
                    >
                      solid
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Item({ id }: { id: string }) {
  const s = useStore();
  const m = s.session.memory.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  if (!m) return null;
  const meta = MEMORY_META[m.kind];
  return (
    <div className="group rounded-md border border-line bg-paper2 px-2.5 py-2">
      <div className="flex items-start gap-2">
        <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: meta.color }} />
        <div className="min-w-0 flex-1">
          {editing ? (
            <>
              <textarea
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={Math.min(6, draft.split("\n").length + 1)}
                className={cn(areaCls, "text-[12.5px]")}
              />
              <div className="mt-1 flex justify-end gap-1">
                <Btn size="sm" variant="quiet" onClick={() => setEditing(false)}>
                  cancel
                </Btn>
                <Btn
                  size="sm"
                  variant="ink"
                  onClick={() => {
                    s.updateMemory(m.id, { text: draft.trim() || m.text });
                    setEditing(false);
                  }}
                >
                  save
                </Btn>
              </div>
            </>
          ) : (
            <p className="text-[12.5px] leading-snug text-ink">{m.text}</p>
          )}
          <div className="mt-1 flex items-center gap-1.5">
            <Tag tone="ink">{meta.label.toLowerCase()}</Tag>
            {m.source === "auto" && <Tag tone="ink">auto-logged · tap ✎ to fix</Tag>}
            {m.settled && <Tag tone="ok">confirmed</Tag>}
            {m.reviews > 0 && (
              <span className="text-[10px] text-ink3">
                tested {m.reviews}×{m.lastReview ? ` · ${new Date(m.lastReview).toLocaleDateString()}` : ""}
              </span>
            )}
            <span className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                title="I can explain this back"
                onClick={() => s.reviewMemory(m.id, true)}
                className="focus-ring rounded p-1 text-ink3 hover:text-ok"
              >
                <Check size={11} />
              </button>
              <button
                title="Re-test this later"
                onClick={() => s.updateMemory(m.id, { kind: "gap", settled: false })}
                className="focus-ring rounded p-1 text-ink3 hover:text-accent"
              >
                <RefreshCw size={11} />
              </button>
              <button
                title="Edit"
                onClick={() => {
                  setDraft(m.text);
                  setEditing(true);
                }}
                className="focus-ring rounded p-1 text-ink3 hover:text-ink"
              >
                <Pencil size={11} />
              </button>
              <button title="Delete" onClick={() => s.deleteMemory(m.id)} className="focus-ring rounded p-1 text-ink3 hover:text-err">
                <Trash2 size={11} />
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   SOURCE MATERIAL
   ============================================================ */
function SourceTab() {
  const s = useStore();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (f: File) => {
    if (f.size > 15_000_000) {
      s.toast("err", "Keep uploaded files under 15 MB.");
      return;
    }
    setUploading(true);
    try {
      await s.uploadSourceFile(f, title || f.name.replace(/\.[^.]+$/, ""));
      setTitle("");
    } catch (e: any) {
      s.toast("err", String(e?.message || e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="p-3">
      <p className="mb-3 text-[12.5px] leading-relaxed text-ink3">
        Upload a PDF or paste lecture notes, a textbook chapter, or a syllabus. This becomes your primary source: the
        tutor uses its notation and order, quotes it, and flags anything that conflicts with general theory.
      </p>

      {!!s.session.sources.length && (
        <div className="mb-3 space-y-1.5">
          {s.session.sources.map((d) => (
            <div key={d.id} className="sheet flex items-center gap-2 rounded-md px-2.5 py-2">
              <FileText size={13} className="shrink-0 text-accent2" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] text-ink">{d.title}</p>
                <p className="text-[10.5px] text-ink3">
                  {(d.chars / 1000).toFixed(1)}k chars · ≈{Math.round(d.chars / 3.8)} tokens
                </p>
              </div>
              <button onClick={() => s.deleteSource(d.id)} className="focus-ring rounded p-1 text-ink3 hover:text-err">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files[0]) void handleFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          "mb-3 block cursor-pointer rounded-md border border-dashed px-3 py-4 text-center transition-colors",
          drag ? "border-accent bg-accent/5" : "border-linehard hover:border-accent/60",
        )}
      >
        <input
          type="file"
          accept=".pdf,.txt,.md,.markdown,.tex,.csv,.json,.py,.ts,.js"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = "";
          }}
        />
        <p className="text-[12.5px] text-ink2">
          {uploading ? "Reading document…" : "Drop or choose a .pdf, .txt, .md, or .tex file"}
        </p>
        <p className="mt-0.5 text-[11px] text-ink3">Or paste excerpts manually below.</p>
      </label>

      <div className="space-y-2.5">
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Week 3 lecture — integration by parts" className={inputCls} />
        </Field>
        <Field label="Text" right={<span className="text-[10.5px] text-ink3">{text.length.toLocaleString()} chars</span>}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} className={cn(areaCls, "font-mono text-[12px]")} />
        </Field>
        <Btn
          variant="ink"
          className="w-full justify-center"
          onClick={() => {
            if (!text.trim()) return s.toast("err", "Nothing to attach yet.");
            s.addSource(title, text);
            setText("");
            setTitle("");
          }}
        >
          <FileText size={13} /> Attach as primary source
        </Btn>
      </div>
    </div>
  );
}

/* ============================================================
   API
   ============================================================ */
function ApiTab() {
  const s = useStore();
  const auth = useAuth();
  const p = providerById(s.settings.providerId);
  const key = s.keys[p.id] ?? "";
  const vaultEntry = auth.keyStatus[p.id];
  const envConfigured = auth.serverInfo?.serverProviders?.includes(p.id);
  const [show, setShow] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [fetching, setFetching] = useState(false);
  const [remote, setRemote] = useState<string[] | null>(null);
  const [lastReq, setLastReq] = useState<{ url: string; body: unknown; pid: string } | null>(null);

  useEffect(() => {
    const withReq = [...s.session.messages].reverse().find((m) => m.request);
    setLastReq(withReq?.request ? { ...withReq.request, pid: s.settings.providerId } : null);
  }, [s.session.messages, s.settings.providerId]);

  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      const ms = auth.fullstackActive
        ? (await backendApi.testConnection(auth.serverUrl, p.id, s.model, key, s.settings.customBaseUrl)).ms
        : await testConnection(p, key, s.model, s.settings.customBaseUrl);
      setResult({ ok: true, text: `Answered in ${Math.round(ms)}ms.` });
    } catch (e: any) {
      setResult({ ok: false, text: String(e?.message ?? e).slice(0, 200) });
    } finally {
      setTesting(false);
    }
  };

  const fetchModels = async () => {
    setFetching(true);
    setRemote(null);
    try {
      const ids = auth.fullstackActive
        ? (await backendApi.fetchModels(auth.serverUrl, p.id, key, s.settings.customBaseUrl)).models
        : await listModels(p, key, s.settings.customBaseUrl);
      setRemote(ids);
      s.toast("ok", `${ids.length} models available on ${p.name}`);
    } catch (e: any) {
      s.toast("err", String(e?.message ?? e).slice(0, 160));
    } finally {
      setFetching(false);
    }
  };

  const saveKeyToServer = async () => {
    setSavingKey(true);
    try {
      await s.saveVaultKey(p.id, key);
      if (auth.fullstackActive) s.setKey(p.id, "");
    } catch (e: any) {
      s.toast("err", String(e?.message || e));
    } finally {
      setSavingKey(false);
    }
  };

  const models = useMemo(() => {
    const base = remote ?? p.models.map((m) => m.id);
    const known = new Map(p.models.map((m) => [m.id, m]));
    return base.map((id) => known.get(id) ?? { id, label: id });
  }, [p, remote]);

  return (
    <div className="space-y-4 p-3">
      <p className="text-[12.5px] leading-relaxed text-ink3">
        {auth.fullstackActive
          ? "Connected to the backend: API keys are encrypted with AES-256-GCM on the server and requests stream through it without browser CORS restrictions."
          : "On-device connection: keys stay in this browser and requests go straight to the provider."}
      </p>

      <div className="grid grid-cols-1 gap-1">
        {PROVIDERS.map((x) => {
          const active = x.id === s.settings.providerId;
          const has =
            !x.needsKey ||
            !!s.keys[x.id] ||
            !!auth.keyStatus[x.id] ||
            Boolean(auth.serverInfo?.serverProviders?.includes(x.id));
          return (
            <button
              key={x.id}
              onClick={() => {
                s.setSettings({ providerId: x.id });
                setRemote(null);
                setResult(null);
              }}
              className={cn(
                "focus-ring flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors",
                active ? "border-accent bg-accent/5" : "border-line hover:border-linehard hover:bg-raise",
              )}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[11px] font-medium"
                style={{ background: `${x.hue}22`, color: x.hue, border: `1px solid ${x.hue}44` }}
              >
                {x.glyph}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] text-ink">{x.name}</span>
                <span className="block truncate text-[10.5px] text-ink3">{x.blurb}</span>
              </span>
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: has ? "var(--ok)" : "var(--line-hard)" }}
              />
            </button>
          );
        })}
      </div>

      {p.id === "custom" && (
        <Field label="Base URL" hint="Any OpenAI-shaped server. Example: http://localhost:1234/v1">
          <input value={s.settings.customBaseUrl} onChange={(e) => s.setSettings({ customBaseUrl: e.target.value })} className={cn(inputCls, "font-mono text-[12px]")} />
        </Field>
      )}

      <Field
        label="API key"
        hint={
          auth.fullstackActive
            ? vaultEntry
              ? `Saved encrypted in server vault (${vaultEntry.masked}). Paste a new key to replace it.`
              : envConfigured
                ? "Server already provides a default key for this provider — or save your own below."
                : "Paste your key and click Save to vault so it encrypts on the server."
            : p.needsKey
              ? "Encrypted at rest in this browser (device key in IndexedDB — never in localStorage). Anyone who can run code in this browser could still read it, so prefer the server vault on shared machines."
              : "Not needed for this endpoint."
        }
        right={
          p.keyUrl ? (
            <a href={p.keyUrl} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 text-[10.5px] text-accent2 hover:underline">
              get one <ExternalLink size={10} />
            </a>
          ) : undefined
        }
      >
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <input
              type={show ? "text" : "password"}
              value={key}
              onChange={(e) => s.setKey(p.id, e.target.value)}
              placeholder={vaultEntry ? vaultEntry.masked : p.keyLabel ?? "paste your key"}
              spellCheck={false}
              className={cn(inputCls, "pr-9 font-mono text-[12px]")}
            />
            <button onClick={() => setShow((v) => !v)} className="focus-ring absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink3 hover:text-ink">
              {show ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
          {auth.fullstackActive && (
            <Btn size="sm" variant="outline" onClick={saveKeyToServer} disabled={savingKey} className="shrink-0">
              {savingKey ? "…" : key ? "Save" : vaultEntry ? "Clear" : "Save"}
            </Btn>
          )}
        </div>
      </Field>

      <div className="flex gap-1.5">
        <Btn variant="ink" size="sm" className="flex-1 justify-center" onClick={test} disabled={testing}>
          {testing ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />} Test
        </Btn>
        {p.supportsModels && (
          <Btn variant="outline" size="sm" className="flex-1 justify-center" onClick={fetchModels} disabled={fetching}>
            {fetching ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Fetch models
          </Btn>
        )}
      </div>

      {result && (
        <div className={cn("settle flex items-start gap-2 rounded-md border px-2.5 py-2 text-[12px] leading-snug", result.ok ? "border-ok/40 text-ok" : "border-err/40 text-err")}>
          <span className="min-w-0 flex-1">{result.text}</span>
          <button onClick={() => setResult(null)} className="shrink-0 rounded px-1 opacity-70 hover:opacity-100">
            ×
          </button>
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <span className="smallcaps text-ink3">Model</span>
          {remote && (
            <button onClick={() => setRemote(null)} className="focus-ring text-[10.5px] text-ink3 hover:text-ink">
              back to presets
            </button>
          )}
        </div>
        <div className="space-y-1">
          {models.slice(0, 60).map((m: any) => (
            <button
              key={m.id}
              onClick={() => s.setModel(m.id)}
              className={cn(
                "focus-ring flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors",
                m.id === s.model ? "border-accent bg-accent/5" : "border-line hover:border-linehard hover:bg-raise",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] text-ink">{m.label}</span>
                <span className="block truncate font-mono text-[10px] text-ink3">{m.id}</span>
              </span>
              {m.ctx && <Tag tone="ink">{m.ctx}</Tag>}
              {m.price && m.price[0] > 0 && <Tag tone="ochre">${m.price[0]}/${m.price[1]}</Tag>}
              {m.price && m.price[0] === 0 && <Tag tone="ok">free</Tag>}
              {m.id === s.model && <Check size={12} className="shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      </div>

      <div className="sheet-2 rounded-md p-2.5">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="smallcaps text-ink3">Endpoint used</span>
          <button
            onClick={async () => {
              if (!lastReq) return s.toast("info", "Send a message first.");
              await navigator.clipboard.writeText(toCurl(lastReq, lastReq.pid)).catch(() => {});
              s.toast("ok", "Copied as cURL");
            }}
            className="focus-ring text-[10.5px] text-ink3 hover:text-ink"
          >
            <Download size={11} className="mr-1 inline" /> copy last request
          </button>
        </div>
        <code className="block break-all font-mono text-[10.5px] text-accent2">
          {p.engine === "anthropic"
            ? `${p.baseUrl}/messages`
            : p.engine === "gemini"
              ? `${p.baseUrl}/models/{model}:streamGenerateContent?alt=sse`
              : `${p.id === "custom" ? s.settings.customBaseUrl || "<base-url>" : p.baseUrl}/chat/completions`}
        </code>
      </div>

      <div className="sheet-2 space-y-2.5 rounded-md p-2.5">
        <span className="smallcaps text-ink3">Generation</span>
        <SliderRow label="Temperature" value={s.settings.temperature} min={0} max={2} step={0.05} onChange={(v) => s.setSettings({ temperature: v })} hint="Lower is steadier and more literal. Around 0.4–0.7 suits a tutor." />
        <SliderRow label="Top P" value={s.settings.topP} min={0.05} max={1} step={0.05} onChange={(v) => s.setSettings({ topP: v })} hint="Nucleus sampling cut-off." />
        <SliderRow label="Max output tokens" value={s.settings.maxTokens} min={512} max={16384} step={512} onChange={(v) => s.setSettings({ maxTokens: v })} hint="Raise it if the tutor gets cut off mid-derivation." />
        <Toggle label="Stream tokens" on={s.settings.stream} set={(v) => s.setSettings({ stream: v })} hint="Render the reply as it arrives." />
        {s.session.mode === "understanding" && (
          <Toggle label={`${DEEP_MODE_LABEL}: hold the checkpoint rule`} on={s.settings.strictCheckpoint} set={(v) => s.setSettings({ strictCheckpoint: v })} hint={`Only used in ${DEEP_MODE_LABEL}. ${DIRECT_MODE_LABEL} always answers directly.`} />
        )}
        <Toggle label="Render figures" on={s.settings.showFigures} set={(v) => s.setSettings({ showFigures: v })} hint="Turn off if a model emits malformed plot blocks." />
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[11.5px] text-ink2">{label}</span>
        <span className="font-mono text-[11.5px] text-accent">{step < 1 ? value.toFixed(2) : value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="w-full cursor-pointer" />
      {hint && <p className="mt-1 text-[11px] leading-snug text-ink3">{hint}</p>}
    </div>
  );
}

function Toggle({ label, on, set, hint }: { label: string; on: boolean; set: (v: boolean) => void; hint?: string }) {
  return (
    <button onClick={() => set(!on)} className="focus-ring flex w-full items-start justify-between gap-3 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] text-ink2">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-snug text-ink3">{hint}</span>}
      </span>
      <span
        className="mt-0.5 flex h-[16px] w-[30px] shrink-0 items-center rounded-full border transition-colors"
        style={{ borderColor: on ? "var(--accent-2)" : "var(--line-hard)", background: on ? "var(--accent-2)" : "transparent" }}
      >
        <span className="h-[10px] w-[10px] rounded-full bg-paper transition-all" style={{ marginLeft: on ? 16 : 3 }} />
      </span>
    </button>
  );
}

export { uid };
