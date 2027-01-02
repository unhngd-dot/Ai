import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Download, Maximize2, Minimize2 } from "lucide-react";

/** Shared figure shell with a quiet, polished header and theme-aware body. */
export function slugifyTitle(title: string, fallback = "figure"): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || fallback;
}

export function downloadTextFile(
  filename: string,
  text: string,
  mime = "image/svg+xml",
) {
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

const CSS_VAR_MAP: Record<string, string> = {
  "--bg-canvas": "#ffffff",
  "--bg-sidebar": "#f4f7fa",
  "--bg-elevated": "#ffffff",
  "--bg-composer": "#ffffff",
  "--bg-subtle": "#f4f7fa",
  "--bg-hover": "#eef4fa",
  "--border-subtle": "#d9e4ee",
  "--border-strong": "#9ec7e8",
  "--text-primary": "#0f2233",
  "--text-secondary": "#3e566d",
  "--text-muted": "#72899e",
  "--dora-blue": "#009fe8",
  "--dora-red": "#e60012",
  "--dora-bell": "#f5b800",
  "--dora-door": "#f06292",
};

/** Serialize an SVG element to a standalone file string, inlining theme vars. */
export function serializeSvg(svg: SVGSVGElement | null): string | null {
  if (!svg) return null;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  const computed =
    typeof document === "undefined"
      ? null
      : getComputedStyle(document.documentElement);
  const resolve = (value: string) =>
    value.replace(/var\((--[a-zA-Z0-9-]+)\)/g, (_match, name: string) => {
      const themed = computed?.getPropertyValue(name).trim();
      return themed || CSS_VAR_MAP[name] || "#333333";
    });

  const inlineVariables = (el: Element) => {
    const styleAttr = el.getAttribute("style");
    if (styleAttr) el.setAttribute("style", resolve(styleAttr));
    for (const attribute of ["fill", "stroke", "stop-color", "color"]) {
      const value = el.getAttribute(attribute);
      if (value?.includes("var(")) el.setAttribute(attribute, resolve(value));
    }
  };

  inlineVariables(clone);
  clone.querySelectorAll("*").forEach(inlineVariables);
  return new XMLSerializer().serializeToString(clone);
}

export function FigureCard({
  kind,
  icon,
  title,
  copyText,
  onDownload,
  downloadLabel = "Download SVG",
  children,
  padBody = true,
  expandable = true,
}: {
  kind: string;
  icon: ReactNode;
  title?: string;
  /** Text copied by the Copy button (the fence spec or the SVG markup). */
  copyText?: string;
  onDownload?: () => void;
  downloadLabel?: string;
  children: ReactNode;
  padBody?: boolean;
  expandable?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = async () => {
    if (!copyText) return;
    await navigator.clipboard.writeText(copyText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const close = useCallback(() => setExpanded(false), []);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [expanded, close]);

  const scrim = expanded ? (
    <div className="figure-scrim" onClick={close} aria-hidden="true" />
  ) : null;

  const card = (
      <figure
        className={expanded ? "figure-card figure-card-expanded" : "figure-card"}
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded ? true : undefined}
        aria-label={expanded ? title || kind : undefined}
      >
        <div className="figure-card-header">
          <span className="figure-card-icon" aria-hidden="true">
            {icon}
          </span>
          <span className="figure-card-title" title={title || kind}>
            {title || kind}
          </span>
          <span className="figure-card-kind">{kind}</span>

          <span className="figure-card-tools">
            {copyText && (
              <button
                type="button"
                onClick={handleCopy}
                title={copied ? "Copied" : "Copy figure source"}
                aria-label={copied ? "Copied figure source" : "Copy figure source"}
                className="figure-tool-button"
              >
                {copied ? (
                  <Check size={13} className="text-emerald-500" />
                ) : (
                  <Copy size={13} />
                )}
              </button>
            )}
            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                title={downloadLabel}
                aria-label={downloadLabel}
                className="figure-tool-button"
              >
                <Download size={13} />
              </button>
            )}
            {expandable && (
              <button
                type="button"
                onClick={() => (expanded ? close() : setExpanded(true))}
                title={expanded ? "Close full screen (Esc)" : "View full screen"}
                aria-label={expanded ? "Close full screen" : "View figure full screen"}
                className="figure-tool-button"
              >
                {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            )}
          </span>
        </div>
        <div
          className={padBody ? "figure-card-body" : "figure-card-body figure-card-body-flush"}
        >
          {children}
        </div>
      </figure>
  );

  // Portal keeps full screen truly full screen: message rows animate with a
  // transform, which would otherwise become the containing block for `fixed`.
  if (expanded && typeof document !== "undefined") {
    return createPortal(
      <>
        {scrim}
        {card}
      </>,
      document.body,
    );
  }

  return (
    <>
      {scrim}
      {card}
    </>
  );
}
