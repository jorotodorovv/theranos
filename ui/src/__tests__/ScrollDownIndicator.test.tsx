import { describe, it, expect } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import { ScrollDownIndicator } from "../components/ScrollDownIndicator";

describe("ScrollDownIndicator", () => {
  it("renders trigger button with accessibility labels and scroll prompt", () => {
    const html = renderToString(<ScrollDownIndicator />);

    expect(html).toContain("Scroll to explore timeline");
    expect(html).toContain("aria-label=\"Scroll down timeline\"");
    expect(html).toContain("title=\"Scroll down to explore chronological timeline\"");
  });

  it("renders with cleanroom glass styling and fixed positioning", () => {
    const html = renderToString(<ScrollDownIndicator />);

    expect(html).toContain("fixed");
    expect(html).toContain("bottom-7");
    expect(html).toContain("left-1/2");
    expect(html).toContain("backdrop-blur-xl");
    expect(html).toContain("rounded-full");
  });
});

  it("includes mobile touch manipulation and responsive styling", () => {
    const html = renderToString(<ScrollDownIndicator />);

    expect(html).toContain("touch-manipulation");
    expect(html).toContain("bottom-4");
    expect(html).toContain("sm:bottom-7");
  });
