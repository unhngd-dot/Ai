import { describe, expect, it } from "vitest";
import { normalizeSvgInk } from "@/lib/lessonFormat";

describe("normalizeSvgInk", () => {
  it("washes opaque fills into the theme ink", () => {
    const out = normalizeSvgInk(
      '<svg viewBox="0 0 10 10"><ellipse cx="5" cy="5" rx="4" ry="2" fill="#808080"/><text x="1" y="1" fill="#333">Milky Way</text><circle cx="2" cy="2" r="1" fill="none" stroke="#000"/></svg>',
    );
    expect(out).toContain('fill="currentColor" fill-opacity="0.12"');
    expect(out).toContain('<text x="1" y="1" fill="currentColor">Milky Way</text>');
    expect(out).toContain('fill="none"');
    expect(out).toContain('stroke="currentColor"');
    expect(out).not.toContain("#808080");
    expect(out).not.toContain("#333");
  });

  it("keeps gradients and arrow markers intact", () => {
    const out = normalizeSvgInk(
      '<svg><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><marker id="a"><path d="M0 1L9 5L0 9z" fill="#000"/></marker><path d="M0 0L9 9" stroke="url(#g)"/></svg>',
    );
    expect(out).toContain('fill="#000"');
    expect(out).toContain('stop-color="#fff"');
    expect(out).toContain('stroke="url(#g)"');
  });

  it("respects an explicit fill-opacity", () => {
    const out = normalizeSvgInk('<rect width="4" height="4" fill="#123456" fill-opacity="0.3"/>');
    expect(out).toContain('fill-opacity="0.3"');
    expect(out.match(/fill-opacity/g)).toHaveLength(1);
  });
});
