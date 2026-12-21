import { describe, expect, it, vi } from "vitest";

vi.mock("@numero-uno-jpn/rstats-ui", () => import("../src/index.js"));
import { formatLocaleFor, renderBlocks } from "../examples/ui-generated-app/result-view.js";

describe("sample result formatting", () => {
  it("selects and caches the matching rStats.js locale for regional language tags", () => {
    for (const language of ["ja", "zh-Hans", "ko", "es", "de", "fr", "pt-BR"]) {
      expect(formatLocaleFor(language)).toBeDefined();
    }
    expect(formatLocaleFor("ja-JP")).toBe(formatLocaleFor("ja"));
    expect(formatLocaleFor("JA-jp")).toBe(formatLocaleFor("ja"));
    expect(formatLocaleFor("ZH-hans")).toBe(formatLocaleFor("zh-Hans"));
    expect(formatLocaleFor("ko-KR")).toBe(formatLocaleFor("ko"));
    expect(formatLocaleFor("es-MX")).toBe(formatLocaleFor("es"));
    expect(formatLocaleFor("de-AT")).toBe(formatLocaleFor("de"));
    expect(formatLocaleFor("fr-CA")).toBe(formatLocaleFor("fr"));
    expect(formatLocaleFor("pt-PT")).toBe(formatLocaleFor("pt-BR"));
    expect(formatLocaleFor("en")).toBeUndefined();
    expect(formatLocaleFor("en-US")).toBeUndefined();
    expect(formatLocaleFor("xx")).toBeUndefined();
  });

  it("marks both string and localized-object warning lists, but not ordinary lists", () => {
    const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    type FakeElement = {
      readonly tagName: string;
      textContent: string;
      className: string;
      children: FakeElement[];
      append(...nodes: FakeElement[]): void;
    };
    const fakeDocument = {
      createElement(tagName: string): FakeElement {
        return {
          tagName,
          textContent: "",
          className: "",
          children: [],
          append(...nodes) { this.children.push(...nodes); },
        };
      },
    };
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      writable: true,
      value: fakeDocument,
    });
    try {
      const blocks = [
        { type: "list", title: "warnings", items: ["warning text"] },
        { type: "list", title: { label: "warnings" }, items: ["translated warning text"] },
        { type: "list", title: "methods", items: ["ordinary item"] },
      ] as unknown as Parameters<typeof renderBlocks>[0];
      const elements = renderBlocks(blocks) as unknown as FakeElement[];
      expect(elements[1]?.className).toBe("result-warnings");
      expect(elements[3]?.className).toBe("result-warnings");
      expect(elements[5]?.className).toBe("");
    } finally {
      if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
});
