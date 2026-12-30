import { cloneElement, isValidElement, memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { ErrorBoundary } from "./ErrorBoundary";
import {
  PlotBlock,
  DiagramBlock,
  MermaidBlock,
  SvgFigureBlock,
  ImageGenBlock,
  FigurePlaceholder,
  CodeBlock,
} from "./Figures";

/** Callout types and how they read on the page. */
const CALLOUTS: Record<string, string> = {
  why: "Why this exists",
  note: "Note",
  misconception: "Common misconception",
  warn: "Careful",
  source: "From your material",
  check: "Check",
  aside: "Aside",
  example: "Worked example",
  summary: "Summary",
  definition: "Definition",
  evidence: "Evidence",
};

function extract(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extract).join("");
  if (node?.props) return extract(node.props.children);
  return "";
}

const asArray = (c: any) => (Array.isArray(c) ? c : c == null ? [] : [c]);

const safeUrl = (url: string) => {
  const u = (url || "").trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);/i.test(u)) return u;
  if (/^(https?:|mailto:|\/|#)/i.test(u)) return u;
  return "";
};

const shared = {
  remarkPlugins: [remarkGfm, remarkMath] as any,
  rehypePlugins: [[rehypeKatex, { throwOnError: false, errorColor: "var(--err)", strict: false }]] as any,
  urlTransform: safeUrl,
};

const linkComponent = ({ href, children }: any) => (
  <a href={href} target="_blank" rel="noreferrer noopener">
    {children}
  </a>
);

/** Adds column headers as data-labels so tables can stack cleanly on phones. */
function labelTableRows(children: any) {
  const sections = asArray(children);
  let headers: string[] = [];
  return sections.map((section: any) => {
    if (!isValidElement(section)) return section;
    if (section.type === "thead") {
      const rows = asArray((section.props as any).children);
      const lastRow = rows[rows.length - 1];
      if (isValidElement(lastRow)) {
        headers = asArray((lastRow.props as any).children).map((cell: any) => extract(cell?.props?.children).trim());
      }
      return section;
    }
    if (section.type === "tbody") {
      const rows = asArray((section.props as any).children).map((row: any) => {
        if (!isValidElement(row)) return row;
        const cells = asArray((row.props as any).children).map((cell: any, index: number) => {
          if (!isValidElement(cell) || cell.type !== "td") return cell;
          return cloneElement(cell as any, { "data-label": headers[index] || "" } as any);
        });
        return cloneElement(row as any, undefined, ...cells);
      });
      return cloneElement(section as any, undefined, ...rows);
    }
    return section;
  });
}

const tableComponent = ({ children }: any) => (
  <div className="lesson-table-wrap thin my-4 overflow-x-auto rounded-md border border-line">
    <table>{labelTableRows(children)}</table>
  </div>
);

const imgComponent = ({ src, alt }: any) => (
  <figure className="my-5 overflow-hidden rounded-lg border border-line bg-paper2 p-3">
    <img src={src} alt={alt || "Illustration"} className="mx-auto max-h-[440px] rounded object-contain" />
    {alt && <figcaption className="mt-2 text-center text-[12px] italic text-ink3">{alt}</figcaption>}
  </figure>
);

/** Code fences become live figures. Preserves fence info meta so ```plot f(x)=... works too. */
function Pre({ children, showFigures = true }: { children?: any; showFigures?: boolean }) {
  const child: any = asArray(children)[0];
  const cls: string = child?.props?.className ?? "";
  const lang = /language-(\w+)/.exec(cls)?.[1]?.toLowerCase() ?? "";
  const meta: string = String(child?.props?.node?.data?.meta ?? child?.props?.node?.properties?.dataMeta ?? "").trim();
  const body = extract(child?.props?.children).replace(/\n$/, "");
  const raw = meta ? `${meta}\n${body}` : body;

  if (lang === "figureloading") {
    return <FigurePlaceholder kind={raw.trim()} />;
  }

  if (showFigures) {
    if (lang === "plot" || lang === "graph" || lang === "figure") {
      return (
        <ErrorBoundary compact fallbackTitle="Could not render plot">
          <PlotBlock body={raw} />
        </ErrorBoundary>
      );
    }
    if (lang === "diagram" || lang === "flow" || lang === "map") {
      return (
        <ErrorBoundary compact fallbackTitle="Could not render diagram">
          <DiagramBlock body={raw} />
        </ErrorBoundary>
      );
    }
    if (lang === "mermaid") {
      return (
        <ErrorBoundary compact fallbackTitle="Could not render Mermaid diagram">
          <MermaidBlock code={raw} />
        </ErrorBoundary>
      );
    }
    if (lang === "image" || lang === "illustration") {
      return (
        <ErrorBoundary compact fallbackTitle="Could not render illustration block">
          <ImageGenBlock prompt={raw} />
        </ErrorBoundary>
      );
    }
    if (lang === "svg" || ((lang === "xml" || lang === "html") && /<svg[\s>]/i.test(raw))) {
      return (
        <ErrorBoundary compact fallbackTitle="Could not render SVG figure">
          <SvgFigureBlock code={raw} />
        </ErrorBoundary>
      );
    }
  }

  return <CodeBlock code={raw} lang={lang} />;
}

function splitAtFirstNewline(nodes: any[]): { before: any[]; after: any[]; found: boolean } {
  const before: any[] = [];
  const after: any[] = [];
  let found = false;
  for (const n of nodes) {
    if (found) {
      after.push(n);
      continue;
    }
    if (typeof n === "string") {
      const idx = n.indexOf("\n");
      if (idx >= 0) {
        found = true;
        const head = n.slice(0, idx);
        const tail = n.slice(idx + 1);
        if (head) before.push(head);
        if (tail) after.push(tail);
        continue;
      }
    }
    before.push(n);
  }
  return { before, after, found };
}

function hasVisibleContent(nodes: any[]): boolean {
  return nodes.some((n) => (typeof n === "string" ? n.trim().length > 0 : n != null && n !== false));
}

function CalloutBlock({ children }: any) {
  const blocks = asArray(children).filter((n) => !(typeof n === "string" && !n.trim()));
  const first: any = blocks[0];
  if (!first || typeof first === "string" || !first.props) {
    return <blockquote>{children}</blockquote>;
  }

  const pChildren = asArray(first.props.children);
  const lead = pChildren[0];
  if (typeof lead !== "string") {
    return <blockquote>{children}</blockquote>;
  }

  const m = /^\s*\[!(\w+)\][ \t]*([\s\S]*)$/.exec(lead);
  if (!m) {
    return <blockquote>{children}</blockquote>;
  }

  const kind = m[1].toLowerCase();
  const restLead = m[2];
  const cleanedFirstChildren = restLead ? [restLead, ...pChildren.slice(1)] : pChildren.slice(1);
  const restSiblings = blocks.slice(1);

  const { before, after, found } = splitAtFirstNewline(cleanedFirstChildren);

  let headingNodes: any[] | null = null;
  let bodyNodes: any[] | null = null;

  if (found) {
    if (hasVisibleContent(before)) headingNodes = before;
    if (hasVisibleContent(after)) bodyNodes = after;
  } else if (hasVisibleContent(cleanedFirstChildren)) {
    if (restSiblings.length > 0) headingNodes = cleanedFirstChildren;
    else bodyNodes = cleanedFirstChildren;
  }

  return (
    <div className={`callout callout-${kind}`}>
      <div className="callout-title">{CALLOUTS[kind] ?? kind}</div>
      {headingNodes && <p className="callout-heading">{headingNodes}</p>}
      {bodyNodes && <p>{bodyNodes}</p>}
      {restSiblings}
    </div>
  );
}

/**
 * Normalizes LLM output quirks before markdown parsing:
 * 1) Moves fence metadata from ```plot f(x)=... onto the first line inside the fence.
 * 2) Converts LaTeX \[...\] and \(...\) delimiters (outside code blocks) to $$...$$ and $...$ for remark-math.
 */
const FIGURE_FENCES = new Set([
  "plot",
  "graph",
  "figure",
  "diagram",
  "flow",
  "map",
  "mermaid",
  "svg",
  "image",
  "illustration",
]);

function normalizeLessonMarkdown(src: string, streaming = false): string {
  const lines = src.split("\n");
  const out: string[] = [];
  let inCode = false;
  let fenceLang = "";
  let fenceOpenIndex = -1;

  for (const line of lines) {
    const open = /^\s*```(\w+)(?:\s+(.+))?$/.exec(line);
    if (!inCode && open) {
      inCode = true;
      fenceLang = open[1].toLowerCase();
      fenceOpenIndex = out.length;
      const meta = (open[2] || "").trim();
      out.push("```" + fenceLang);
      if (meta && (fenceLang === "plot" || fenceLang === "graph" || fenceLang === "figure")) {
        out.push(meta);
      } else if (meta && (fenceLang === "diagram" || fenceLang === "flow" || fenceLang === "map")) {
        out.push(/^label\s*:/i.test(meta) ? meta : `label: ${meta}`);
      }
      continue;
    }
    if (inCode && /^\s*```\s*$/.test(line)) {
      inCode = false;
      fenceLang = "";
      fenceOpenIndex = -1;
      out.push(line);
      continue;
    }
    if (inCode) {
      out.push(line);
      continue;
    }
    const converted = line
      .replace(/\\\[/g, () => "\n$$\n")
      .replace(/\\\]/g, () => "\n$$\n")
      .replace(/\\\((.+?)\\\)/g, (_m, inner) => `$${inner.trim()}$`);
    out.push(converted);
  }

  // While actively streaming an unclosed visual fence, swap it with a steady placeholder
  // until the closing ``` arrives so partial syntax never flashes errors or crashes.
  if (streaming && inCode && fenceOpenIndex >= 0 && FIGURE_FENCES.has(fenceLang)) {
    out.splice(fenceOpenIndex, out.length - fenceOpenIndex, "```figureloading", fenceLang, "```");
  }

  return out.join("\n");
}

const Lesson = memo(function Lesson({
  text,
  showFigures = true,
  streaming = false,
}: {
  text: string;
  showFigures?: boolean;
  streaming?: boolean;
}) {
  const normalized = normalizeLessonMarkdown(text, streaming);
  return (
    <div className="lesson">
      <ReactMarkdown
        {...shared}
        components={{
          pre: (props: any) => <Pre {...props} showFigures={showFigures} />,
          blockquote: CalloutBlock,
          a: linkComponent,
          table: tableComponent,
          img: imgComponent,
        } as any}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
});

export default Lesson;
