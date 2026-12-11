import { describe, expect, it, vi } from "vitest";
import { createAuthStorage } from "./authStorage";
import { DocSearchApiClient } from "./apiClient";

describe("Migration 004 methods", () => {
  it("sends lowercase member roles through Bearer-authenticated member routes", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ email: "team@example.test", role: "employee", user_id: null }), { status: 201 }));
    const storage = createAuthStorage(sessionStorage); storage.setToken("session");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_external", authStorage: storage, fetchImpl });
    await client.inviteMember("t-1", "team@example.test", "employee");
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8000/v1/tenants/t-1/members");
    expect(JSON.parse(String(init?.body))).toEqual({ email: "team@example.test", role: "employee" });
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer session");
    expect(new Headers(init?.headers).get("X-Api-Key")).toBeNull();
  });

  it("loads and patches project settings on the 0..1 threshold scale", async () => {
    const setting = { system_prompt: "Use sources", answer_language: "Thai", top_k: 8, threshold: 0.3, memory_enabled: true, memory_turns: 4 };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(setting), { status: 200 }));
    const storage = createAuthStorage(sessionStorage); storage.setToken("session");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", authStorage: storage, fetchImpl });
    await client.patchProjectSettings("t-1", "p-1", { threshold: 0.3 });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8000/v1/tenants/t-1/projects/p-1/settings");
    expect(JSON.parse(String(init?.body))).toEqual({ threshold: 0.3 });
    await expect(client.query({ tenant_id: "t-1", question: "q", threshold: 65 })).rejects.toMatchObject({ code: "INVALID_THRESHOLD" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("uses the external API key only for MCP tools", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ tools: [] }), { status: 200 }));
    const storage = createAuthStorage(sessionStorage); storage.setToken("session");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_external", authStorage: storage, fetchImpl });
    await client.listMcpTools("t-1");
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8000/mcp/tools?tenant_id=t-1");
    expect(new Headers(init?.headers).get("X-Api-Key")).toBe("dg_live_external");
    expect(new Headers(init?.headers).get("Authorization")).toBeNull();
  });
});
