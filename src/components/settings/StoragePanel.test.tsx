import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { StoragePanel } from "./StoragePanel";

describe("StoragePanel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("warns before tenant-wide deletion and refreshes list and quota", async () => {
    const user = userEvent.setup();
    const gateway = {
      listDocuments: vi.fn<WorkspaceGateway["listDocuments"]>().mockResolvedValue({ documents: [{ file_id: "file-1", filename: "guide.pdf", size_bytes: 1024, file_version: 1, content_hash: "hash", allowed_roles: ["employee"], updated_at: "2026-12-11T00:00:00Z" }], storage_used_bytes: 1024, storage_limit_bytes: 4096 }),
      getQuota: vi.fn<WorkspaceGateway["getQuota"]>().mockResolvedValue({ tenant_id: "tenant-1", storage_used_bytes: 0, storage_limit_bytes: 4096 }),
      deleteDocument: vi.fn<WorkspaceGateway["deleteDocument"]>().mockResolvedValue({ deleted: true }),
    } as unknown as WorkspaceGateway;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<StoragePanel gateway={gateway} projectId="project-1" role="owner" tenantId="tenant-1" />);

    await user.click(await screen.findByRole("button", { name: "Delete guide.pdf" }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("may be used by other projects"));
    expect(gateway.deleteDocument).toHaveBeenCalledWith("tenant-1", "file-1");
    await waitFor(() => expect(gateway.listDocuments).toHaveBeenCalledTimes(2));
    expect(gateway.getQuota).toHaveBeenCalledWith("tenant-1");
  });
});
