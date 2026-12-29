import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { PlotBlock, DiagramBlock, CodeBlock } from "./Figures";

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

const shared = {
  remarkPlugins: [remarkGfm, remarkMath] as any,
  rehypePlugins: [[rehypeKatex, { throwOnError: false, errorColor: "var(--err)", strict: false }]] as any,
  a: ({ href, children }: any) => (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
};

/** Code fences become live figures. */
function Pre({ children }: any) {
  const child: any = asArray(children)[0];
  const cls: string = child?.props?.className ?? "";
  const lang = /language-(\w+)/.exec(cls)?.[1]?.toLowerCase() ?? "";
  const raw = extract(child?.props?.children).replace(/\n$/, "");

  if (lang === "plot" || lang === "graph" || lang === "figure")
    return <PlotBlock body={raw} />;

  if (lang === "diagram" || lang === "flow" || lang === "map")
    return <DiagramBlock body={raw} />;

  return <CodeBlock code={raw} lang={lang} />;
}

/** Inner renderer: everything except the callout handler, so a callout body
 *  keeps full markdown + maths without recursing forever. */
const MDInner = memo(function MDInner({ text }: { text: string }) {
  return (
    <ReactMarkdown {...shared} components={{ pre: Pre } as any}>
      {text}
    </ReactMarkdown>
  );
});

function CalloutBlock({ children }: any) {
  const text = extract(asArray(children)).trim();
  const m = /^\[!(\w+)\]\s*([\s\S]*)$/.exec(text);
  if (!m) return <blockquote>{children}</blockquote>;
  const kind = m[1].toLowerCase();
  const body = m[2].trim();
  return (
    <div className={`callout callout-${kind}`}>
      <div className="callout-title">{CALLOUTS[kind] ?? kind}</div>
      {body ? <MDInner text={body} /> : null}
      {asArray(children).slice(1)}
    </div>
  );
}

const Lesson = memo(function Lesson({ text }: { text: string }) {
  return (
    <div className="lesson">
      <ReactMarkdown
        {...shared}
        components={{ pre: Pre, blockquote: CalloutBlock } as any}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});

export default Lesson;
