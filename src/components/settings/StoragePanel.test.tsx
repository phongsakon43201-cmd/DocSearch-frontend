import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { StoragePanel } from "./StoragePanel";

describe("StoragePanel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses an accessible confirmation and does not delete when it is dismissed with Escape", async () => {
    const user = userEvent.setup();
    const gateway = {
      listDocuments: vi.fn<WorkspaceGateway["listDocuments"]>().mockResolvedValue({ documents: [{ file_id: "file-1", filename: "guide.pdf", size_bytes: 1024, file_version: 1, content_hash: "hash", allowed_roles: ["employee"], updated_at: "2026-12-11T00:00:00Z" }], storage_used_bytes: 1024, storage_limit_bytes: 4096 }),
      getQuota: vi.fn<WorkspaceGateway["getQuota"]>().mockResolvedValue({ tenant_id: "tenant-1", storage_used_bytes: 0, storage_limit_bytes: 4096 }),
      deleteDocument: vi.fn<WorkspaceGateway["deleteDocument"]>().mockResolvedValue({ deleted: true }),
    } as unknown as WorkspaceGateway;
    render(<StoragePanel gateway={gateway} projectId="project-1" role="owner" tenantId="tenant-1" />);

    const opener = await screen.findByRole("button", { name: "Delete guide.pdf" });
    opener.focus();
    await user.click(opener);

    expect(screen.getByRole("dialog", { name: "Delete guide.pdf?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(gateway.deleteDocument).not.toHaveBeenCalled();
  });

  it("deletes only after confirmation, filters by the active project, and refreshes quota", async () => {
    const user = userEvent.setup();
    const gateway = {
      listDocuments: vi.fn<WorkspaceGateway["listDocuments"]>().mockResolvedValue({ documents: [{ file_id: "file-1", filename: "guide.pdf", size_bytes: 1024, file_version: 1, content_hash: "hash", allowed_roles: ["employee"], updated_at: "2026-12-11T00:00:00Z" }], storage_used_bytes: 1024, storage_limit_bytes: 4096 }),
      getQuota: vi.fn<WorkspaceGateway["getQuota"]>().mockResolvedValue({ tenant_id: "tenant-1", storage_used_bytes: 0, storage_limit_bytes: 4096 }),
      deleteDocument: vi.fn<WorkspaceGateway["deleteDocument"]>().mockResolvedValue({ deleted: true }),
    } as unknown as WorkspaceGateway;
    render(<StoragePanel gateway={gateway} projectId="project-1" role="owner" tenantId="tenant-1" />);

    await user.click(await screen.findByRole("button", { name: "Delete guide.pdf" }));
    await user.click(screen.getByRole("button", { name: "Delete document" }));

    expect(gateway.deleteDocument).toHaveBeenCalledWith("tenant-1", "file-1");
    await waitFor(() => expect(gateway.listDocuments).toHaveBeenCalledTimes(2));
    expect(gateway.listDocuments).toHaveBeenNthCalledWith(1, "tenant-1", { limit: 50, offset: 0, project_id: "project-1" });
    expect(gateway.getQuota).toHaveBeenCalledWith("tenant-1");
  });
});
