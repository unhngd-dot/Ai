import { useMemo, useState } from "react";
import { Copy, Palette, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useStore } from "../lib/store";
import { providerById } from "../lib/providers";
import { resolveThemeDef } from "../lib/themes";
import { cn } from "../utils/cn";
import { Btn } from "./ui";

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
  const ready =
    !p.needsKey ||
    !!s.keys[p.id] ||
    !!auth.keyStatus[p.id] ||
    Boolean(auth.serverInfo?.serverProviders?.includes(p.id));

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] shrink-0 flex-col border-r border-line bg-rail transition-transform duration-300 lg:static lg:z-0",
          open ? "translate-x-0" : "-translate-x-full lg:hidden",
        )}
      >
        <div className="flex h-13 items-center justify-between gap-2 border-b border-linesoft px-4">
          <span className="display truncate text-[14.5px] font-semibold text-ink">Miko</span>
          <button type="button" onClick={onClose} className="focus-ring shrink-0 rounded p-1 text-ink3 hover:text-ink lg:hidden">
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
            <Plus size={13} /> New study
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
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          s.renameSession(x.id, draft.trim());
                          setEditing(null);
                        }
                        if (e.key === "Escape") setEditing(null);
                      }}
                      onBlur={() => {
                        s.renameSession(x.id, draft.trim());
                        setEditing(null);
                      }}
                      className="min-w-0 flex-1 rounded border border-accent bg-paper px-1.5 py-0.5 text-[12.5px] text-ink outline-none"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          s.selectSession(x.id);
                          onClose();
                        }}
                        onDoubleClick={() => {
                          setDraft(x.title);
                          setEditing(x.id);
                        }}
                        className="focus-ring min-w-0 flex-1 rounded text-left"
                      >
                        <div className={cn("truncate text-[12.5px]", active ? "font-medium text-ink" : "text-ink2")}>
                          {x.title}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-ink3">{ago(x.updatedAt)}</div>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button type="button" title="Duplicate" onClick={() => s.duplicateSession(x.id)} className="rounded p-1 text-ink3 hover:text-ink">
                          <Copy size={11} />
                        </button>
                        <button
                          type="button"
                          title="Rename"
                          onClick={() => {
                            setDraft(x.title);
                            setEditing(x.id);
                          }}
                          className="rounded p-1 text-ink3 hover:text-ink"
                        >
                          <Pencil size={11} />
                        </button>
                        <button type="button" title="Delete" onClick={() => s.deleteSession(x.id)} className="rounded p-1 text-ink3 hover:text-err">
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
              <span className="block truncate text-[11.5px] font-medium text-ink">{p.name}</span>
              <span className="block truncate font-mono text-[10px] text-ink3">{s.model}</span>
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
