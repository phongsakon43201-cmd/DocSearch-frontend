import { describe, expect, it, vi } from "vitest";
import { createAuthStorage } from "./authStorage";
import { apiErrorMessage, DocSearchApiClient, DocSearchApiError } from "./apiClient";

describe("workspace client", () => {
  it("maps backend auth, RBAC, and embedder errors into clear Thai messages", () => {
    expect(apiErrorMessage(new DocSearchApiError(401, "INVALID_TOKEN"))).toContain("เซสชันหมดอายุ");
    expect(apiErrorMessage(new DocSearchApiError(403, "TENANT_ROLE_FORBIDDEN"))).toContain("ไม่มีสิทธิ์");
    expect(apiErrorMessage(new DocSearchApiError(503, "EMBEDDER_UNAVAILABLE"))).toContain("GPU embedder");
  });
  it("loads projects with separate ownership groups using Bearer auth", async () => {
    const result = {
      projects: [],
      your_projects: [{ project_id: "p-1", tenant_id: "t-1", name: "Owned", visibility: "private" }],
      shared_projects: [{ project_id: "p-2", tenant_id: "t-1", name: "Shared", visibility: "shared" }],
    };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const authStorage = createAuthStorage(sessionStorage);
    authStorage.setToken("user-token");
    const client = new DocSearchApiClient({
      baseUrl: "http://localhost:8000",
      apiKey: "dg_live_external-key",
      authStorage,
      fetchImpl,
    });

    await expect(client.listProjects("tenant 1")).resolves.toEqual(result);

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(url).toBe("http://localhost:8000/v1/tenants/tenant%201/projects");
    expect(headers.get("Authorization")).toBe("Bearer user-token");
    expect(headers.get("X-Api-Key")).toBeNull();
  });

  it("loads the raw tenant quota without inventing missing plan data", async () => {
    const result = {
      tenant_id: "t-1",
      storage_used_bytes: 1_000,
      storage_limit_bytes: 4_000,
      transactions: [],
      versions: [],
    };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const authStorage = createAuthStorage(sessionStorage);
    authStorage.setToken("user-token");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", authStorage, fetchImpl });

    await expect(client.getQuota("t-1")).resolves.toEqual(result);

    const [, init] = fetchImpl.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer user-token");
  });
});
