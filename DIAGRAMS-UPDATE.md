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

## Reliability pass — why "draw an atom" came back wrong

Three separate faults combined to make a plain drawing request produce an
unrelated or broken visual:

1. **Routing.** `classifyFigureFence` bailed out on any fence language that was
   not on its hardcoded list *before* it looked at the body, so ` ```atom `,
   ` ```html ` and ` ```xml ` holding a real drawing fell through to a raw code
   block — while ` ```diagram ` holding a mermaid program, or ` ```graph `
   holding flow lines, went to the wrong plate. The system prompt also had no
   rule mapping "draw/show me a thing" onto a tool, so the model reached for
   ` ```chart ` / ` ```network ` / ` ```diagram ` (a bar chart of ionisation
   energies, a force-directed graph of the word "atom") or for ` ```image `,
   which this app can only render as one line of italic text.
2. **Paint.** `normalizeSvgInk` flattened *every* literal fill to a 12% ghost of
   the theme ink. An atom's nucleus and electrons are filled marks, so they
   literally vanished; only the orbit ellipses survived. The `.hl` rule also
   forced a stroke onto every descendant, including `<text>`, which turned
   highlighted labels into blue smears.
3. **Validation.** Nothing checked that a drawing had a `viewBox`, a closing
   `</svg>`, or any geometry, and chart categories were derived from
   `labels.length` rather than the longest series, so a short label list
   silently truncated the data and a long one invented empty categories.

What changed:

- `src/lib/lessonFormat.ts` — content-first classification (body beats a wrong
  label, but only inside a figure fence so a lesson *quoting* markup stays
  source code), a `validateSvgFigure` repair pass (viewBox, xmlns, truncated
  tail, caption, geometry), and a rewritten `normalizeSvgInk` that re-maps
  chromatic fills into a band legible on both themes, keeps small marks solid,
  washes only real areas, and never touches a label.
- `src/lib/diagramSpec.ts` — category/data alignment, ragged-row tolerance,
  network de-duplication and caps, acyclic sankey links, and a compile-and-probe
  check that rejects any `surface.fn` / `curve` expression the maths evaluator
  cannot actually evaluate.
- `src/lib/prompt.ts` — a `WHICH TOOL` decision table, a hard rule that a
  drawing request is never answered with a chart/table/graph/flowchart or with
  ` ```image `, a full atom/structure ` ```svg ` template, an `ACCURACY` block
  (real part counts, accepted names, honest idealisation, no invented numbers)
  and a pre-emit checklist.
- `src/components/MarkdownLesson.tsx` + `src/index.css` — the plate takes its
  title from `<desc>`, keeps labels legible on a phone by scrolling instead of
  shrinking, and `.hl` highlights accent the geometry without stroking text.

Verified: `npm run typecheck`, `npm test` (98 passed), `npm run build`.
