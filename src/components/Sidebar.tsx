"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  KeyRound,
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
          "group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13.5px] transition-colors",
          isActive ? "font-medium" : "hover:bg-[var(--bg-hover)]"
        )}
        style={
          isActive
            ? {
                background: "var(--dora-blue-soft)",
                color: "var(--text-primary)",
              }
            : { color: "var(--text-secondary)" }
        }
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            background: study.mode === "understanding" ? "var(--dora-bell)" : "var(--dora-blue)",
          }}
          title={study.mode === "understanding" ? "Deep Tutor" : "Direct Answers"}
        />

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
              className="min-w-0 flex-1 rounded-md border bg-transparent px-1.5 py-0.5 text-[13px] outline-none"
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
              className="rounded p-1 hover:bg-black/10"
              aria-label="Save title"
            >
              <Check size={12.5} />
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
            className="min-w-0 flex-1 truncate text-left"
          >
            {study.title || "Untitled Study"}
          </button>
        )}

        {!isEditing && (
          <div className="hidden items-center gap-0.5 group-hover:flex">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(study.id, !study.pinned);
              }}
              title={study.pinned ? "Unpin" : "Pin"}
              className="rounded-md p-1 opacity-70 hover:bg-black/10 hover:opacity-100"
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
              className="rounded-md p-1 opacity-70 hover:bg-black/10 hover:opacity-100"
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
              className="rounded-md p-1 opacity-70 hover:bg-red-500/15 hover:text-red-500 hover:opacity-100"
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
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[1px] lg:hidden"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[272px] shrink-0 flex-col border-r transition-all duration-200 ease-out lg:static",
          open ? "translate-x-0" : "-translate-x-full lg:hidden"
        )}
        style={{
          background: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          paddingTop: "var(--safe-top)",
          paddingLeft: "var(--safe-left)",
        }}
      >
        {/* Top Brand & Collapse */}
        <div className="flex h-14 shrink-0 items-center justify-between px-3.5">
          <button
            type="button"
            onClick={onNewChat}
            className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition-opacity hover:opacity-90"
          >
            <DoraemonCharacter avatarOnly size={28} />
            <span className="text-[15.5px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Doraemon
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close sidebar (⌘B)"
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

        {/* New Chat & Search */}
        <div className="space-y-1.5 px-3 pb-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                onClose();
              }
            }}
            className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[13.5px] font-medium transition-all hover:brightness-[0.99] active:scale-[0.99]"
            style={{
              background: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-white"
                style={{ background: "var(--dora-blue)" }}
              >
                <Plus size={13} strokeWidth={2.6} />
              </span>
              <span>New chat</span>
            </span>
            <kbd className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
              ⌘N
            </kbd>
          </button>

          <div
            className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5"
            style={{
              background: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search size={13.5} style={{ color: "var(--text-muted)" }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats…"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:opacity-65"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} style={{ color: "var(--text-muted)" }}>
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
          {pinnedStudies.length > 0 && (
            <div>
              <div
                className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Pinned
              </div>
              <div className="space-y-0.5">{pinnedStudies.map(renderRow)}</div>
            </div>
          )}

          <div>
            <div
              className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {pinnedStudies.length > 0 ? "Recent" : "Conversations"}
            </div>
            {recentStudies.length === 0 ? (
              <p className="px-2.5 py-3 text-[12.5px]" style={{ color: "var(--text-muted)" }}>
                {query ? "No matching chats." : "Your conversations appear here."}
              </p>
            ) : (
              <div className="space-y-0.5">{recentStudies.map(renderRow)}</div>
            )}
          </div>
        </div>

        {/* Bottom Dock: Theme Swatches & Model/Key Picker (Kept clear of bottom system bar) */}
        <div
          className="shrink-0 space-y-2 border-t px-3 pt-3"
          style={{
            borderColor: "var(--border-subtle)",
            paddingBottom: "max(0.75rem, calc(var(--safe-bottom) + 0.6rem))",
          }}
        >
          <div className="flex items-center justify-between rounded-xl px-2.5 py-1.5" style={{ background: "var(--bg-subtle)" }}>
            <span className="inline-flex items-center gap-1.5 text-[12px]" style={{ color: "var(--text-secondary)" }}>
              {theme === "starlight-dark" ? <Moon size={13} /> : <Sun size={13} />}
              <span>Theme</span>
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
                    onClick={() => onChangeTheme(tId)}
                    className={cn(
                      "h-4.5 w-4.5 rounded-full border transition-transform",
                      selected && "scale-115 ring-2 ring-[var(--dora-blue)]"
                    )}
                    style={{
                      background:
                        tId === "doraemon-sky"
                          ? "#009fe8"
                          : tId === "nobita-warm"
                          ? "#f3ead8"
                          : tId === "anywhere-rose"
                          ? "#f472b6"
                          : "#11161f",
                      borderColor: "rgba(0,0,0,0.2)",
                    }}
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenModelPicker}
            className="flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-[12px] transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: hasActiveKey ? "var(--border-subtle)" : "var(--border-strong)",
              color: "var(--text-secondary)",
            }}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span
                className={cn("h-2 w-2 shrink-0 rounded-full", hasActiveKey ? "bg-emerald-500" : "bg-amber-500")}
              />
              <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                {activeModelLabel}
              </span>
            </span>
            <span
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium"
              style={{ color: "var(--dora-blue)" }}
            >
              <KeyRound size={11.5} />
              <span>{hasActiveKey ? "Model" : "Set Key"}</span>
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
