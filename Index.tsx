import { useMemo, useState } from "react";
import { BookOpen, Copy, Moon, Pencil, Plus, Search, Sun, Trash2, X } from "lucide-react";
import { useStore } from "../lib/store";
import { providerById } from "../lib/providers";
import { cn } from "../utils/cn";
import { Btn, Tag } from "./ui";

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
}: {
  open: boolean;
  onClose: () => void;
}) {
  const s = useStore();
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
  const ready = !p.needsKey || !!s.keys[p.id];

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-line bg-paper transition-transform duration-300 lg:static lg:z-0",
          open ? "translate-x-0" : "-translate-x-full lg:hidden",
        )}
      >
        {/* masthead */}
        <div className="border-b border-line px-4 pb-3.5 pt-4">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="display text-[15px] leading-tight">First Principles</h1>
              <p className="mt-0.5 text-[10.5px] italic text-ink3">a study tutor that remembers you</p>
            </div>
            <button onClick={onClose} className="ring rounded p-1 text-ink3 hover:text-ink lg:hidden">
              <X size={15} />
            </button>
          </div>
        </div>

        {/* actions */}
        <div className="space-y-1.5 px-3 py-3">
          <Btn variant="ink" className="w-full justify-center" onClick={() => { s.addSession(); onClose(); }}>
            <Plus size={13} /> New study
          </Btn>
          <div className="relative">
            <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search your studies…"
              className="w-full rounded-md border border-line bg-paper2 py-1.5 pl-7 pr-2 text-[12px] text-ink placeholder:text-ink3 outline-none"
            />
          </div>
        </div>

        {/* sessions */}
        <div className="thin min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <div className="px-1.5 pb-1.5 text-[10px] tracking-[0.14em] text-ink3 uppercase">Studies</div>
          <div className="space-y-0.5">
            {list.map((x) => {
              const active = x.id === s.session?.id;
              const last = x.messages[x.messages.length - 1];
              const gaps = x.memory.filter((m) => m.kind === "gap" || m.kind === "misconception").length;
              return (
                <div key={x.id} className={cn("group relative rounded-md px-2 py-2 transition-colors", active ? "bg-raise" : "hover:bg-raise")}>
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
                      className="w-full rounded border border-accent bg-paper px-1.5 py-0.5 text-[12px] text-ink outline-none"
                    />
                  ) : (
                    <button
                      onClick={() => {
                        s.selectSession(x.id);
                        onClose();
                      }}
                      onDoubleClick={() => {
                        setDraft(x.title);
                        setEditing(x.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-baseline gap-1.5">
                        <span className={cn("truncate text-[12.5px]", active ? "font-medium text-ink" : "text-ink2")}>{x.title}</span>
                        {x.mode === "exam" && <Tag tone="accent">exam</Tag>}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink3">
                        <span>{ago(x.updatedAt)}</span>
                        {x.messages.length > 0 && (
                          <>
                            <span className="opacity-40">·</span>
                            <span className="truncate">{x.topic || last?.content?.slice(0, 26) || "not started"}</span>
                          </>
                        )}
                      </div>
                      {(x.memory.length > 0 || x.problems.length > 0) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {x.memory.length > 0 && <span className="font-mono text-[9.5px] text-ink3">{x.memory.length} mem</span>}
                          {gaps > 0 && <span className="font-mono text-[9.5px] text-err">{gaps} gap</span>}
                          {x.problems.length > 0 && <span className="font-mono text-[9.5px] text-accent2">{x.problems.length} prob</span>}
                        </div>
                      )}
                    </button>
                  )}
                  <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      title="Duplicate"
                      onClick={() => s.duplicateSession(x.id)}
                      className="rounded p-1 text-ink3 hover:text-ink"
                    >
                      <Copy size={10} />
                    </button>
                    <button
                      title="Rename"
                      onClick={() => {
                        setDraft(x.title);
                        setEditing(x.id);
                      }}
                      className="rounded p-1 text-ink3 hover:text-ink"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      title="Delete"
                      onClick={() => s.deleteSession(x.id)}
                      className="rounded p-1 text-ink3 hover:text-err"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </div>
              );
            })}
            {!list.length && <p className="px-2 py-5 text-center text-[12px] text-ink3">Nothing matches “{q}”.</p>}
          </div>
        </div>

        {/* footer */}
        <div className="border-t border-line px-3 py-2.5">
          <button
            onClick={() => s.toast("info", "Keys and models are in the Margin, on the right → API.")}
            className="mb-2 flex w-full items-center gap-2 rounded-md border border-line bg-paper2 px-2 py-1.5 text-left transition-colors hover:border-linehard"
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: ready ? "var(--ok)" : "var(--warn)", boxShadow: `0 0 6px ${ready ? "var(--ok)" : "var(--warn)"}` }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11.5px] text-ink">{p.name}</span>
              <span className="block truncate font-mono text-[9.5px] text-ink3">{s.model}</span>
            </span>
            <BookOpen size={12} className="shrink-0 text-ink3" />
          </button>
          <div className="flex items-center gap-1">
            <Btn
              size="sm"
              variant="quiet"
              className="flex-1 justify-center"
              onClick={() => s.setSettings({ theme: s.settings.theme === "paper" ? "night" : "paper" })}
            >
              {s.settings.theme === "paper" ? <Moon size={12} /> : <Sun size={12} />}
              {s.settings.theme === "paper" ? "Night" : "Paper"}
            </Btn>
            <Btn
              size="sm"
              variant="quiet"
              title="Erase everything stored in this browser"
              onClick={() => {
                if (confirm("Erase all studies, memories and keys from this browser?")) s.wipe();
              }}
            >
              Reset
            </Btn>
          </div>
        </div>
      </aside>
    </>
  );
}
