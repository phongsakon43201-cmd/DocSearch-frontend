import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AuthResponse, ProjectListResponse, ProjectRecord, QuotaResponse } from "../lib/apiClient";
import type { WorkspaceGateway } from "../lib/authGateway";
import { WorkspacePage } from "./WorkspacePage";

const projects: ProjectListResponse = {
  projects: [],
  your_projects: [
    { project_id: "p-1", tenant_id: "t-1", owner_user_id: "u-1", name: "Operations Guide", visibility: "private" },
  ],
  shared_projects: [
    { project_id: "p-2", tenant_id: "t-1", owner_user_id: "u-2", name: "Compliance Library", visibility: "shared" },
  ],
};
const quota: QuotaResponse = {
  tenant_id: "t-1",
  plan_type: "cloud",
  storage_used_bytes: 2_684_354_560,
  storage_limit_bytes: 53_687_091_200,
  queries_used_monthly: 125,
  query_limit_monthly: 1_000,
};

function createGateway(): WorkspaceGateway {
  return {
    signup: vi.fn<WorkspaceGateway["signup"]>().mockResolvedValue({} as AuthResponse),
    login: vi.fn<WorkspaceGateway["login"]>().mockResolvedValue({} as AuthResponse),
    me: vi.fn<WorkspaceGateway["me"]>().mockResolvedValue({
      user_id: "u-1",
      email: "owner@example.test",
      memberships: [{ tenant_id: "t-1", role: "owner" }],
    }),
    logout: vi.fn(),
    setUnauthorizedHandler: vi.fn(),
    getQuota: vi.fn<WorkspaceGateway["getQuota"]>().mockResolvedValue(quota),
    listProjects: vi.fn<WorkspaceGateway["listProjects"]>().mockResolvedValue(projects),
    createProject: vi.fn<WorkspaceGateway["createProject"]>().mockResolvedValue({} as ProjectRecord),
    updateProject: vi.fn<WorkspaceGateway["updateProject"]>().mockResolvedValue({} as ProjectRecord),
    deleteProject: vi.fn<WorkspaceGateway["deleteProject"]>().mockResolvedValue(undefined),
    listDocuments: vi.fn<WorkspaceGateway["listDocuments"]>().mockResolvedValue({ documents: [], storage_used_bytes: 0, storage_limit_bytes: 0 }),
    uploadDocument: vi.fn<WorkspaceGateway["uploadDocument"]>().mockResolvedValue({ status: 201, result: { action: "CREATED", file_id: "f-1" } }),
    deleteDocument: vi.fn<WorkspaceGateway["deleteDocument"]>().mockResolvedValue({ deleted: true }),
    query: vi.fn<WorkspaceGateway["query"]>().mockResolvedValue({ answer: "test", answer_text: "test", abstained: false, parsedA2UI: { valid: true, fallbackUsed: false, data: { answer_text: "test", blocks: [] } }, references: [], raw: {} }),
    getProjectSettings: vi.fn<WorkspaceGateway["getProjectSettings"]>().mockResolvedValue({ system_prompt: "", answer_language: "Thai", top_k: 10, threshold: 0.3, memory_enabled: false, memory_turns: 3 }),
    hasActiveApiKey: vi.fn().mockReturnValue(true),
    setActiveApiKey: vi.fn(),
  } as unknown as WorkspaceGateway;
}

describe("WorkspacePage", () => {
  it("separates owned and shared projects and shows Cloud quota", async () => {
    const gateway = createGateway();
    render(
      <WorkspacePage
        gateway={gateway}
        isMock={false}
        onLogout={vi.fn()}
        user={{ user_id: "u-1", email: "owner@example.test" }}
      />,
    );

    expect(await screen.findByRole("button", { name: /^Operations Guide$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Compliance Library$/ })).toBeInTheDocument();
    expect(screen.getByText(/cloud plan/i)).toBeInTheDocument();
    expect(screen.getByText(/125\s*\/\s*1,000 queries/i)).toBeInTheDocument();
    expect(screen.queryByText(/point/i)).not.toBeInTheDocument();
  });

  it("hides project creation controls from a Manager even when they own a project", async () => {
    const gateway = createGateway();
    vi.mocked(gateway.me).mockResolvedValue({ user_id: "u-1", email: "manager@example.test", memberships: [{ tenant_id: "t-1", role: "manager" }] });
    render(<WorkspacePage gateway={gateway} isMock={false} onLogout={vi.fn()} user={{ user_id: "u-1", email: "manager@example.test" }} />);

    expect(await screen.findByRole("button", { name: /^Operations Guide$/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /new project/i })).not.toBeInTheDocument();
  });

  it("keeps references closed on mobile and opens a dismissible accessible overlay", async () => {
    const user = userEvent.setup();
    const originalMatchMedia = window.matchMedia;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(() => ({
        matches: true,
        media: "(max-width: 767px)",
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
      })),
    });
    try {
      render(<WorkspacePage gateway={createGateway()} isMock={false} onLogout={vi.fn()} user={{ user_id: "u-1", email: "owner@example.test" }} />);
      const openButton = screen.getByRole("button", { name: "Open references" });
      expect(openButton).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("dialog", { name: "References" })).not.toBeInTheDocument();
      await user.click(openButton);
      expect(await screen.findByRole("dialog", { name: "References" })).toHaveAttribute("open", "");
      expect(screen.getByRole("button", { name: "Close references" })).toHaveFocus();
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog", { name: "References" })).not.toBeInTheDocument();
      expect(openButton).toHaveFocus();

      await user.click(openButton);
      const drawer = screen.getByRole("dialog", { name: "References" });
      vi.spyOn(drawer, "getBoundingClientRect").mockReturnValue({ top: 56, left: 100, right: 400, bottom: 800, width: 300, height: 744, x: 100, y: 56, toJSON: () => ({}) } as DOMRect);
      fireEvent.click(drawer, { clientX: 20, clientY: 200 });
      expect(screen.queryByRole("dialog", { name: "References" })).not.toBeInTheDocument();
    } finally {
      if (originalMatchMedia) Object.defineProperty(window, "matchMedia", { configurable: true, value: originalMatchMedia });
      else delete (window as Omit<Window, "matchMedia"> & { matchMedia?: typeof window.matchMedia }).matchMedia;
    }
  });

  it("creates a project and selects it in the workspace", async () => {
    const user = userEvent.setup();
    const gateway = createGateway();
    vi.mocked(gateway.createProject).mockResolvedValue({
      project_id: "p-new",
      tenant_id: "t-1",
      owner_user_id: "u-1",
      name: "New project",
      visibility: "private",
    });
    render(
      <WorkspacePage
        gateway={gateway}
        isMock={false}
        onLogout={vi.fn()}
        user={{ user_id: "u-1", email: "owner@example.test" }}
      />,
    );

    await user.click(await screen.findByRole("button", { name: "Add project" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText(/project name/i), "New project");
    await user.click(within(dialog).getByRole("button", { name: /^create project$/i }));

    await waitFor(() => expect(gateway.createProject).toHaveBeenCalledWith("t-1", {
      name: "New project",
      description: "",
      visibility: "private",
    }));
    expect(await screen.findByRole("heading", { name: /new project/i })).toBeInTheDocument();
  });
});
