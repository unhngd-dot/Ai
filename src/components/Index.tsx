import { useMemo, useState } from "react";
import { Copy, Palette, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useStore } from "../lib/store";
import { providerById } from "../lib/providers";
import { resolveThemeDef } from "../lib/themes";
import { cn } from "../utils/cn";
import { Btn } from "./ui";

import { APP_NAME } from "../lib/brand";
import { IS_DORAEMON_APP_PREVIEW } from "../lib/previewMode";

function ago(ts: number) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export default function Index({
  open,
  onClose,
  onOpenApi,
  onOpenAppearance,
}: {
  open: boolean;
  onClose: () => void;
  onOpenApi: () => void;
  onOpenAppearance: () => void;
}) {
  const s = useStore();
  const auth = useAuth();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [savingRename, setSavingRename] = useState(false);

  const saveRename = async (id: string) => {
    const title = draft.trim();
    if (!title) {
      setRenameError("Study titles cannot be blank.");
      return;
    }
    setSavingRename(true);
    setRenameError(null);
    try {
      await s.renameSession(id, title);
      setEditing(null);
    } catch (e) {
      setRenameError(String(e instanceof Error ? e.message : e));
    } finally {
      setSavingRename(false);
    }
  };

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = needle
      ? s.sessions.filter(
          (x) =>
            x.title.toLowerCase().includes(needle) ||
            x.topic.toLowerCase().includes(needle) ||
            x.memory.some((m) => m.text.toLowerCase().includes(needle)) ||
            x.messages.some((m) => m.content.toLowerCase().includes(needle)),
        )
      : s.sessions;
    return [...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [s.sessions, q]);

  const p = providerById(s.settings.providerId);
  const ready = IS_DORAEMON_APP_PREVIEW ||
    !p.needsKey ||
    !!s.keys[p.id] ||
    !!auth.keyStatus[p.id] ||
    Boolean(auth.serverInfo?.serverProviders?.includes(p.id));

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          "story-index fixed inset-y-0 left-0 z-40 flex w-[248px] shrink-0 flex-col border-r border-line bg-rail transition-transform duration-300 lg:static lg:z-0",
          open ? "translate-x-0" : "-translate-x-full lg:hidden",
        )}
      >
        <div className="flex h-13 items-center justify-between gap-2 border-b border-linesoft px-4">
          <span className="story-wordmark"><img className="story-brand-icon" src={`${import.meta.env.BASE_URL}doraemon-icon.svg`} alt="" />{APP_NAME}<small>THE LITTLE STUDY ROOM</small></span>
          <button type="button" onClick={onClose} aria-label="Close studies sidebar" className="focus-ring shrink-0 rounded p-1 text-ink3 hover:text-ink lg:hidden">
            <X size={15} />
          </button>
        </div>

        <div className="space-y-2 px-3 py-3">
          <Btn
            variant="ink"
            size="sm"
            className="w-full justify-center rounded-lg"
            onClick={() => {
              s.addSession();
              onClose();
            }}
          >
            <Plus size={13} /> New adventure
          </Btn>
          {s.sessions.length > 2 && (
            <div className="relative">
              <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search…"
                className="w-full rounded-md border border-line bg-paper py-1.5 pl-7 pr-2 text-[12px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
              />
            </div>
          )}
        </div>

        <p className="story-index-label">YOUR STORY SO FAR</p>
        <div className="thin min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <div className="space-y-0.5">
            {list.map((x) => {
              const active = x.id === s.session?.id;
              return (
                <div
                  key={x.id}
                  className={cn(
                    "group relative flex items-center gap-1.5 rounded-md px-2.5 py-2 transition-colors",
                    active ? "bg-raise" : "hover:bg-raise",
                  )}
                >
                  {active && <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r bg-accent" />}
                  {editing === x.id ? (
                    <div className="min-w-0 flex-1">
                      <input
                        autoFocus
                        value={draft}
                        aria-label={`Rename ${x.title}`}
                        onChange={(e) => {
                          setDraft(e.target.value);
                          setRenameError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveRename(x.id);
                          if (e.key === "Escape" && !savingRename) {
                            setEditing(null);
                            setRenameError(null);
                          }
                        }}
                        className="w-full rounded border border-accent bg-paper px-1.5 py-1.5 text-[12.5px] text-ink outline-none"
                      />
                      <div className="mt-1 flex justify-end gap-1">
                        <button
                          type="button"
                          disabled={savingRename}
                          onClick={() => {
                            setEditing(null);
                            setRenameError(null);
                          }}
                          className="focus-ring min-h-9 rounded px-2 text-[11px] text-ink3 hover:bg-raise disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingRename}
                          onClick={() => void saveRename(x.id)}
                          className="focus-ring min-h-9 rounded bg-ink px-2.5 text-[11px] font-medium text-paper disabled:opacity-50"
                        >
                          {savingRename ? "Saving…" : "Save"}
                        </button>
                      </div>
                      {renameError && <p className="mt-1 text-[10.5px] leading-snug text-err">{renameError}</p>}
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          s.selectSession(x.id);
                          onClose();
                        }}
                        className="focus-ring min-w-0 flex-1 rounded text-left"
                      >
                        <div className={cn("truncate text-[12.5px]", active ? "font-medium text-ink" : "text-ink2")}>
                          {x.title}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-ink3">{ago(x.updatedAt)}</div>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={savingRename}
                          title="Rename"
                          aria-label={`Rename ${x.title}`}
                          onClick={() => {
                            setDraft(x.title);
                            setRenameError(null);
                            setEditing(x.id);
                          }}
                          className="focus-ring min-h-9 rounded px-1.5 text-[10.5px] font-medium text-accent hover:bg-raise"
                        >
                          Rename
                        </button>
                        <button type="button" title="Duplicate" onClick={() => s.duplicateSession(x.id)} className="focus-ring rounded p-1 text-ink3 hover:text-ink">
                          <Copy size={11} />
                        </button>
                        <button type="button" title="Delete" onClick={() => s.deleteSession(x.id)} className="focus-ring rounded p-1 text-ink3 hover:text-err">
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            {!list.length && <p className="px-2 py-5 text-center text-[12px] text-ink3">No match.</p>}
          </div>
        </div>

        <div className="story-pocket-note"><span className="story-pocket-icon" /><p>A pocket full of possibilities.<small>Bring your questions. We’ll find a way.</small></p></div>
        <div className="space-y-2 border-t border-linesoft px-3 py-3">
          <button
            type="button"
            onClick={() => {
              onOpenApi();
              onClose();
            }}
            className="focus-ring flex w-full items-center gap-2 rounded-lg border border-line bg-paper px-2.5 py-2 text-left transition-colors hover:border-linehard"
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: ready ? "var(--ok)" : "var(--warn)" }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11.5px] font-medium text-ink">{IS_DORAEMON_APP_PREVIEW ? "Scripted preview" : p.name}</span>
              <span className="block truncate font-mono text-[10px] text-ink3">{IS_DORAEMON_APP_PREVIEW ? "No API calls or keys" : s.model}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenAppearance();
              onClose();
            }}
            className="focus-ring flex w-full items-center gap-2 rounded-lg border border-line bg-paper px-2.5 py-2 text-left transition-colors hover:border-linehard"
          >
            <Palette size={13} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium text-ink">
              {resolveThemeDef(s.settings.theme, s.settings.appearance?.savedThemes).name}
            </span>
            <span className="flex shrink-0 items-center -space-x-1">
              <span className="h-3 w-3 rounded-full border border-paper" style={{ background: "var(--accent)" }} />
              <span className="h-3 w-3 rounded-full border border-paper" style={{ background: "var(--accent-2)" }} />
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
