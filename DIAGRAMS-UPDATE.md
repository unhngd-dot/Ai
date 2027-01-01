# Claude-style diagrams update

Doraemon now renders visuals the way Claude does — but through **declarative
specs instead of executed JavaScript**. The AI writes a small JSON spec in a
fenced block, and the app renders it natively. Why: Claude can run model
written JS in a sandbox; a static GitHub Pages / Android WebView app must
never execute model output. Specs are safer, work offline, respect every
theme (light/dark), need **no new dependencies** (`mermaid` and `three` were
already installed), and a malformed spec falls back to a copyable code block
instead of a broken lesson.

## New fences the AI can emit

| Fence | Renders | Example shape |
|---|---|---|
| ` ```chart ` | bar, stacked bar, line, area, pie, donut, scatter, radar — hover tooltips, legends, axis labels | `{"title":"…","type":"bar","labels":[…],"series":[{"name":"…","data":[1,2]}]}` |
| ` ```network ` | node–link graph, grouped colours, hover to trace connections | `{"nodes":[{"id":"a","label":"A","group":"g"}],"links":[{"source":"a","target":"b","label":"feeds"}]}` |
| ` ```sankey ` | flow quantities with ribbon widths | `{"nodes":[{"id":"in"}],"links":[{"source":"in","target":"out","value":5}]}` |
| ` ```3d ` | interactive Three.js scene: shapes, labelled objects, surface `z=f(x,y)`, parametric curve; drag to orbit, auto-spin, reset view | `{"surface":{"fn":"sin(x)*cos(y)"},"objects":[{"shape":"sphere","label":"peak","position":[1,1,0]}]}` |
| ` ```mermaid ` | existing, now themed like Claude (colours read live from the active Doraemon theme, re-renders on theme switch, smooth curves) | — |
| ` ```diagram ` | existing simple flows, now drawn as a real layered SVG flowchart with branching/merging and curved arrows | — |
| ` ```plot ` / ` ```svg ` | existing interactive plot + drafting SVG, now in the same card shell | — |

Every figure sits in a shared Claude-style card: kind label + title on the
left, **Copy** (the spec/code) and **Download SVG** on the right. Charts for
`plot`/`graph`/`figure` fences are also auto-detected from JSON, and loose
JSON (trailing commas, single quotes, alias keys like `datasets`) is parsed
tolerantly.

The system prompt (`src/lib/prompt.ts`) now teaches the model all of this:
exact JSON templates per fence, a "when to draw what" decision guide, and a
hard rule to never emit JavaScript/React/Chart.js code expecting execution.

## See it without an API key

Open the deployed app with **`?demo=diagrams`** (or `#diagrams`) — a built-in
showcase page renders one of every figure type.

## Files

- `src/lib/diagramSpec.ts` — tolerant parsers + tick maths (+ tests)
- `src/components/diagrams/FigureCard.tsx` — shared card shell, copy/download
- `src/components/diagrams/ChartFigure.tsx` — bar/line/area/pie/donut/scatter/radar (crisp themed SVG, Recharts-style)
- `src/components/diagrams/NetworkFigure.tsx` — network graph + Sankey
- `src/components/diagrams/Scene3DFigure.tsx` — lazy Three.js scene (orbit controls)
- `src/lib/lessonFormat.ts` — new fence kinds + JSON sniffing, streaming hold
- `src/components/MarkdownLesson.tsx` — wiring, themed Mermaid, SVG flowchart layout for `diagram`
- `src/lib/prompt.ts` — figure instructions for the AI
- `src/lib/diagramDemo.ts` + `src/App.tsx` — `?demo=diagrams` showcase
- `src/index.css` — figure typography tweaks

Verified: `npm run typecheck`, `npm test` (30 passed), `npm run build`, and a
headless-browser pass over every figure in light + dark themes.
