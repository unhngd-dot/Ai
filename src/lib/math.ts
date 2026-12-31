/**
 * Dependency-free algebraic expression parser and evaluator for interactive lesson plots.
 * Supports implicit multiplication (2x, 3sin(x)), exponents (^), |abs|, constants (pi, e, tau),
 * and standard scientific functions without eval().
 */

export interface EvalFn {
  (vars: Record<string, number>): number;
}

const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  log: (x: number) => Math.log10(x),
  log10: (x: number) => Math.log10(x),
  log2: (x: number) => Math.log2(x),
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  min: (...a: number[]) => Math.min(...a),
  max: (...a: number[]) => Math.max(...a),
  pow: (a: number, b: number) => Math.pow(a, b),
  atan2: (a: number, b: number) => Math.atan2(a, b),
  mod: (a: number, b: number) => a % b,
};

const CONSTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: 2 * Math.PI,
  inf: Infinity,
};

type Tok = { t: "num" | "id" | "op" | "lp" | "rp" | "comma" | "bar"; v: string };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      if (src[j] === "e" && /[0-9+-]/.test(src[j + 1] ?? "")) {
        j++;
        if (/[+-]/.test(src[j])) j++;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
      }
      out.push({ t: "num", v: src.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[a-zA-Z_0-9]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if (c === "|" || c === "│") {
      out.push({ t: "bar", v: "|" });
      i++;
      continue;
    }
    if (c === "(" || c === "[") {
      out.push({ t: "lp", v: "(" });
      i++;
      continue;
    }
    if (c === ")" || c === "]") {
      out.push({ t: "rp", v: ")" });
      i++;
      continue;
    }
    if (c === "," || c === ";") {
      out.push({ t: "comma", v: "," });
      i++;
      continue;
    }
    if ("+-*/^%·×÷".includes(c)) {
      const v = c === "·" || c === "×" ? "*" : c === "÷" ? "/" : c;
      out.push({ t: "op", v });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${c}"`);
  }
  return out;
}

export function tryCompileMath(src: string): EvalFn | null {
  try {
    const toks = lex(src);
    let p = 0;
    const peek = () => toks[p];
    const eat = (t: Tok["t"], v?: string) => {
      const k = toks[p];
      if (!k || k.t !== t || (v !== undefined && k.v !== v)) {
        throw new Error(`Expected ${v ?? t}`);
      }
      p++;
      return k;
    };

    function expr(): EvalFn {
      let left = term();
      while (peek()?.t === "op" && (peek().v === "+" || peek().v === "-")) {
        const o = eat("op").v;
        const right = term();
        const l = left;
        left = o === "+" ? (v) => l(v) + right(v) : (v) => l(v) - right(v);
      }
      return left;
    }

    function term(): EvalFn {
      let left = unary();
      for (;;) {
        const k = peek();
        if (k?.t === "op" && (k.v === "*" || k.v === "/" || k.v === "%")) {
          const o = eat("op").v;
          const right = unary();
          const l = left;
          left =
            o === "*"
              ? (v) => l(v) * right(v)
              : o === "/"
              ? (v) => l(v) / right(v)
              : (v) => l(v) % right(v);
        } else if (k && (k.t === "id" || k.t === "num" || k.t === "lp")) {
          const right = unary();
          const l = left;
          left = (v) => l(v) * right(v);
        } else {
          return left;
        }
      }
    }

    function unary(): EvalFn {
      const k = peek();
      if (k?.t === "op" && (k.v === "-" || k.v === "+")) {
        const o = eat("op").v;
        const f = unary();
        return o === "-" ? (v) => -f(v) : f;
      }
      return power();
    }

    function power(): EvalFn {
      const base = atom();
      if (peek()?.t === "op" && peek().v === "^") {
        eat("op");
        const ex = unary();
        return (v) => Math.pow(base(v), ex(v));
      }
      return base;
    }

    function atom(): EvalFn {
      const k = peek();
      if (!k) throw new Error("Unexpected end");
      if (k.t === "num") {
        eat("num");
        const n = parseFloat(k.v);
        return () => n;
      }
      if (k.t === "bar") {
        eat("bar");
        const inner = expr();
        eat("bar");
        return (v) => Math.abs(inner(v));
      }
      if (k.t === "lp") {
        eat("lp");
        const inner = expr();
        eat("rp");
        return inner;
      }
      if (k.t === "id") {
        eat("id");
        const name = k.v;
        if (peek()?.t === "lp") {
          eat("lp");
          const args: EvalFn[] = [];
          if (peek()?.t !== "rp") {
            args.push(expr());
            while (peek()?.t === "comma") {
              eat("comma");
              args.push(expr());
            }
          }
          eat("rp");
          const f = FUNCS[name];
          if (!f) throw new Error(`Unknown function "${name}"`);
          if (args.length === 1) {
            const a0 = args[0];
            return (v) => f(a0(v));
          }
          return (v) => f(...args.map((a) => a(v)));
        }
        if (name in CONSTS) {
          const c = CONSTS[name];
          return () => c;
        }
        return (v) => {
          if (name in v) return v[name];
          if (name.length === 1 && name >= "a" && name <= "z") return v[name] ?? 0;
          throw new Error(`Unknown symbol "${name}"`);
        };
      }
      throw new Error(`Unexpected "${k.v}"`);
    }

    const root = expr();
    if (p < toks.length) return null;
    return (vars) => {
      const y = root(vars);
      return typeof y === "number" ? y : NaN;
    };
  } catch {
    return null;
  }
}

export interface PlotParam {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  fixed: boolean;
}

export interface CurveDef {
  name: string;
  expr: string;
}

export function parsePlotSpec(body: string): {
  curves: CurveDef[];
  params: PlotParam[];
  label: string;
  domain: [number, number];
} {
  const trimmed = body.trim();
  if (trimmed.startsWith("{")) {
    try {
      const j = JSON.parse(trimmed);
      const curves: CurveDef[] = [];
      if (j.fn) curves.push({ name: j.label1 || "f(x)", expr: String(j.fn).replace(/Math\./g, "") });
      if (j.fn2) curves.push({ name: j.label2 || "g(x)", expr: String(j.fn2).replace(/Math\./g, "") });
      return {
        curves,
        params: [],
        label: j.title || "",
        domain: Array.isArray(j.domain) && j.domain.length === 2 ? [Number(j.domain[0]), Number(j.domain[1])] : [-5, 5],
      };
    } catch {
      // fall through to line-based parser
    }
  }

  const lines = trimmed
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let expr = "";
  const curves: CurveDef[] = [];
  let label = "";
  const params: PlotParam[] = [];
  let domain: [number, number] = [-5, 5];

  for (const l of lines) {
    if (/^(label|caption|note|title)\s*:/i.test(l)) {
      label = l.replace(/^(label|caption|note|title)\s*:/i, "").trim();
      continue;
    }

    const domMatch = /^x\s*=\s*([+-]?\d+(?:\.\d+)?)\s*\.\.\s*([+-]?\d+(?:\.\d+)?)$/i.exec(l);
    if (domMatch) {
      const d0 = parseFloat(domMatch[1]);
      const d1 = parseFloat(domMatch[2]);
      if (Number.isFinite(d0) && Number.isFinite(d1) && d1 > d0) {
        domain = [d0, d1];
      }
      continue;
    }

    if (l.includes("|")) {
      const m = /^([a-zA-Z]\w*)\s*=\s*(.+)$/.exec(l);
      if (!m) {
        if (!label) label = l.replace(/\|/g, " ").trim();
        continue;
      }
      const name = m[1];
      const parts = m[2].split("|").map((s) => s.trim());
      if (name.toLowerCase() === "x" && parts.length >= 2) {
        const d0 = parseFloat(parts[0]);
        const d1 = parseFloat(parts[1]);
        if (Number.isFinite(d0) && Number.isFinite(d1) && d1 > d0) {
          domain = [d0, d1];
          continue;
        }
      }
      if (name.toLowerCase() === "f" || name.toLowerCase() === "y") {
        expr = expr || parts[0];
        if (!curves.length && parts[0]) curves.push({ name: "f(x)", expr: parts[0] });
        continue;
      }
      const v = parseFloat(parts[0]);
      if (!Number.isFinite(v)) continue;
      const fixed = parts.length === 1;
      const rawMin = parts[1] !== undefined ? parseFloat(parts[1]) : NaN;
      const rawMax = parts[2] !== undefined ? parseFloat(parts[2]) : NaN;
      const rawStep = parts[3] !== undefined ? parseFloat(parts[3]) : NaN;
      const min = Number.isFinite(rawMin) ? rawMin : v - 2;
      const max = Number.isFinite(rawMax) && rawMax > min ? rawMax : Math.max(v + 2, min + 1);
      const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : Math.abs(v) > 1 ? 0.1 : 0.05;
      params.push({
        name: name.toLowerCase(),
        value: Math.min(max, Math.max(min, v)),
        min,
        max,
        step,
        fixed,
      });
      continue;
    }

    const fnMatch = /^([a-zA-Z]\w*)\s*\(\s*x\s*\)\s*=\s*(.+)$/i.exec(l);
    if (fnMatch) {
      const cname = `${fnMatch[1]}(x)`;
      const rhs = fnMatch[2].trim();
      if (!expr) expr = rhs;
      curves.push({ name: cname, expr: rhs });
      continue;
    }

    const eqParam = /^([a-zA-Z]\w*)\s*=\s*([+-]?\d+(?:\.\d+)?)$/.exec(l);
    if (eqParam && expr) {
      const v = parseFloat(eqParam[2]);
      params.push({
        name: eqParam[1].toLowerCase(),
        value: v,
        min: v - 2,
        max: v + 2,
        step: 0.1,
        fixed: true,
      });
      continue;
    }

    const stripped = l.replace(/^y\s*=\s*/i, "").trim();
    if (!expr) {
      expr = stripped;
      curves.push({ name: "f(x)", expr: stripped });
      continue;
    }
    if (!label) label = l;
  }

  return { curves, params, label, domain };
}
