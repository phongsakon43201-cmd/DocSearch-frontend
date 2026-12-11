import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { ChatPanel } from "./ChatPanel";

const gateway = {
  hasActiveApiKey: vi.fn().mockReturnValue(true),
  query: vi.fn<WorkspaceGateway["query"]>().mockResolvedValue({
    answer: "No source match",
    answer_text: "No source match",
    abstained: true,
    top_score: 0.02,
    parsedA2UI: { valid: true, fallbackUsed: false, data: { answer_text: "No source match", blocks: [{ type: "markdown", markdown: "No source match" }, { type: "table", columns: ["name"], rows: [], fallback_markdown: "No rows" }] } },
    references: [],
    raw: {},
  }),
} as unknown as WorkspaceGateway;

describe("ChatPanel", () => {
  it("renders a polite abstention card and never renders empty A2UI blocks", async () => {
    const user = userEvent.setup();
    render(<ChatPanel gateway={gateway} onReferences={vi.fn()} projectId="p-1" projectName="Policies" tenantId="t-1" userId="u-1" userRole="employee" />);

    await user.type(screen.getByLabelText(/ask a question about policies/i), "where is it?");
    await user.click(screen.getByRole("button", { name: /send question/i }));
    await screen.findByText("ไม่พบข้อมูลที่ยืนยันได้");
    expect(screen.getByText(/ไม่พบข้อมูลนี้ในเอกสาร/i)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("does not submit Enter while a Thai IME composition is active", async () => {
    const query = vi.fn<WorkspaceGateway["query"]>().mockResolvedValue({
      answer: "answer", answer_text: "answer", abstained: false, references: [], raw: {},
      parsedA2UI: { valid: true, fallbackUsed: false, data: { answer_text: "answer", blocks: [{ type: "markdown", markdown: "answer" }] } },
    });
    const imeGateway = { hasActiveApiKey: () => true, query } as unknown as WorkspaceGateway;
    render(<ChatPanel gateway={imeGateway} onReferences={vi.fn()} projectId="p-1" projectName="Policies" tenantId="t-1" userId="u-1" userRole="employee" />);
    const textarea = screen.getByLabelText(/ask a question about policies/i);
    fireEvent.change(textarea, { target: { value: "คำถาม" } });
    fireEvent.keyDown(textarea, { key: "Enter", isComposing: true });
    expect(query).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("คำถาม");
  });

  it("renders Markdown without interpreting raw HTML", async () => {
    const user = userEvent.setup();
    const safeGateway = { ...gateway, query: vi.fn<WorkspaceGateway["query"]>().mockResolvedValue({
      answer: "",
      answer_text: "<img src=x onerror=alert(1)> **safe answer**",
      abstained: false,
      parsedA2UI: { valid: true, fallbackUsed: false, data: { answer_text: "<img src=x onerror=alert(1)> **safe answer**", blocks: [] } },
      references: [], raw: {},
    }) } as unknown as WorkspaceGateway;
    render(<ChatPanel gateway={safeGateway} onReferences={vi.fn()} projectId="p-1" projectName="Policies" tenantId="t-1" userId="u-1" userRole="employee" />);
    await user.type(screen.getByLabelText(/ask a question about policies/i), "question");
    await user.click(screen.getByRole("button", { name: /send question/i }));
    expect(await screen.findByText("safe answer")).toBeInTheDocument();
    expect(document.querySelector("img[src='x']")).toBeNull();
  });
});
