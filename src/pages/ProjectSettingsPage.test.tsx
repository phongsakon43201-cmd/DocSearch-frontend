import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceGateway } from "../lib/authGateway";
import { ProjectSettingsPage } from "./ProjectSettingsPage";

function makeGateway() {
  return {
    listMembers: vi.fn<WorkspaceGateway["listMembers"]>().mockResolvedValue({ members: [
      { email: "owner@example.test", user_id: "u1", role: "owner" },
      { email: "admin@example.test", user_id: "u2", role: "admin" },
      { email: "manager@example.test", user_id: "u3", role: "manager" },
      { email: "employee@example.test", user_id: "u4", role: "employee" },
      { email: "viewer@example.test", user_id: "u5", role: "viewer" },
    ] }),
    getProjectSettings: vi.fn<WorkspaceGateway["getProjectSettings"]>().mockResolvedValue({ system_prompt: "", answer_language: "Thai", top_k: 10, threshold: 0.3, memory_enabled: false, memory_turns: 3 }),
    patchProjectSettings: vi.fn<WorkspaceGateway["patchProjectSettings"]>().mockResolvedValue({ system_prompt: "", answer_language: "Thai", top_k: 10, threshold: 0.3, memory_enabled: false, memory_turns: 3 }),
    listDocuments: vi.fn<WorkspaceGateway["listDocuments"]>().mockResolvedValue({ documents: [], storage_used_bytes: 0, storage_limit_bytes: 0 }),
    listChatLogs: vi.fn<WorkspaceGateway["listChatLogs"]>().mockResolvedValue({ chat_logs: [], total: 0, limit: 50, offset: 0 }),
    listApiKeys: vi.fn<WorkspaceGateway["listApiKeys"]>().mockResolvedValue([]),
    listMcpTools: vi.fn<WorkspaceGateway["listMcpTools"]>().mockResolvedValue({ tools: [] }),
  } as unknown as WorkspaceGateway;
}

describe("ProjectSettingsPage", () => {
  it("provides all six tabs and keeps the Owner row read-only", async () => {
    const user = userEvent.setup();
    const gateway = makeGateway();
    render(<ProjectSettingsPage gateway={gateway} onBack={vi.fn()} projectId="p1" projectName="Policies" role="owner" tenantId="t1" />);

    for (const label of ["Member", "Storage", "Export Data", "API Key Setting", "Prompt Setting", "Advance Setting"]) {
      expect(screen.getByRole("tab", { name: new RegExp(label, "i") })).toBeInTheDocument();
    }
    expect(await screen.findByText("owner")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /invite member/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove owner@example.test/i })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /change role for admin@example.test/i })).toHaveValue("admin");
    await user.click(screen.getByRole("tab", { name: /advance setting/i }));
    expect(await screen.findByLabelText(/threshold value from 0 to 1/i)).toHaveValue(0.3);
  });

  it("shows read-only member controls to an Employee", async () => {
    const gateway = makeGateway();
    render(<ProjectSettingsPage gateway={gateway} onBack={vi.fn()} projectId="p1" projectName="Policies" role="employee" tenantId="t1" />);

    expect(await screen.findByText(/only owners and admins can invite/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /invite member/i })).not.toBeInTheDocument();
    await waitFor(() => expect(gateway.listMembers).toHaveBeenCalledWith("t1"));
  });

  it("supports arrow-key navigation across the settings tabs", async () => {
    const user = userEvent.setup();
    render(<ProjectSettingsPage gateway={makeGateway()} onBack={vi.fn()} projectId="p1" projectName="Policies" role="owner" tenantId="t1" />);
    const memberTab = screen.getByRole("tab", { name: "Member" });
    memberTab.focus();

    await user.keyboard("{ArrowRight}");

    expect(screen.getByRole("tab", { name: "Storage" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Storage" })).toHaveAttribute("aria-selected", "true");
  });

  it("does not invent missing retrieval settings when saving the documented threshold fallback", async () => {
    const user = userEvent.setup();
    const gateway = makeGateway();
    vi.mocked(gateway.getProjectSettings).mockResolvedValue({ threshold: undefined } as unknown as Awaited<ReturnType<WorkspaceGateway["getProjectSettings"]>>);
    vi.mocked(gateway.patchProjectSettings).mockResolvedValue({ threshold: 0.3 } as unknown as Awaited<ReturnType<WorkspaceGateway["patchProjectSettings"]>>);
    render(<ProjectSettingsPage gateway={gateway} onBack={vi.fn()} projectId="p1" projectName="Policies" role="owner" tenantId="t1" />);

    await user.click(screen.getByRole("tab", { name: /advance setting/i }));
    expect(await screen.findAllByText(/not returned by project settings/i)).toHaveLength(3);
    expect(screen.getByLabelText(/threshold value from 0 to 1/i)).toHaveValue(0.3);
    await user.click(screen.getByRole("button", { name: /save advanced settings/i }));
    await waitFor(() => expect(gateway.patchProjectSettings).toHaveBeenCalledWith("t1", "p1", { threshold: 0.3 }));
  });
});
