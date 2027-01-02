import { describe, expect, it } from "vitest";
import { parseChartSpec, parseNetworkSpec, parseSankeySpec, parseScene3dSpec, parseLooseJson } from "./diagramSpec";
import { classifyFigureFence, normalizeLessonMarkdown } from "./lessonFormat";

describe("Claude-style declarative diagram specs", () => {
  it("parses a grouped bar chart JSON spec", () => {
    const spec = parseChartSpec(
      '{"title":"Rain","type":"bar","labels":["Jan","Feb"],"series":[{"name":"2026","data":[42,55]}]}',
    );
    expect(spec).not.toBeNull();
    expect(spec!.type).toBe("bar");
    expect(spec!.labels).toEqual(["Jan", "Feb"]);
    expect(spec!.series[0].data).toEqual([42, 55]);
  });

  it("tolerates trailing commas and single quotes from models", () => {
    const spec = parseChartSpec("{'type':'line','labels':['a','b',],'series':[{'name':'s','data':[1,2,],}]}");
    expect(spec?.type).toBe("line");
    expect(spec?.series[0].data).toEqual([1, 2]);
  });

  it("parses scatter pairs and network/sankey/3d specs", () => {
    const scatter = parseChartSpec('{"type":"scatter","series":[{"name":"pts","data":[[1,2],[3,4]]}]}');
    expect(scatter?.series[0].points).toEqual([
      [1, 2],
      [3, 4],
    ]);

    const net = parseNetworkSpec('{"nodes":[{"id":"a"},{"id":"b","group":"g"}],"links":[{"source":"a","target":"b","label":"feeds"}]}');
    expect(net?.nodes).toHaveLength(2);
    expect(net?.links[0].label).toBe("feeds");

    const sankey = parseSankeySpec('{"nodes":[{"id":"in"},{"id":"out"}],"links":[{"source":"in","target":"out","value":5}]}');
    expect(sankey?.links[0].value).toBe(5);

    const scene = parseScene3dSpec(
      '{"title":"wave","surface":{"fn":"sin(x)*cos(y)"},"objects":[{"shape":"ball","position":[1,2,3]}]}',
    );
    expect(scene?.surface?.fn).toContain("sin(x)");
    expect(scene?.objects[0].shape).toBe("sphere");
    expect(scene?.objects[0].position).toEqual([1, 2, 3]);
  });

  it("returns null (code-block fallback) for garbage specs", () => {
    expect(parseChartSpec("not json at all")).toBeNull();
    expect(parseScene3dSpec('{"hello":"world"}')).toBeNull();
    expect(parseLooseJson("plain text")).toBeNull();
  });

  it("classifies the new fences and sniffs JSON specs in generic fences", () => {
    expect(classifyFigureFence("chart", '{"type":"bar","series":[]}')).toBe("chart");
    expect(classifyFigureFence("network", "{}")).toBe("network");
    expect(classifyFigureFence("sankey", "{}")).toBe("sankey");
    expect(classifyFigureFence("3d", "{}")).toBe("3d");
    expect(classifyFigureFence("graph", '{"type":"pie","series":[{"data":[1,2]}]}')).toBe("chart");
    expect(classifyFigureFence("figure", '{"nodes":[{"id":"a"}],"links":[{"source":"a","target":"b","value":3}]}')).toBe(
      "sankey",
    );
    expect(classifyFigureFence("plot", "f(x) = x^2")).toBe("plot");
  });

  it("aligns categories with the longest series", () => {
    // Too few labels: the extra values must not fall off the axis.
    const short = parseChartSpec('{"type":"bar","labels":["Jan","Feb"],"series":[{"name":"s","data":[1,2,3]}]}');
    expect(short!.labels).toEqual(["Jan", "Feb", "3"]);

    // Too many labels: an empty category would render as a phantom bar.
    const long = parseChartSpec('{"type":"line","labels":["a","b","c"],"series":[{"name":"s","data":[1,2]}]}');
    expect(long!.labels).toEqual(["a", "b"]);

    // A bad value keeps its slot instead of shifting the rest of the row.
    const ragged = parseChartSpec('{"type":"bar","labels":["a","b","c"],"series":[{"name":"s","data":[1,null,3]}]}');
    expect(ragged!.series[0].data).toHaveLength(3);
    expect(ragged!.series[0].data[2]).toBe(3);
  });

  it("keeps network specs readable and sankey specs acyclic", () => {
    const net = parseNetworkSpec(
      '{"nodes":[{"id":"a"},{"id":"b"}],"links":[{"source":"a","target":"b"},{"source":"a","target":"b"},{"source":"a","target":"a"}]}',
    );
    expect(net!.links).toHaveLength(1);

    const loops = parseSankeySpec(
      '{"nodes":[{"id":"in"},{"id":"mid"},{"id":"out"}],"links":[{"source":"in","target":"mid","value":5},{"source":"mid","target":"mid","value":2},{"source":"mid","target":"out","value":0}]}',
    );
    expect(loops).not.toBeNull();
    expect(loops!.links).toHaveLength(1);
    expect(loops!.nodes.map((n) => n.id)).toEqual(["in", "mid"]);
  });

  it("rejects a 3D expression that will not evaluate", () => {
    expect(parseScene3dSpec('{"surface":{"fn":"sin(x)*cos(y)"}}')).not.toBeNull();
    expect(parseScene3dSpec('{"surface":{"fn":"window.location = x"}}')).toBeNull();
    expect(parseScene3dSpec('{"surface":{"fn":"fetch(x)"}}')).toBeNull();
    expect(parseScene3dSpec('{"curve":{"x":"cos(t)","y":"sin(t)","z":"t/3"}}')).not.toBeNull();
    expect(parseScene3dSpec('{"curve":{"x":"notAFunc(t)"}}')).toBeNull();
  });

  it("holds chart/3d fences while streaming, exactly like plots", () => {
    const streaming = normalizeLessonMarkdown('Intro\n```chart\n{"type":"bar"', true);
    expect(streaming).toContain("```figureloading");
    const done = normalizeLessonMarkdown('Intro\n```chart\n{"type":"bar"}\n```', false);
    expect(done).toContain("```chart");
    expect(done).not.toContain("figureloading");
  });
});
