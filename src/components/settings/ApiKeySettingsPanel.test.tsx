import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { ApiKeySettingsPanel } from "./ApiKeySettingsPanel";

describe("ApiKeySettingsPanel", () => {
  it("activates a newly created API key for this tab and hides the one-time plaintext on request", async () => {
    const user = userEvent.setup();
    const setActiveApiKey = vi.fn();
    const gateway = {
      createApiKey: vi.fn<WorkspaceGateway["createApiKey"]>().mockResolvedValue({ key_id: "k1", tenant_id: "t1", api_key: "dg_live_once", scopes: ["query"], prefix: "dg_live" }),
      listApiKeys: vi.fn<WorkspaceGateway["listApiKeys"]>().mockResolvedValue([]),
      listMcpTools: vi.fn<WorkspaceGateway["listMcpTools"]>().mockResolvedValue({ tools: [{ name: "search_knowledge_base" }] }),
      setActiveApiKey,
      hasActiveApiKey: vi.fn().mockReturnValue(false),
    } as unknown as WorkspaceGateway;
    render(<ApiKeySettingsPanel gateway={gateway} role="owner" tenantId="t1" />);

    await user.click(screen.getByRole("button", { name: /create api key/i }));
    expect(await screen.findByText("dg_live_once")).toBeInTheDocument();
    expect(setActiveApiKey).toHaveBeenCalledWith("dg_live_once");
    expect(gateway.createApiKey).toHaveBeenCalledWith("t1", ["query"]);
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.queryByText("dg_live_once")).not.toBeInTheDocument();
  });
});
