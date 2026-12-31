import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useDialog } from "../lib/useDialog";
import { cn } from "../utils/cn";

/* ---------------- Button ---------------- */
export function Btn({
  children,
  onClick,
  variant = "plain",
  size = "md",
  className,
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  variant?: "ink" | "plain" | "outline" | "quiet" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const v: Record<string, string> = {
    ink: "bg-ink text-paper hover:bg-ink2 shadow-[var(--shadow-1)] disabled:bg-raise disabled:text-ink3 disabled:border disabled:border-line disabled:shadow-none",
    plain: "text-ink hover:bg-raise",
    outline: "border border-line text-ink2 hover:border-linehard hover:text-ink hover:bg-raise",
    quiet: "text-ink3 hover:text-ink hover:bg-raise",
    danger: "text-err hover:bg-err/10",
  };
  const s: Record<string, string> = {
    sm: "h-8 px-3 text-[12px] gap-1.5",
    md: "h-9 px-3.5 text-[13px] gap-2",
    lg: "h-10 px-5 text-[13.5px] gap-2",
    icon: "h-8 w-8 justify-center",
  };
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "focus-ring inline-flex select-none items-center rounded-md font-medium transition-colors duration-150 active:scale-[0.985]",
        "disabled:pointer-events-none disabled:opacity-60",
        v[variant],
        variant === "ink" && "story-action",
        s[size],
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({
  open,
  onClose,
  children,
  title,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  wide?: boolean;
}) {
  const panelRef = useDialog(open, onClose);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[6vh]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-black/45"
        style={{ backdropFilter: "blur(3px)" }}
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          "settle relative flex max-h-[86vh] w-full flex-col overflow-hidden rounded-xl border border-linehard bg-paper shadow-[var(--shadow-2)] focus:outline-none",
          wide ? "max-w-2xl" : "max-w-lg",
        )}
      >
        {title && (
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <h3 className="display text-[15px]">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="focus-ring rounded p-1 text-ink3 hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/* ---------------- Field ---------------- */
export function Field({
  label,
  children,
  hint,
  right,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  right?: ReactNode;
}) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="smallcaps text-ink3">{label}</span>
        {right}
      </div>
      {children}
      {hint && <p className="mt-1.5 text-[12px] leading-snug text-ink3">{hint}</p>}
    </label>
  );
}

export const inputCls =
  "focus-ring w-full rounded-md border border-line bg-paper px-3 py-2 text-[13.5px] text-ink placeholder:text-ink3 outline-none transition-colors hover:border-linehard focus:border-linehard";

export const areaCls = cn(inputCls, "thin resize-y leading-relaxed");

/* ---------------- Tag ---------------- */
export function Tag({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "viridian" | "ochre" | "ok" | "err" | "ink";
  className?: string;
}) {
  const t: Record<string, string> = {
    neutral: "border-line text-ink3",
    ink: "border-linehard text-ink2 bg-raise",
    accent: "border-accent/40 text-accent",
    viridian: "border-accent2/40 text-accent2",
    ochre: "border-accent3/40 text-accent3",
    ok: "border-ok/40 text-ok",
    err: "border-err/40 text-err",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-[1px] text-[10.5px] tracking-wide",
        t[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Rule({ label }: { label?: string }) {
  return (
    <div className="my-5 flex items-center gap-3">
      <span className="h-px flex-1" style={{ background: "var(--line)" }} />
      {label && <span className="smallcaps text-ink3">{label}</span>}
      <span className="h-px flex-1" style={{ background: "var(--line)" }} />
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="px-1 py-8 text-center">
      {icon && <div className="mb-2 flex justify-center text-ink3">{icon}</div>}
      <p className="display text-[14px] text-ink2">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-[34ch] text-[12.5px] leading-relaxed text-ink3">{children}</div>}
    </div>
  );
}
