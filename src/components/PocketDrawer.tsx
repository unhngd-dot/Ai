import { useRef, useState } from "react";
import {
  Brain,
  Check,
  Download,
  FileText,
  Info,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import {
  MEMORY_KIND_META,
  type MemoryItem,
  type MemoryKind,
  type SourceDocument,
  type WorkspaceSettings,
} from "@/lib/types";
import { useAppUpdates } from "./AndroidUpdateChecker";
import { AboutSection } from "./AboutSection";
import { formatAppVersion } from "@/lib/version";
import { cn } from "@/lib/cn";

export type PocketTab = "memory" | "notes" | "about";

export interface PocketDrawerProps {
  open: boolean;
  tab: PocketTab;
  onTabChange: (tab: PocketTab) => void;
  onClose: () => void;
  settings: WorkspaceSettings;
  onUpdateSettings: (patch: Record<string, unknown>) => void;
  onOpenModelPicker: () => void;
  memory: MemoryItem[];
  onAddMemory: (kind: MemoryKind, text: string) => void;
  onToggleMemorySettled: (id: string, settled: boolean) => void;
  onDeleteMemory: (id: string) => void;
  onPracticeMemory: (item: MemoryItem) => void;
  sources: SourceDocument[];
  onAddSource: (title: string, content: string) => void;
  onDeleteSource: (sourceId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function PocketDrawer({
  open,
  tab,
  onTabChange,
  onClose,
  settings,
  onUpdateSettings,
  onOpenModelPicker,
  memory,
  onAddMemory,
  onToggleMemorySettled,
  onDeleteMemory,
  onPracticeMemory,
  sources,
  onAddSource,
  onDeleteSource,
  onExportBackup,
  onImportBackup,
}: PocketDrawerProps) {
  const [memKind, setMemKind] = useState<MemoryKind>("known");
  const [memText, setMemText] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [nameDraft, setNameDraft] = useState(settings.displayName || "");
  const importInputRef = useRef<HTMLInputElement>(null);
  const updates = useAppUpdates();

  if (!open) return null;

  const cardStyle = {
    background: "var(--bg-elevated)",
    borderColor: "var(--border-subtle)",
  } as const;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[3px] xl:hidden"
        aria-hidden="true"
      />

      <aside
        className="pocket-drawer glass animate-slide-in-right fixed inset-y-0 right-0 z-40 flex w-[min(94vw,400px)] shrink-0 flex-col border-l shadow-[var(--shadow-float)] xl:static xl:z-10 xl:shadow-none"
        style={{
          background: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          paddingTop: "var(--safe-top)",
          paddingRight: "var(--safe-right)",
        }}
      >
        <div
          className="flex h-[72px] shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-9 w-10 items-center justify-center rounded-b-[14px] rounded-t-xl border-2 text-[10px] font-extrabold shadow-[var(--shadow-card)]"
              style={{
                background: "var(--bg-elevated)",
                borderColor: "var(--text-primary)",
                color: "var(--accent-text)",
              }}
            >
              4D
            </span>
            <div>
              <h3 className="text-[14.5px] font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
                4D Pocket
              </h3>
              <p className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                Your learning, kept close
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenModelPicker();
              }}
              aria-label="API & Models"
              className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: "var(--accent-text)" }}
            >
              <KeyRound size={13} />
              <span className="hidden sm:inline">API & Models</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 4D Pocket"
              className="icon-btn h-9 w-9 rounded-xl"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="shrink-0 px-4 pt-3">
          <div
            className="grid grid-cols-3 gap-1 rounded-2xl border p-1"
            style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
            role="tablist"
            aria-label="4D Pocket sections"
          >
            {(
              [
                { id: "memory", label: "Memory", icon: <Brain size={14} />, count: memory.length },
                { id: "notes", label: "Notes", icon: <FileText size={14} />, count: sources.length },
                { id: "about", label: "About", icon: <Info size={14} />, count: 0 },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-label={item.id === "notes" ? "Course Notes" : item.label}
                  aria-selected={active}
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    "flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11.5px] font-bold transition-all",
                    active ? "shadow-[var(--shadow-card)]" : "opacity-60 hover:opacity-100"
                  )}
                  style={{
                    background: active ? "var(--bg-elevated)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.count > 0 && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold"
                      style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-5">
          {tab === "memory" && (
            <div className="space-y-4">
              <div
                className="flex items-center gap-2 rounded-[12px] border px-3 py-2.5 shadow-[var(--shadow-card)]"
                style={cardStyle}
              >
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                >
                  <User size={14} />
                </span>
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onUpdateSettings({ displayName: nameDraft.trim() });
                  }}
                  placeholder="Your name (optional)"
                  aria-label="Your name"
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
                  style={{ color: "var(--text-primary)" }}
                />
                {nameDraft.trim() !== (settings.displayName || "") && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ displayName: nameDraft.trim() })}
                    className="btn-primary px-3 py-1 text-[11px]"
                  >
                    Save
                  </button>
                )}
              </div>

              <section
                className="ui-card rounded-[14px] border p-4 shadow-[var(--shadow-card)]"
                style={cardStyle}
                aria-labelledby="add-memory-heading"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                  >
                    <Plus size={14} />
                  </span>
                  <div>
                    <h4 id="add-memory-heading" className="text-[13px] font-extrabold" style={{ color: "var(--text-primary)" }}>
                      Add a learning anchor
                    </h4>
                    <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                      Save a concept, formula, or goal. Doraemon can use it to make future explanations more personal.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(Object.keys(MEMORY_KIND_META) as MemoryKind[]).map((k) => {
                    const meta = MEMORY_KIND_META[k];
                    const active = memKind === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setMemKind(k)}
                        aria-pressed={active}
                        className="rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-transform hover:scale-105"
                        style={{
                          background: meta.badgeBg,
                          color: "var(--text-primary)",
                          boxShadow: active
                            ? `inset 0 0 0 1px ${meta.dot}`
                            : "inset 0 0 0 1px transparent",
                        }}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    value={memText}
                    onChange={(e) => setMemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && memText.trim()) {
                        onAddMemory(memKind, memText.trim());
                        setMemText("");
                      }
                    }}
                    placeholder="Add concept, notation, or goal…"
                    aria-label="New memory"
                    className="min-w-0 flex-1 rounded-[10px] border bg-transparent px-3 py-2 text-[12.5px] outline-none transition-colors focus:border-[var(--border-strong)] placeholder:text-[var(--text-muted)]"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
                  />
                  <button
                    type="button"
                    disabled={!memText.trim()}
                    onClick={() => {
                      if (!memText.trim()) return;
                      onAddMemory(memKind, memText.trim());
                      setMemText("");
                    }}
                    aria-label="Save memory"
                    className="btn-primary inline-flex h-10 w-10 shrink-0 items-center justify-center disabled:opacity-40"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </section>

              <section aria-labelledby="saved-memory-heading">
                <div className="mb-2 flex items-center justify-between px-1">
                  <h4 id="saved-memory-heading" className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: "var(--text-muted)" }}>
                    Saved memories
                  </h4>
                  {memory.length > 0 && <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>{memory.length}</span>}
                </div>
                {memory.length === 0 ? (
                  <div
                    className="ui-card rounded-[14px] border border-dashed px-4 py-7 text-center"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                  >
                    <Brain size={22} className="mx-auto mb-2 opacity-55" />
                    <p className="text-[12px] leading-relaxed">No memory cards yet.<br />Bookmark a takeaway from any reply.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {memory.map((item) => {
                      const meta = MEMORY_KIND_META[item.kind] ?? MEMORY_KIND_META.known;
                      return (
                        <article
                          key={item.id}
                          className={cn(
                            "ui-card rounded-[14px] border p-3.5 transition-all hover:shadow-[var(--shadow-card)]",
                            item.settled && "opacity-75"
                          )}
                          style={cardStyle}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                              style={{
                                background: meta.badgeBg,
                                color: "var(--text-primary)",
                                boxShadow: `inset 0 0 0 1px ${meta.dot}`,
                              }}
                            >
                              {meta.label}
                            </span>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => onPracticeMemory(item)}
                                className="rounded-lg px-2 py-1 text-[10.5px] font-bold transition-colors hover:bg-[var(--bg-hover)]"
                                style={{ color: "var(--accent-text)" }}
                              >
                                Quiz me
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleMemorySettled(item.id, !item.settled)}
                                title={item.settled ? "Solid" : "Mark solid"}
                                aria-label={item.settled ? "Mark memory as learning" : "Mark memory as solid"}
                                className="icon-btn h-7 w-7"
                                style={{ color: item.settled ? "#10b981" : "var(--text-muted)" }}
                              >
                                <Check size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMemory(item.id)}
                                title="Delete"
                                aria-label="Delete memory"
                                className="icon-btn h-7 w-7 hover:text-red-500"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                          <p className="text-[12.5px] leading-relaxed" style={{ color: "var(--text-primary)" }}>
                            {item.text}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-4">
              <section
                className="space-y-3 ui-card rounded-[14px] border p-4 shadow-[var(--shadow-card)]"
                style={cardStyle}
                aria-labelledby="add-notes-heading"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                  >
                    <FileText size={14} />
                  </span>
                  <div>
                    <h4 id="add-notes-heading" className="text-[13px] font-extrabold" style={{ color: "var(--text-primary)" }}>
                      Ground your next answer
                    </h4>
                    <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                      Paste lecture notes, a chapter, or syllabus details. Doraemon will match your exact material.
                    </p>
                  </div>
                </div>

                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Title (e.g. Lecture 3 — Thermodynamics)"
                  aria-label="Course notes title"
                  className="w-full rounded-[10px] border bg-transparent px-3 py-2 text-[12.5px] outline-none transition-colors focus:border-[var(--border-strong)] placeholder:text-[var(--text-muted)]"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
                />
                <textarea
                  rows={5}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Paste notes or definitions…"
                  aria-label="Course notes content"
                  className="w-full resize-none rounded-[10px] border bg-transparent p-3 text-[12.5px] leading-relaxed outline-none transition-colors focus:border-[var(--border-strong)] placeholder:text-[var(--text-muted)]"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
                />
                <button
                  type="button"
                  disabled={!noteBody.trim()}
                  onClick={() => {
                    if (!noteBody.trim()) return;
                    onAddSource(noteTitle.trim() || "Course Notes", noteBody.trim());
                    setNoteTitle("");
                    setNoteBody("");
                  }}
                  className="btn-primary w-full rounded-[10px] py-2.5 text-[12.5px] disabled:opacity-40"
                >
                  Attach to Chat
                </button>
              </section>

              <section aria-labelledby="attached-notes-heading">
                <div className="mb-2 flex items-center justify-between px-1">
                  <h4 id="attached-notes-heading" className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: "var(--text-muted)" }}>
                    Attached material
                  </h4>
                  {sources.length > 0 && <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>{sources.length}</span>}
                </div>
                {sources.length === 0 ? (
                  <div
                    className="ui-card rounded-[14px] border border-dashed px-4 py-7 text-center"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                  >
                    <FileText size={22} className="mx-auto mb-2 opacity-55" />
                    <p className="text-[12px] leading-relaxed">No course notes attached yet.<br />Add some context above.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sources.map((src) => (
                      <article key={src.id} className="ui-card rounded-[14px] border p-3.5 shadow-[var(--shadow-card)]" style={cardStyle}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            <span
                              className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
                              style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                            >
                              <FileText size={13} />
                            </span>
                            <span className="truncate text-[12.5px] font-bold" style={{ color: "var(--text-primary)" }}>
                              {src.title}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteSource(src.id)}
                            aria-label={`Delete ${src.title}`}
                            className="icon-btn h-7 w-7 shrink-0 hover:text-red-500"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                          {src.content}
                        </p>
                        <span className="mt-2 block font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                          {src.charCount.toLocaleString()} chars
                        </span>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
          {tab === "about" && (
            <AboutSection version={updates.currentVersion} onOpenModelPicker={onOpenModelPicker} />
          )}
        </div>

        <div
          className="shrink-0 space-y-2.5 border-t px-4 pt-3"
          style={{
            borderColor: "var(--border-subtle)",
            paddingBottom: "max(0.8rem, calc(var(--safe-bottom) + 0.6rem))",
          }}
        >
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = "";
            }}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="btn-ghost inline-flex flex-1 items-center justify-center gap-1.5 rounded-[10px] py-2 text-[11px] font-bold"
            >
              <Download size={12} />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="btn-ghost inline-flex flex-1 items-center justify-center gap-1.5 rounded-[10px] py-2 text-[11px] font-bold"
            >
              <Upload size={12} />
              <span>Import JSON</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-[10.5px]" style={{ color: "var(--text-muted)" }}>
            <span className="font-mono">{formatAppVersion(updates.currentVersion)}</span>
            {updates.isAndroid ? (
              <button
                type="button"
                disabled={updates.checking}
                onClick={() => void updates.checkForUpdates()}
                className="inline-flex items-center gap-1 font-bold hover:underline"
                style={{ color: "var(--accent-text)" }}
              >
                <RefreshCw size={11} className={updates.checking ? "animate-spin" : ""} />
                <span>{updates.checking ? "Checking…" : "Check for updates"}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Check size={11} className="text-emerald-500" />
                Saved locally on device
              </span>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
