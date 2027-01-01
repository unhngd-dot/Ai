import { useMemo, useState } from "react";
import {
  Check,
  KeyRound,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { DoraemonCharacter } from "./doraemon/DoraemonCharacter";
import type { StudySummary, ThemeId } from "@/lib/types";
import { DORAEMON_THEMES } from "@/lib/themes";
import { cn } from "@/lib/cn";

export interface SidebarProps {
  open: boolean;
  onClose: () => void;
  studies: StudySummary[];
  activeStudyId: string | null;
  onSelectStudy: (id: string) => void;
  onNewChat: () => void;
  onTogglePin: (id: string, nextPinned: boolean) => void;
  onRenameStudy: (id: string, title: string) => void;
  onDeleteStudy: (id: string) => void;
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  onOpenModelPicker: () => void;
  activeModelLabel: string;
  hasActiveKey: boolean;
}

const THEME_SWATCHES: Record<ThemeId, string> = {
  "doraemon-sky": "linear-gradient(135deg, #009fe8, #f5b800)",
  "nobita-warm": "linear-gradient(135deg, #f3ead8, #eba800)",
  "anywhere-rose": "linear-gradient(135deg, #f472b6, #009fe8)",
  "starlight-dark": "linear-gradient(135deg, #11161f, #29b6f6)",
};

export function Sidebar({
  open,
  onClose,
  studies,
  activeStudyId,
  onSelectStudy,
  onNewChat,
  onTogglePin,
  onRenameStudy,
  onDeleteStudy,
  theme,
  onChangeTheme,
  onOpenModelPicker,
  activeModelLabel,
  hasActiveKey,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return studies;
    return studies.filter(
      (s) => s.title.toLowerCase().includes(q) || s.topic.toLowerCase().includes(q)
    );
  }, [studies, query]);

  const pinnedStudies = filtered.filter((s) => s.pinned);
  const recentStudies = filtered.filter((s) => !s.pinned);

  const renderRow = (study: StudySummary) => {
    const isActive = study.id === activeStudyId;
    const isEditing = editingId === study.id;

    return (
      <div
        key={study.id}
        className={cn(
          "group relative flex items-center gap-2 rounded-2xl border px-2.5 py-2 text-[13px] transition-all",
          isActive
            ? "border-[var(--border-strong)] font-semibold shadow-[var(--shadow-card)]"
            : "border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
        )}
        style={{
          background: isActive ? "var(--dora-blue-soft)" : "transparent",
          color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
        }}
      >
        {isActive && (
          <span
            className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full"
            style={{ background: "var(--btn-gradient)" }}
            aria-hidden="true"
          />
        )}
        <span
          className={cn(
            "ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg",
            isActive ? "bg-[var(--bg-elevated)]" : "bg-[var(--bg-subtle)]"
          )}
          title={study.mode === "understanding" ? "Deep concepts" : "Direct answers"}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              background: study.mode === "understanding" ? "var(--dora-bell)" : "var(--dora-blue)",
            }}
          />
        </span>

        {isEditing ? (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (draftTitle.trim()) onRenameStudy(study.id, draftTitle.trim());
                  setEditingId(null);
                } else if (e.key === "Escape") {
                  setEditingId(null);
                }
              }}
              className="min-w-0 flex-1 rounded-lg border bg-transparent px-2 py-1 text-[13px] outline-none"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (draftTitle.trim()) onRenameStudy(study.id, draftTitle.trim());
                setEditingId(null);
              }}
              className="icon-btn h-7 w-7"
              aria-label="Save title"
            >
              <Check size={13} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onSelectStudy(study.id);
              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                onClose();
              }
            }}
            className="min-w-0 flex-1 truncate py-0.5 text-left"
          >
            {study.title || "Untitled Study"}
          </button>
        )}

        {!isEditing && (
          <div className="hidden items-center gap-0.5 group-hover:flex group-focus-within:flex">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(study.id, !study.pinned);
              }}
              title={study.pinned ? "Unpin" : "Pin"}
              aria-label={study.pinned ? "Unpin conversation" : "Pin conversation"}
              className="icon-btn h-7 w-7"
            >
              <Pin size={12} className={study.pinned ? "fill-current" : ""} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditingId(study.id);
                setDraftTitle(study.title);
              }}
              title="Rename"
              aria-label="Rename conversation"
              className="icon-btn h-7 w-7"
            >
              <Pencil size={12} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteStudy(study.id);
              }}
              title="Delete"
              aria-label="Delete conversation"
              className="icon-btn h-7 w-7 hover:text-red-500"
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px] lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "glass fixed inset-y-0 left-0 z-40 flex w-[280px] shrink-0 flex-col border-r transition-all duration-300 ease-out lg:static",
          open ? "translate-x-0" : "-translate-x-full lg:hidden"
        )}
        style={{
          background: "color-mix(in srgb, var(--bg-sidebar) 88%, transparent)",
          borderColor: "var(--border-subtle)",
          paddingTop: "var(--safe-top)",
          paddingLeft: "var(--safe-left)",
        }}
      >
        <div className="flex h-[72px] shrink-0 items-center justify-between px-4">
          <button
            type="button"
            onClick={onNewChat}
            className="flex min-w-0 items-center gap-2.5 rounded-2xl px-1 py-1 text-left transition-opacity hover:opacity-90"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl p-[2px] shadow-[var(--shadow-card)]"
              style={{ background: "var(--avatar-ring)" }}
            >
              <span
                className="flex h-full w-full items-center justify-center overflow-hidden rounded-[14px]"
                style={{ background: "var(--bg-elevated)" }}
              >
                <DoraemonCharacter avatarOnly size={30} />
              </span>
            </span>
            <span className="min-w-0">
              <span
                className="block truncate text-[15px] font-extrabold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                Doraemon
              </span>
              <span
                className="block truncate text-[10px] font-medium tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                Your learning companion
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close sidebar (⌘B)"
            aria-label="Close sidebar"
            className="icon-btn h-9 w-9 shrink-0 rounded-xl"
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

        <div className="space-y-2.5 px-3 pb-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                onClose();
              }
            }}
            className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_20px_-8px_var(--glow)] transition-all hover:-translate-y-px hover:brightness-105 active:translate-y-0"
            style={{ background: "var(--btn-gradient)" }}
          >
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-xl bg-white/20">
                <Plus size={14} strokeWidth={2.6} />
              </span>
              <span>New chat</span>
            </span>
            <kbd className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/80">
              ⌘N
            </kbd>
          </button>

          <div
            className="flex items-center gap-2 rounded-2xl border px-3 py-2 transition-colors focus-within:border-[var(--border-strong)]"
            style={{
              background: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search size={14} style={{ color: "var(--text-muted)" }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations…"
              aria-label="Search conversations"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="icon-btn h-6 w-6"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
          {pinnedStudies.length > 0 && (
            <section>
              <div
                className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.16em]"
                style={{ color: "var(--text-muted)" }}
              >
                Pinned
              </div>
              <div className="space-y-1">{pinnedStudies.map(renderRow)}</div>
            </section>
          )}

          <section>
            <div
              className="mb-2 flex items-center justify-between px-2 text-[10px] font-bold uppercase tracking-[0.16em]"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{pinnedStudies.length > 0 ? "Recent" : "Conversations"}</span>
              {recentStudies.length > 0 && <span>{recentStudies.length}</span>}
            </div>
            {recentStudies.length === 0 ? (
              <div
                className="mx-1 rounded-2xl border border-dashed px-3 py-5 text-center"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
              >
                <MessageSquareText size={18} className="mx-auto mb-2 opacity-60" />
                <p className="text-[12px] leading-relaxed">
                  {query ? "No matching conversations." : "Your next idea starts here."}
                </p>
              </div>
            ) : (
              <div className="space-y-1">{recentStudies.map(renderRow)}</div>
            )}
          </section>
        </div>

        <div
          className="shrink-0 space-y-2.5 border-t px-3 pt-3"
          style={{
            borderColor: "var(--border-subtle)",
            paddingBottom: "max(0.75rem, calc(var(--safe-bottom) + 0.6rem))",
          }}
        >
          <div
            className="flex items-center justify-between rounded-2xl border px-3 py-2.5"
            style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
          >
            <span
              className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold"
              style={{ color: "var(--text-secondary)" }}
            >
              {theme === "starlight-dark" ? <Moon size={13} /> : <Sun size={13} />}
              <span>Atmosphere</span>
            </span>
            <div className="flex items-center gap-1.5">
              {(Object.keys(DORAEMON_THEMES) as ThemeId[]).map((tId) => {
                const def = DORAEMON_THEMES[tId];
                const selected = theme === tId;
                return (
                  <button
                    key={tId}
                    type="button"
                    title={def.name}
                    aria-label={def.name}
                    aria-pressed={selected}
                    onClick={() => onChangeTheme(tId)}
                    className={cn(
                      "h-5 w-5 rounded-full border-2 transition-transform hover:scale-110",
                      selected && "scale-110 ring-2 ring-[var(--ring)] ring-offset-2 ring-offset-[var(--bg-subtle)]"
                    )}
                    style={{
                      background: THEME_SWATCHES[tId],
                      borderColor: selected ? "var(--bg-elevated)" : "rgba(127, 127, 127, 0.25)",
                    }}
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenModelPicker}
            className="flex w-full items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition-all hover:-translate-y-px hover:shadow-[var(--shadow-card)]"
            style={{
              background: hasActiveKey ? "var(--bg-elevated)" : "var(--dora-blue-soft)",
              borderColor: hasActiveKey ? "var(--border-subtle)" : "var(--border-strong)",
            }}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full shadow-[0_0_0_3px_var(--bg-hover)]",
                  hasActiveKey ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              <span className="min-w-0">
                <span className="block truncate text-[11.5px] font-semibold" style={{ color: "var(--text-primary)" }}>
                  {activeModelLabel}
                </span>
                <span className="block text-[10px]" style={{ color: "var(--text-muted)" }}>
                  {hasActiveKey ? "Ready to learn" : "Setup required"}
                </span>
              </span>
            </span>
            <span
              className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold"
              style={{ color: "var(--dora-blue)" }}
            >
              <KeyRound size={12} />
              <span>{hasActiveKey ? "Model" : "Set up"}</span>
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
