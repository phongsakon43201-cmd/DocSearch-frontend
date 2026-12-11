import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { MemberSettingsPanel } from "./MemberSettingsPanel";

describe("MemberSettingsPanel", () => {
  it("sends the lowercase default employee role when inviting a member", async () => {
    const user = userEvent.setup();
    const gateway = {
      listMembers: vi.fn<WorkspaceGateway["listMembers"]>().mockResolvedValue({ members: [] }),
      inviteMember: vi.fn<WorkspaceGateway["inviteMember"]>().mockResolvedValue({ email: "new@example.test", role: "employee" }),
    } as unknown as WorkspaceGateway;
    render(<MemberSettingsPanel gateway={gateway} role="owner" tenantId="t1" />);
    await user.type(await screen.findByLabelText(/invite by email/i), "new@example.test");
    expect(screen.getByRole("combobox", { name: /role/i })).toHaveValue("employee");
    await user.click(screen.getByRole("button", { name: /invite member/i }));
    expect(gateway.inviteMember).toHaveBeenCalledWith("t1", "new@example.test", "employee");
  });
});
