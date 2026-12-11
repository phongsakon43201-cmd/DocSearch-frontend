import { describe, expect, it, vi } from "vitest";
import { DocSearchApiClient } from "./apiClient";
import { createAuthStorage } from "./authStorage";

describe("query contract", () => {
  it("sends project settings and stops parsing A2UI when the backend abstains", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      answer: "ไม่พบข้อมูลในเอกสาร",
      abstained: true,
      top_score: 0.02,
      threshold: 0.3,
      sources: [{ source: "untrusted.pdf" }],
      a2ui_blocks: [{ type: "table", columns: ["x"], rows: [], fallback_markdown: "No rows" }],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_query-key", fetchImpl });

    const result = await client.query({ tenant_id: "t-1", question: "query", project_id: "p-1", limit: 8, threshold: 0.3, answer_language: "th", memory_enabled: true, memory_turns: 3 });

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8000/v1/query");
    expect(JSON.parse(String(init?.body))).toMatchObject({ project_id: "p-1", limit: 8, threshold: 0.3, answer_language: "th", memory_enabled: true, memory_turns: 3 });
    expect(new Headers(init?.headers).get("X-Api-Key")).toBe("dg_live_query-key");
    expect(result.abstained).toBe(true);
    expect(result.top_score).toBe(0.02);
    expect(result.references).toEqual([]);
    expect(result.parsedA2UI.data.blocks).toEqual([]);
  });

  it("sends both the query API key and user Bearer token for project-scoped queries", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ answer: "Answer", abstained: false, top_score: 0.8, threshold: 0.3, a2ui_blocks: [] }), { status: 200 }));
    const authStorage = createAuthStorage(sessionStorage);
    authStorage.setToken("user-session");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_query", authStorage, fetchImpl });
    await client.query({ tenant_id: "t-1", project_id: "p-1", question: "q" });
    const headers = new Headers(fetchImpl.mock.calls[0]?.[1]?.headers);
    expect(headers.get("X-Api-Key")).toBe("dg_live_query");
    expect(headers.get("Authorization")).toBe("Bearer user-session");
  });

  it("gates low-confidence answers and suppresses citations and A2UI blocks", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ answer: "Backend answer", abstained: false, top_score: 0.29, confidence_score: 0.29, threshold: 0.3, citations: [{ source: "policy.pdf" }], blocks: [{ type: "markdown", markdown: "Backend answer" }, { type: "card", title: "Summary", fields: [], fallback_markdown: "Summary" }] }), { status: 200 }));
    const result = await new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_key", fetchImpl }).query({ tenant_id: "t-1", question: "q" });
    expect(result.abstained).toBe(true);
    expect(result.references).toEqual([]);
    expect(result.parsedA2UI.data.blocks).toEqual([]);
  });

  it("normalizes E1 blocks and uses confidence_score when present", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ answer_text: "Answer", abstained: false, confidence_score: 0.8, threshold: 0.3, citations: [{ source: "policy.pdf", page_number: 2 }], blocks: [{ type: "markdown", markdown: "Answer" }, { type: "card", title: "Policy", fields: [{ label: "Status", value: "Active" }], fallback_markdown: "Status: Active" }] }), { status: 200 }));
    const result = await new DocSearchApiClient({ baseUrl: "http://localhost:8080", apiKey: "dg_live_key", fetchImpl }).ask({ question: "q", groups: ["all", "hr"], top_k: 5 });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8080/ask");
    expect(JSON.parse(String(init?.body))).toEqual({ question: "q", groups: ["all", "hr"], top_k: 5 });
    expect(new Headers(init?.headers).has("X-Api-Key")).toBe(false);
    expect(result.parsedA2UI.data.blocks.map((block) => block.type)).toEqual(["markdown", "card"]);
    expect(result.references).toEqual([{ source: "policy.pdf", page_number: 2 }]);
  });

  it("preserves the backend top_score field without manufacturing confidence_score", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ answer: "Backend answer", abstained: false, top_score: 0.02, sources: [] }), { status: 200 }));
    const result = await new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_key", fetchImpl }).query({ tenant_id: "t-1", question: "q" });
    expect(result.top_score).toBe(0.02);
    expect("confidence_score" in result).toBe(false);
  });

  it("forwards AbortSignal and exposes Retry-After on rate limits", async () => {
    const signal = new AbortController().signal;
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ detail: "RATE_LIMIT_EXCEEDED" }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "7" } }));
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_key", fetchImpl });
    await expect(client.query({ tenant_id: "t-1", question: "q" }, signal)).rejects.toMatchObject({ status: 429, code: "RATE_LIMIT_EXCEEDED", rateLimit: { retryAfter: 7 } });
    expect(fetchImpl.mock.calls[0]?.[1]?.signal).toBe(signal);
  });
});
