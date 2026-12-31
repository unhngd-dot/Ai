import { useRef, useState } from "react";
import {
  Brain,
  Check,
  Download,
  FileText,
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
import { formatAppVersion } from "@/lib/version";
import { cn } from "@/lib/cn";

export type PocketTab = "memory" | "notes";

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

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] xl:hidden"
      />

      <aside
        className="fixed inset-y-0 right-0 z-40 flex w-[min(94vw,380px)] shrink-0 flex-col border-l shadow-xl xl:static xl:z-10 xl:shadow-none"
        style={{
          background: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          paddingTop: "var(--safe-top)",
          paddingRight: "var(--safe-right)",
        }}
      >
        {/* Header */}
        <div
          className="flex h-14 shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-5 w-6 items-center justify-center rounded-b-full border-2 text-[9px] font-bold"
              style={{
                background: "#ffffff",
                borderColor: "#142330",
                color: "#009fe8",
              }}
            >
              4D
            </span>
            <h3 className="text-[14.5px] font-bold" style={{ color: "var(--text-primary)" }}>
              4D Pocket
            </h3>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenModelPicker();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: "var(--dora-blue)" }}
            >
              <KeyRound size={12.5} />
              <span>API & Models</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 4D Pocket"
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: "var(--text-muted)" }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Focused 2-Tab Bar: Memory Bread & Course Notes */}
        <div
          className="grid grid-cols-2 border-b px-3 pt-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {(
            [
              { id: "memory", label: "Memory", icon: <Brain size={14} />, count: memory.length },
              { id: "notes", label: "Course Notes", icon: <FileText size={14} />, count: sources.length },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 border-b-2 pb-2.5 pt-2 text-[12.5px] font-semibold transition-colors",
                  active ? "border-[var(--dora-blue)]" : "border-transparent opacity-70 hover:opacity-100"
                )}
                style={{ color: active ? "var(--text-primary)" : "var(--text-secondary)" }}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.2 text-[10px] font-bold text-white"
                    style={{ background: "var(--dora-blue)" }}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-4">
          {tab === "memory" && (
            <div className="space-y-4">
              {/* Optional Learner Name */}
              <div
                className="flex items-center gap-2 rounded-2xl border px-3 py-2.5"
                style={{
                  background: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <User size={14} style={{ color: "var(--text-muted)" }} />
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      onUpdateSettings({ displayName: nameDraft.trim() });
                    }
                  }}
                  placeholder="Your name (optional)"
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {nameDraft.trim() !== (settings.displayName || "") && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ displayName: nameDraft.trim() })}
                    className="rounded-lg px-2.5 py-1 text-[11.5px] font-semibold text-white"
                    style={{ background: "var(--dora-blue)" }}
                  >
                    Save
                  </button>
                )}
              </div>

              {/* Add Memory Item */}
              <div
                className="rounded-2xl border p-3.5"
                style={{
                  background: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  Save key concepts, formulas, or learning goals locally so Doraemon tailors future explanations.
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1">
                  {(Object.keys(MEMORY_KIND_META) as MemoryKind[]).map((k) => {
                    const meta = MEMORY_KIND_META[k];
                    const active = memKind === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setMemKind(k)}
                        className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all"
                        style={
                          active
                            ? { background: meta.dot, color: "#ffffff" }
                            : { background: meta.badgeBg, color: meta.badgeText }
                        }
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex gap-1.5">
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
                    className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-2 text-[13px] outline-none"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="button"
                    disabled={!memText.trim()}
                    onClick={() => {
                      if (!memText.trim()) return;
                      onAddMemory(memKind, memText.trim());
                      setMemText("");
                    }}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40"
                    style={{ background: "var(--dora-blue)" }}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              {/* Memory Items */}
              <div className="space-y-2">
                {memory.length === 0 ? (
                  <p className="py-6 text-center text-[12.5px]" style={{ color: "var(--text-muted)" }}>
                    No saved memory cards yet. Bookmark takeaways from any reply!
                  </p>
                ) : (
                  memory.map((item) => {
                    const meta = MEMORY_KIND_META[item.kind] ?? MEMORY_KIND_META.known;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border p-3"
                        style={{
                          background: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span
                            className="rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                            style={{ background: meta.badgeBg, color: meta.badgeText }}
                          >
                            {meta.label}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onPracticeMemory(item)}
                              className="rounded-lg px-2 py-0.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                              style={{ color: "var(--dora-blue)" }}
                            >
                              Quiz me
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleMemorySettled(item.id, !item.settled)}
                              title={item.settled ? "Solid" : "Mark solid"}
                              className="rounded-md p-1 transition-colors hover:bg-[var(--bg-hover)]"
                              style={{ color: item.settled ? "#10b981" : "var(--text-muted)" }}
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMemory(item.id)}
                              title="Delete"
                              className="rounded-md p-1 transition-colors hover:text-red-500"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <p className="text-[13px] leading-snug" style={{ color: "var(--text-primary)" }}>
                          {item.text}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-4">
              <div
                className="space-y-2.5 rounded-2xl border p-3.5"
                style={{
                  background: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  Paste lecture notes, textbook chapters, or syllabus details. Doraemon grounds answers in your exact material.
                </p>

                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Title (e.g. Lecture 3 — Thermodynamics)"
                  className="w-full rounded-xl border bg-transparent px-3 py-2 text-[13px] outline-none"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />

                <textarea
                  rows={5}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Paste notes or definitions…"
                  className="w-full resize-none rounded-xl border bg-transparent p-3 text-[13px] leading-relaxed outline-none"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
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
                  className="w-full rounded-xl py-2 text-[13px] font-semibold text-white transition-opacity disabled:opacity-40"
                  style={{ background: "var(--dora-blue)" }}
                >
                  Attach to Chat
                </button>
              </div>

              <div className="space-y-2">
                {sources.length === 0 ? (
                  <p className="py-5 text-center text-[12.5px]" style={{ color: "var(--text-muted)" }}>
                    No course notes attached yet.
                  </p>
                ) : (
                  sources.map((src) => (
                    <div
                      key={src.id}
                      className="rounded-2xl border p-3"
                      style={{
                        background: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
                          {src.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSource(src.id)}
                          className="rounded p-1 hover:text-red-500"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                        {src.content}
                      </p>
                      <span className="mt-1 block font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                        {src.charCount.toLocaleString()} chars
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer: Local Backup Export/Import + Version / Android Update Check */}
        <div
          className="shrink-0 space-y-2 border-t px-4 pt-2.5"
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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Download size={12} />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Upload size={12} />
              <span>Import JSON</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
            <span className="font-mono">{formatAppVersion(updates.currentVersion)}</span>
            {updates.isAndroid ? (
              <button
                type="button"
                disabled={updates.checking}
                onClick={() => void updates.checkForUpdates()}
                className="inline-flex items-center gap-1 font-medium hover:underline"
                style={{ color: "var(--dora-blue)" }}
              >
                <RefreshCw size={11} className={updates.checking ? "animate-spin" : ""} />
                <span>{updates.checking ? "Checking…" : "Check for updates"}</span>
              </button>
            ) : (
              <span>Saved locally on device</span>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
