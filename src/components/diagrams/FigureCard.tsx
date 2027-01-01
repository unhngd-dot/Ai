import React, { useState } from "react";
import { Check, Copy, Download } from "lucide-react";

/**
 * Shared Claude-Artifacts-style figure shell: a soft card with a quiet header
 * (kind icon + label + title on the left, Copy / Download actions on the
 * right) and the visual body below. Colours come from the active Doraemon
 * theme CSS variables, so every figure adapts to light/dark themes for free.
 */
export function FigureCard({
  kind,
  icon,
  title,
  copyText,
  onDownload,
  downloadLabel = "Download SVG",
  children,
  padBody = true,
}: {
  kind: string;
  icon: React.ReactNode;
  title?: string;
  /** Text copied by the Copy button (the fence spec or the SVG markup). */
  copyText?: string;
  onDownload?: () => void;
  downloadLabel?: string;
  children: React.ReactNode;
  padBody?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
    } catch {
      /* clipboard unavailable — still show feedback briefly */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <figure
      className="my-5 overflow-hidden rounded-2xl border"
      style={{
        background: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        className="flex items-center gap-2 border-b px-4 py-2.5"
        style={{ borderColor: "var(--border-subtle)", background: "var(--bg-subtle)" }}
      >
        <span style={{ color: "var(--dora-blue)" }}>{icon}</span>
        <span className="text-[11px] font-bold tracking-wider uppercase" style={{ color: "var(--text-muted)" }}>
          {kind}
        </span>
        {title && (
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold" style={{ color: "var(--text-secondary)" }} title={title}>
            {title}
          </span>
        )}
        {!title && <span className="flex-1" />}
        {copyText && (
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Copy figure spec"
          >
            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
            {copied ? "Copied" : "Copy"}
          </button>
        )}
        {onDownload && (
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-secondary)" }}
            aria-label={downloadLabel}
          >
            <Download size={13} />
            <span className="hidden sm:inline">SVG</span>
          </button>
        )}
      </div>
      <div className={padBody ? "p-4" : undefined}>{children}</div>
    </figure>
  );
}

/** Serialize an SVG element to a standalone file string (CSS vars inlined). */
export function serializeSvg(svg: SVGSVGElement | null): string | null {
  if (!svg) return null;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const varMap: Record<string, string> = {
    "var(--text-primary)": "#0f2233",
    "var(--text-secondary)": "#3e566d",
    "var(--text-muted)": "#72899e",
    "var(--bg-elevated)": "#ffffff",
    "var(--bg-subtle)": "#f3f8fc",
    "var(--bg-canvas)": "#fcfdff",
    "var(--border-subtle)": "rgba(15,45,74,0.12)",
    "var(--border-strong)": "rgba(0,159,232,0.35)",
    "var(--dora-blue)": "#009fe8",
  };
  let markup = new XMLSerializer().serializeToString(clone);
  for (const [cssVar, hex] of Object.entries(varMap)) {
    markup = markup.split(cssVar).join(hex);
  }
  return markup;
}

export function downloadTextFile(filename: string, text: string, mime = "image/svg+xml") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyTitle(title: string, fallback: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || fallback;
}
