/** Normalize common model delimiters without changing fenced or inline code. */
export function normalizeMathMarkdown(source: string): string {
  const lines = source.split("\n");
  let fence: { char: string; size: number } | null = null;
  let prose: string[] = [];
  const result: string[] = [];
  const flush = () => {
    if (!prose.length) return;
    // Protect inline code, including multi-backtick spans, before touching maths.
    const code: string[] = [];
    let text = prose.join("\n").replace(/(`+)([\s\S]*?)\1/g, value => `\u0000CODE${code.push(value) - 1}\u0000`);
    text = text
      .replace(/\\\[([\s\S]*?)\\\]/g, (_match, body: string) => `\n\n$$\n${body.trim()}\n$$\n\n`)
      .replace(/\\\(([^\n]*?)\\\)/g, (_match, body: string) => `$${body.trim()}$`)
      // Double-dollar math is always a block, even when emitted on one line.
      .replace(/\$\$([\s\S]*?)\$\$/g, (_match, body: string) => `\n\n$$\n${body.trim()}\n$$\n\n`)
      .replace(/\u0000CODE(\d+)\u0000/g, (_match, index: string) => code[Number(index)]);
    result.push(text);
    prose = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!fence && /^ {0,3}>/.test(line)) {
      flush();
      const quote: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) quote.push(lines[i++].replace(/^ {0,3}> ?/, ""));
      i--;
      result.push(normalizeMathMarkdown(quote.join("\n")).split("\n").map(value => `> ${value}`).join("\n"));
      continue;
    }
    const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!fence && marker) {
      flush();
      fence = { char: marker[1][0], size: marker[1].length };
      result.push(line);
    } else if (fence) {
      result.push(line);
      if (marker && marker[1][0] === fence.char && marker[1].length >= fence.size && !marker[2].trim()) fence = null;
    } else prose.push(line);
  }
  flush();
  return result.join("\n");
}
