import { describe, expect, it } from "vitest";
import { createMockQueryResponse } from "./authGateway";

describe("Mock Mode query fixtures", () => {
  it("returns deterministic samples for every A2UI block and Reference Cards", () => {
    const first = createMockQueryResponse("ตัวอย่าง: แสดงขั้นตอนและสถิติการให้บริการ");
    const second = createMockQueryResponse("ตัวอย่าง: แสดงขั้นตอนและสถิติการให้บริการ");

    expect(first.parsedA2UI.data.blocks.map((block) => block.type)).toEqual(["markdown", "table", "card", "echarts", "diagram"]);
    expect(first.parsedA2UI).toMatchObject({ valid: true, fallbackUsed: false });
    expect(first.references).toHaveLength(1);
    expect(first.references?.[0]).toMatchObject({ source: "คู่มือการให้บริการ.md", page_number: 4, score: 0.92 });
    expect(first.raw).toEqual(second.raw);
  });

  it("keeps the abstention response free of blocks and citations", () => {
    const response = createMockQueryResponse("ไม่พบข้อมูลในเอกสาร");
    expect(response.abstained).toBe(true);
    expect(response.parsedA2UI.data.blocks).toEqual([]);
    expect(response.references).toEqual([]);
  });
});
