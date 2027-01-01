/**
 * Turns a Doraemon reply (Markdown + LaTeX + figure fences) into plain text
 * that reads well aloud. Equations are spoken, not dropped.
 */

const FIGURE_LANGS = new Set([
  "plot", "graph", "figure", "diagram", "flow", "map", "mermaid", "svg", "xml", "html",
  "image", "illustration", "chart", "charts", "network", "sankey", "3d", "scene", "three",
  "figureloading",
]);

const GREEK: Record<string, string> = {
  alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", epsilon: "epsilon",
  varepsilon: "epsilon", zeta: "zeta", eta: "eta", theta: "theta", vartheta: "theta",
  iota: "iota", kappa: "kappa", lambda: "lambda", mu: "mu", nu: "nu", xi: "xi",
  pi: "pi", varpi: "pi", rho: "rho", sigma: "sigma", varsigma: "sigma", tau: "tau",
  upsilon: "upsilon", phi: "phi", varphi: "phi", chi: "chi", psi: "psi", omega: "omega",
  Gamma: "capital gamma", Delta: "capital delta", Theta: "capital theta",
  Lambda: "capital lambda", Xi: "capital xi", Pi: "capital pi", Sigma: "capital sigma",
  Phi: "capital phi", Psi: "capital psi", Omega: "capital omega",
};

const SYMBOLS: Record<string, string> = {
  leq: " less than or equal to ", le: " less than or equal to ",
  geq: " greater than or equal to ", ge: " greater than or equal to ",
  neq: " not equal to ", ne: " not equal to ", ll: " much less than ", gg: " much greater than ",
  approx: " approximately equal to ", sim: " similar to ", simeq: " approximately equal to ",
  equiv: " equivalent to ", propto: " proportional to ",
  times: " times ", cdot: " times ", ast: " star ", div: " divided by ",
  pm: " plus or minus ", mp: " minus or plus ",
  infty: " infinity ", to: " tends to ", rightarrow: " tends to ", mapsto: " maps to ",
  Rightarrow: " implies ", implies: " implies ", Leftrightarrow: " if and only if ",
  iff: " if and only if ", leftarrow: " from ", leftrightarrow: " if and only if ",
  in: " in ", notin: " not in ", subset: " subset of ", subseteq: " subset of or equal to ",
  cup: " union ", cap: " intersection ", emptyset: " the empty set ", varnothing: " the empty set ",
  forall: " for all ", exists: " there exists ", nabla: " nabla ",
  partial: " partial ", ldots: " and so on ", cdots: " and so on ", dots: " and so on ",
  vdots: " and so on ", prime: " prime ", circ: " degrees ", degree: " degrees ",
  langle: " angle bracket ", rangle: " angle bracket ", ell: " ell ", hbar: " h bar ",
  quad: " ", qquad: " ", left: "", right: "", big: "", Big: "", bigg: "", Bigg: "",
  displaystyle: "", textstyle: "", mathrm: "", mathbf: "", mathit: "", mathsf: "", mathcal: "",
  bf: "", rm: "", it: "",
};

const WRAPPERS = new Set([
  "text", "textbf", "textit", "mathrm", "mathbf", "mathit", "mathsf", "mathtt", "mathcal",
  "mathbb", "mbox", "operatorname", "boldsymbol", "bm", "textrm",
]);

const ACCENTS: Record<string, string> = {
  hat: "hat", bar: "bar", vec: "vector", tilde: "tilde", dot: "dot", ddot: "double dot",
  overline: "bar", underline: "", widehat: "hat", widetilde: "tilde", overrightarrow: "vector",
};

const BIG_OPS: Record<string, string> = {
  sum: "sum", prod: "product", int: "integral", iint: "double integral", iiint: "triple integral",
  oint: "contour integral", lim: "limit", max: "maximum", min: "minimum", sup: "supremum",
  inf: "infimum", bigcup: "union", bigcap: "intersection",
};

const PLAIN_FUNCS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "ln", "log", "exp", "det", "dim", "ker", "gcd", "deg",
  "arg", "Re", "Im", "mod", "rank", "tr", "Pr",
]);

const CALLOUT_LABELS: Record<string, string> = {
  why: "Why this matters. ",
  note: "Note. ",
  misconception: "Common misconception. ",
  source: "From your notes. ",
  check: "",
  tip: "Tip. ",
  warning: "Warning. ",
  example: "Example. ",
};

/** Read one LaTeX argument: a {group}, a \command, or a single character. */
function readGroup(src: string, start: number): [string, number] {
  let i = start;
  while (i < src.length && (src[i] === " " || src[i] === "\n")) i++;
  if (i >= src.length) return ["", i];
  if (src[i] === "{") {
    let depth = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === "\\") {
        j++;
        continue;
      }
      if (src[j] === "{") depth++;
      else if (src[j] === "}") {
        depth--;
        if (depth === 0) return [src.slice(i + 1, j), j + 1];
      }
    }
    return [src.slice(i + 1), src.length];
  }
  if (src[i] === "\\") {
    const m = /^\\[a-zA-Z]+/.exec(src.slice(i));
    if (m) return [m[0], i + m[0].length];
    return [src.slice(i, i + 2), i + 2];
  }
  return [src[i], i + 1];
}

function wrapSpoken(s: string): string {
  const t = s.trim();
  return /^[A-Za-z0-9]$/.test(t) ? t : `(${t})`;
}

/** Convert a LaTeX fragment into words a listener can follow. */
export function latexToSpeech(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];

    if (c === "\\") {
      const m = /^\\([a-zA-Z]+)/.exec(src.slice(i));
      if (!m) {
        const sym = src[i + 1] ?? "";
        i += 2;
        if (sym === "\\") out += ". ";
        else if (sym === "&") out += " ";
        else if (sym === "{" || sym === "}" || sym === "$" || sym === "%" || sym === "#") out += sym === "%" ? " percent " : sym === "$" ? "" : sym;
        else out += " ";
        continue;
      }
      const name = m[1];
      i += m[0].length;

      if (name === "begin" || name === "end") {
        const [, j] = readGroup(src, i);
        i = j;
        continue;
      }
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        const [num, j] = readGroup(src, i);
        const [den, k] = readGroup(src, j);
        out += ` ${wrapSpoken(latexToSpeech(num))} over ${wrapSpoken(latexToSpeech(den))} `;
        i = k;
        continue;
      }
      if (name === "sqrt") {
        if (src[i] === "[") {
          const end = src.indexOf("]", i);
          const index = end > i ? src.slice(i + 1, end) : "";
          i = end > i ? end + 1 : i;
          const [arg, j] = readGroup(src, i);
          out += index === "3" ? ` cube root of ${wrapSpoken(latexToSpeech(arg))} ` : ` ${index}th root of ${wrapSpoken(latexToSpeech(arg))} `;
          i = j;
        } else {
          const [arg, j] = readGroup(src, i);
          out += ` square root of ${wrapSpoken(latexToSpeech(arg))} `;
          i = j;
        }
        continue;
      }
      if (WRAPPERS.has(name)) {
        const [arg, j] = readGroup(src, i);
        out += latexToSpeech(arg);
        i = j;
        continue;
      }
      if (name in ACCENTS) {
        const [arg, j] = readGroup(src, i);
        const word = ACCENTS[name];
        out += ` ${word ? word + " " : ""}${latexToSpeech(arg).trim()} `;
        i = j;
        continue;
      }
      if (name in BIG_OPS) {
        let lower = "";
        let upper = "";
        while (src[i] === "_" || src[i] === "^") {
          const which = src[i];
          const [arg, j] = readGroup(src, i + 1);
          if (which === "_") lower = latexToSpeech(arg).trim();
          else upper = latexToSpeech(arg).trim();
          i = j;
        }
        const from = name === "lim" ? " as " : " from ";
        out += ` ${BIG_OPS[name]}${lower ? from + lower : ""}${upper ? " to " + upper : ""} `;
        continue;
      }
      if (name in GREEK) {
        out += ` ${GREEK[name]} `;
        continue;
      }
      if (name in SYMBOLS) {
        out += SYMBOLS[name];
        continue;
      }
      if (PLAIN_FUNCS.has(name)) {
        out += ` ${name} `;
        continue;
      }
      out += ` ${name} `;
      continue;
    }

    if (c === "^") {
      const [arg, j] = readGroup(src, i + 1);
      const a = latexToSpeech(arg).trim();
      if (a === "2") out += " squared";
      else if (a === "3") out += " cubed";
      else if (a === "-1") out += " inverse";
      else out += ` to the power ${wrapSpoken(a)} `;
      i = j;
      continue;
    }
    if (c === "_") {
      const [arg, j] = readGroup(src, i + 1);
      out += ` sub ${wrapSpoken(latexToSpeech(arg))} `;
      i = j;
      continue;
    }
    if (c === "{" || c === "}") {
      i++;
      continue;
    }
    if (c === "=") out += " equals ";
    else if (c === "+") out += " plus ";
    else if (c === "-" || c === "\u2212") out += " minus ";
    else if (c === "*" || c === "\u00d7" || c === "\u00b7") out += " times ";
    else if (c === "/") out += " over ";
    else if (c === "<") out += " less than ";
    else if (c === ">") out += " greater than ";
    else if (c === "|") out += " absolute value of ";
    else out += c;
    i++;
  }
  return out.replace(/\s+/g, " ");
}

/** Convert a Doraemon reply into speakable text (math spoken, figures noted, markup removed). */
export function toSpeechText(markdown: string): string {
  let t = markdown.replace(/\r\n/g, "\n");

  // Figure and code fences: a listener can't see them, so say so instead of reading syntax.
  t = t.replace(/^[ \t]{0,3}(`{3,}|~{3,})([^\n]*)\n[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm, (_m, _f, info: string) => {
    const lang = (info.trim().split(/\s+/)[0] ?? "").toLowerCase();
    return FIGURE_LANGS.has(lang) ? "\n\nSee the figure on your screen.\n\n" : "\n\nSee the code on your screen.\n\n";
  });

  // Math: display first, then inline, so delimiters are consumed before markdown cleanup.
  t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_m, body: string) => `\n${latexToSpeech(body).trim()}.\n`);
  t = t.replace(/\\\[([\s\S]+?)\\\]/g, (_m, body: string) => `\n${latexToSpeech(body).trim()}.\n`);
  t = t.replace(/\\\(([\s\S]+?)\\\)/g, (_m, body: string) => ` ${latexToSpeech(body).trim()} `);
  t = t.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_m, body: string) => ` ${latexToSpeech(body).trim()} `);

  // Callouts: keep their words, announce the kind.
  t = t.replace(/\[!(\w+)\]\s*/g, (_m, kind: string) => CALLOUT_LABELS[kind.toLowerCase()] ?? "");

  // Markdown cleanup.
  t = t
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[ \t]{0,3}(?:>[ \t]?)+/gm, "")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*[-*+][ \t]+/gm, "")
    .replace(/^[ \t]*\|?[ \t:|-]*-[ \t:|-]*\|?[ \t]*$/gm, "")
    .replace(/\|/g, ", ")
    .replace(/\*\*|__|\*|`|~~/g, "")
    .replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,!?;:])/g, "$1$2")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[([^\]]*)\]/g, " $1 ");

  return t
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split speakable text into sentence-aligned chunks no longer than `max` characters. */
export function splitForSpeech(text: string, max = 450): string[] {
  const pieces = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const p of pieces) {
    let rest = p;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(" ", max);
      if (cut <= 0) cut = max;
      units.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) units.push(rest);
  }

  const chunks: string[] = [];
  let cur = "";
  for (const u of units) {
    if (cur && cur.length + 1 + u.length > max) {
      chunks.push(cur);
      cur = u;
    } else {
      cur = cur ? `${cur} ${u}` : u;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}
