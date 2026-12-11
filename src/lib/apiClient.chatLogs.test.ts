import { describe, expect, it, vi } from "vitest";
import { createAuthStorage } from "./authStorage";
import { DocSearchApiClient } from "./apiClient";

describe("chat log client", () => {
  it("lists project logs, toggles dislike, and deletes only the selected project with Bearer auth", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ chat_logs: [], total: 0, limit: 50, offset: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ chat_id: 123, dislike: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ deleted_count: 4 }), { status: 200 }));
    const storage = createAuthStorage(sessionStorage); storage.setToken("user-token");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_external", authStorage: storage, fetchImpl });

    await client.listChatLogs("t-1", { limit: 50, offset: 0, project_id: "p-1" });
    await client.setChatLogDislike("t-1", 123, true);
    await client.deleteChatLogs("t-1", "p-1");

    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      "http://localhost:8000/v1/tenants/t-1/chat-logs?limit=50&offset=0&project_id=p-1",
      "http://localhost:8000/v1/tenants/t-1/chat-logs/123/dislike",
      "http://localhost:8000/v1/tenants/t-1/chat-logs?project_id=p-1",
    ]);
    expect(JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body))).toEqual({ dislike: true });
    for (const [, init] of fetchImpl.mock.calls) {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer user-token");
      expect(headers.get("X-Api-Key")).toBeNull();
    }
  });
});
