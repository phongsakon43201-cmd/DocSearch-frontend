import { describe, expect, it } from "vitest";
import { isAbstainedAnswer, parseA2UIWithFallback, sanitizeEChartsOption } from "./a2uiSchema";

describe("A2UI safety and fallback", () => {
  it("accepts valid A2UI blocks", () => {
    const result = parseA2UIWithFallback({
      answer_text: "Summary",
      blocks: [
        { type: "markdown", markdown: "Summary" },
        { type: "table", columns: ["name"], rows: [["North"]], fallback_markdown: "| name |\n|---|\n| North |" },
        { type: "card", title: "Summary", fields: [{ label: "Region", value: "North" }], fallback_markdown: "Region: North" },
        { type: "echarts", option: { series: [{ type: "bar", data: [1] }] }, fallback_markdown: "Bar: 1" },
        { type: "diagram", kind: "flow", nodes: [{ id: "a", label: "Start" }], edges: [], fallback_markdown: "Start" },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.fallbackUsed).toBe(false);
    expect(result.data.blocks.map((block) => block.type)).toEqual(["markdown", "table", "card", "echarts", "diagram"]);
  });

  it("replaces an unsafe ECharts block with its own Markdown fallback", () => {
    const result = parseA2UIWithFallback({
      answer_text: "**Safe fallback**",
      blocks: [
        { type: "markdown", markdown: "**Safe fallback**" },
        { type: "echarts", option: { tooltip: { formatter: "function () { return 'x' }" } }, fallback_markdown: "Chart unavailable: data summary" },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.fallbackUsed).toBe(true);
    expect(result.data.blocks).toEqual([
      { type: "markdown", markdown: "**Safe fallback**" },
      { type: "markdown", markdown: "Chart unavailable: data summary" },
    ]);
    expect(sanitizeEChartsOption({ tooltip: { formatter: "() => alert(1)" }, series: [] }).tooltip).toBeUndefined();
  });

  it("normalizes E2 a2ui_blocks and guarantees the answer is block zero", () => {
    const result = parseA2UIWithFallback({
      answer: "Backend answer",
      a2ui_blocks: [{ type: "table", columns: ["A"], rows: [[1]], fallback_markdown: "A: 1" }],
    });
    expect(result.data.blocks).toEqual([
      { type: "markdown", markdown: "Backend answer" },
      { type: "table", columns: ["A"], rows: [[1]], fallback_markdown: "A: 1" },
    ]);
  });

  it("adapts the documented E2 table shape without weakening the E1 schema", () => {
    const e2 = parseA2UIWithFallback({
      answer: "Backend answer",
      a2ui_blocks: [{ type: "table", columns: ["Name", "Count"], rows: [["North", 2]] }],
    });
    expect(e2.valid).toBe(true);
    expect(e2.data.blocks[1]).toMatchObject({
      type: "table",
      fallback_markdown: "| Name | Count |\n| --- | --- |\n| North | 2 |",
    });

    const e1 = parseA2UIWithFallback({
      answer_text: "E1 answer",
      blocks: [{ type: "table", columns: ["Name"], rows: [["North"]] }],
    });
    expect(e1.valid).toBe(false);
    expect(e1.fallbackUsed).toBe(true);
    expect(e1.data.blocks).toEqual([{ type: "markdown", markdown: "E1 answer" }]);
  });
});

describe("abstention gate", () => {
  it("recognizes backend refusal copy and low confidence on the 0..1 scale", () => {
    expect(isAbstainedAnswer("ไม่พบในเอกสาร")).toBe(true);
    expect(isAbstainedAnswer("ไม่พบข้อมูลในเอกสาร")).toBe(true);
    expect(isAbstainedAnswer("answer")).toBe(false);
    expect(isAbstainedAnswer("answer", 0.29, 0.3)).toBe(true);
    expect(isAbstainedAnswer("answer", 0.3, 0.3)).toBe(false);
  });
});
