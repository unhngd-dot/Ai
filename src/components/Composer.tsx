import { useEffect, useRef } from "react";
import { ArrowUp, BookOpen, DoorOpen, FileText, Paperclip, Square, X, Zap } from "lucide-react";
import type { AttachmentItem, StudyMode } from "@/lib/types";
import { cn, uid } from "@/lib/cn";

const ANYWHERE_DOOR_PROMPTS = [
  "Why is the daytime sky blue, and why does it turn crimson at sunset?",
  "Give me visual intuition for derivatives without memorizing power rules.",
  "Why don't orbiting satellites and astronauts fall down to Earth?",
  "Explain recursion step-by-step so the call stack actually clicks.",
];

export interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  mode: StudyMode;
  onModeChange: (m: StudyMode) => void;
  attachments: AttachmentItem[];
  onAttachmentsChange: (items: AttachmentItem[]) => void;
  onFocusChange?: (focused: boolean) => void;
  placeholder?: string;
  compact?: boolean;
}

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  mode,
  onModeChange,
  attachments,
  onAttachmentsChange,
  onFocusChange,
  placeholder = "Ask Doraemon anything, or drop your course notes…",
  compact = false,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(200, Math.max(compact ? 46 : 54, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [value, compact]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: AttachmentItem[] = [];

    for (const file of Array.from(files).slice(0, 4)) {
      if (file.type.startsWith("image/")) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
        added.push({
          id: uid("att"),
          name: file.name,
          mime: file.type,
          dataUrl,
          size: file.size,
        });
      } else {
        const text = await file.text().catch(() => "");
        if (text.trim()) {
          added.push({
            id: uid("att"),
            name: file.name,
            mime: file.type || "text/plain",
            textExcerpt: text.slice(0, 35000),
            size: file.size,
          });
        }
      }
    }

    if (added.length > 0) {
      onAttachmentsChange([...attachments, ...added]);
    }
  };

  const triggerAnywhereDoor = () => {
    const idx = Math.floor(Math.random() * ANYWHERE_DOOR_PROMPTS.length);
    const chosen =
      ANYWHERE_DOOR_PROMPTS[idx] === value
        ? ANYWHERE_DOOR_PROMPTS[(idx + 1) % ANYWHERE_DOOR_PROMPTS.length]
        : ANYWHERE_DOOR_PROMPTS[idx];
    onChange(chosen);
    textareaRef.current?.focus();
  };

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !streaming;

  return (
    <div className="mx-auto w-full max-w-[49rem] xl:max-w-[51rem]">
      <div
        className={cn(
          "group relative rounded-[26px] border transition-all duration-300",
          "focus-within:-translate-y-px focus-within:border-[var(--border-strong)] focus-within:shadow-[var(--shadow-float)]"
        )}
        style={{
          background: "var(--bg-composer)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-composer)",
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-8 top-0 h-px opacity-70"
          style={{ background: "var(--header-line, var(--border-strong))" }}
          aria-hidden="true"
        />

        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-4 sm:px-5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex max-w-full items-center gap-2 rounded-2xl border px-2.5 py-1.5 text-[12px] shadow-[var(--shadow-card)]"
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {att.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={att.dataUrl} alt={att.name} className="h-7 w-7 rounded-lg object-cover" />
                ) : (
                  <span
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{ background: "var(--dora-blue-soft)", color: "var(--dora-blue)" }}
                  >
                    <FileText size={14} />
                  </span>
                )}
                <span className="max-w-[160px] truncate font-medium">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onAttachmentsChange(attachments.filter((x) => x.id !== att.id))}
                  aria-label={`Remove ${att.name}`}
                  className="rounded-full p-1 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="px-4 pt-4 pb-1 sm:px-5">
          <textarea
            ref={textareaRef}
            value={value}
            rows={1}
            aria-label="Message Doraemon"
            placeholder={placeholder}
            onFocus={() => onFocusChange?.(true)}
            onBlur={() => onFocusChange?.(false)}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
            className="w-full resize-none bg-transparent text-[16px] leading-[1.55] outline-none placeholder:text-[var(--text-muted)] sm:text-[15.5px]"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pb-3 sm:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.markdown,.csv,.json,image/*"
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach lecture notes (.txt, .md) or image"
              aria-label="Attach notes or an image"
              className="icon-btn h-9 w-9 shrink-0 rounded-xl"
            >
              <Paperclip size={16} />
            </button>

            <div
              className="inline-flex shrink-0 items-center rounded-2xl border p-1"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Study mode"
            >
              <button
                type="button"
                onClick={() => onModeChange("chat")}
                aria-pressed={mode === "chat"}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-all sm:gap-1.5 sm:px-2.5 sm:text-[11.5px]",
                  mode === "chat" ? "shadow-[var(--shadow-card)]" : "opacity-65 hover:opacity-100"
                )}
                style={
                  mode === "chat"
                    ? { background: "var(--bg-elevated)", color: "var(--text-primary)" }
                    : { color: "var(--text-secondary)" }
                }
              >
                <Zap size={13} style={{ color: mode === "chat" ? "var(--dora-blue)" : "currentColor" }} />
                <span className="hidden sm:inline">Direct answers</span>
                <span className="sm:hidden">Chat</span>
              </button>

              <button
                type="button"
                onClick={() => onModeChange("understanding")}
                aria-pressed={mode === "understanding"}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-all sm:gap-1.5 sm:px-2.5 sm:text-[11.5px]",
                  mode === "understanding" ? "shadow-[var(--shadow-card)]" : "opacity-65 hover:opacity-100"
                )}
                style={
                  mode === "understanding"
                    ? { background: "var(--bg-elevated)", color: "var(--text-primary)" }
                    : { color: "var(--text-secondary)" }
                }
              >
                <BookOpen
                  size={13}
                  style={{ color: mode === "understanding" ? "var(--dora-bell)" : "currentColor" }}
                />
                <span className="hidden sm:inline">Deep concepts</span>
                <span className="sm:hidden">Study</span>
              </button>
            </div>

            <button
              type="button"
              onClick={triggerAnywhereDoor}
              title="Anywhere Door — jump to a fascinating question"
              aria-label="Anywhere Door — jump to a fascinating question"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors hover:bg-[var(--bg-hover)] sm:gap-1.5 sm:px-2.5 sm:text-[11.5px]"
              style={{ color: "var(--dora-door)" }}
            >
              <DoorOpen size={14} />
              <span className="hidden sm:inline">Anywhere Door</span>
              <span className="sm:hidden">Door</span>
            </button>
          </div>

          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating (Esc)"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-[var(--shadow-card)] transition-transform hover:scale-105 active:scale-95"
              style={{ background: "var(--dora-red)" }}
            >
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              aria-label="Send message"
              className={cn(
                "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-all active:scale-95",
                canSend
                  ? "btn-primary hover:scale-105"
                  : "cursor-not-allowed border opacity-45"
              )}
              style={
                canSend
                  ? undefined
                  : {
                      background: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }
              }
            >
              <ArrowUp size={18} strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>
      <p
        className="mt-2 hidden text-center text-[10.5px] tracking-wide sm:block"
        style={{ color: "var(--text-muted)" }}
      >
        Enter to send · Shift + Enter for a new line
      </p>
    </div>
  );
}
