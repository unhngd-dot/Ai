/** A bounded render: offline/chunk failures must expose source + retry, not spin forever. */
export function withRenderTimeout<T>(work: Promise<T>, milliseconds = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The diagram took too long to draw. You can retry or view its source.")), milliseconds);
    work.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

export function repairMermaidLabels(code: string): string {
  return code.trim().replace(/\[([^\]"]*[()][^\]"]*)\]/g, (_match, inner: string) => `["${inner.replace(/"/g, "'")}"]`);
}

export async function renderMermaidDiagram(code: string, id: string, themeVariables: Record<string, string>): Promise<string> {
  if (!code.trim()) throw new Error("The diagram is empty. Try regenerating the figure.");
  if (code.length > 25000) throw new Error("This diagram is too large. Ask for a smaller diagram.");
  return withRenderTimeout((async () => {
    const { createMermaid } = await import("mermaid");
    // Independent instances prevent simultaneous figures from changing each other's theme/config.
    const mermaid = createMermaid();
    mermaid.initialize({
      startOnLoad: false,
      suppressErrorRendering: true,
      securityLevel: "strict",
      theme: "base",
      themeVariables,
      maxTextSize: 25000,
      maxEdges: 200,
      // Straight drafting-board connectors and breathing room, not default swoops.
      flowchart: { curve: "linear", nodeSpacing: 46, rankSpacing: 54, padding: 12 },
      sequence: { actorMargin: 64, boxMargin: 8, noteMargin: 8, messageMargin: 38 },
    });
    try {
      return (await mermaid.render(id, code.trim())).svg;
    } catch (error) {
      const repaired = repairMermaidLabels(code);
      if (repaired === code.trim()) throw error;
      return (await mermaid.render(`${id}-repaired`, repaired)).svg;
    }
  })());
}
