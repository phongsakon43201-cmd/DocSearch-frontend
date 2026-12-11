import { describe, expect, it, vi } from "vitest";
import { createAuthStorage } from "./authStorage";
import { DocSearchApiClient, MAX_UPLOAD_BYTES, SUPPORTED_FILE_EXTENSIONS, validateUploadFile } from "./apiClient";

describe("document storage client", () => {
  it.each(SUPPORTED_FILE_EXTENSIONS)("accepts .%s uploads within 20 MiB", (extension) => {
    expect(validateUploadFile({ name: `manual.${extension}`, size: MAX_UPLOAD_BYTES })).toEqual({ valid: true });
  });

  it("rejects files larger than 20 MiB and unsupported extensions", () => {
    expect(validateUploadFile({ name: "large.pdf", size: MAX_UPLOAD_BYTES + 1 }).errorCode).toBe("UPLOAD_TOO_LARGE");
    expect(validateUploadFile({ name: "image.png", size: 1 }).errorCode).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("lists documents with pagination and Bearer auth", async () => {
    const result = { documents: [], storage_used_bytes: 200, storage_limit_bytes: 1000 };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(result), { status: 200 }));
    const storage = createAuthStorage(sessionStorage);
    storage.setToken("session-token");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", apiKey: "dg_live_key", authStorage: storage, fetchImpl });

    await expect(client.listDocuments("t-1", { limit: 25, offset: 50 })).resolves.toEqual(result);

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8000/v1/tenants/t-1/documents?limit=25&offset=50");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer session-token");
    expect(new Headers(init?.headers).get("X-Api-Key")).toBeNull();
  });

  it("adds an optional project filter to the document listing", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ documents: [], storage_used_bytes: 0, storage_limit_bytes: 100 }), { status: 200 }));
    const storage = createAuthStorage(sessionStorage);
    storage.setToken("session-token");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", authStorage: storage, fetchImpl });

    await client.listDocuments("t-1", { limit: 50, offset: 0, project_id: "p-2" });

    expect(fetchImpl.mock.calls[0]?.[0]).toBe("http://localhost:8000/v1/tenants/t-1/documents?limit=50&offset=0&project_id=p-2");
  });

  it("sends project and role fields while keeping the multipart boundary browser-owned", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ action: "SKIP_REEMBED", file_id: "f-1" }), { status: 200 }));
    const storage = createAuthStorage(sessionStorage);
    storage.setToken("session-token");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", authStorage: storage, fetchImpl });
    const file = new File(["hello"], "guide.md", { type: "text/markdown" });

    await expect(client.uploadDocument("t-1", "f-1", file, undefined, { project_id: "p-1", allowed_roles: ["employee", "viewer"] })).resolves.toMatchObject({ status: 200, result: { action: "SKIP_REEMBED" } });

    const [, init] = fetchImpl.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer session-token");
    expect(headers.has("Content-Type")).toBe(false);
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("project_id")).toBe("p-1");
    expect((init?.body as FormData).getAll("allowed_roles")).toEqual(["employee", "viewer"]);
  });

  it("deletes a document through the Bearer-authenticated route", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ deleted: true, refunded_bytes: 100 }), { status: 200 }));
    const storage = createAuthStorage(sessionStorage); storage.setToken("session-token");
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", authStorage: storage, fetchImpl });
    await expect(client.deleteDocument("t-1", "file 1")).resolves.toMatchObject({ deleted: true, refunded_bytes: 100 });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:8000/v1/tenants/t-1/documents/file%201");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer session-token");
  });
});
