import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthStorage } from "./authStorage";
import { DocSearchApiClient } from "./apiClient";

describe("DocSearch user session client", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("logs in without API-key auth and stores only the returned Bearer token", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "user-token",
          token_type: "bearer",
          user: { user_id: "u-1", email: "owner@example.test" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const authStorage = createAuthStorage(sessionStorage);
    const client = new DocSearchApiClient({ baseUrl: "http://localhost:8000", fetchImpl, authStorage });

    await client.login({ email: "owner@example.test", password: "a-long-test-password" });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(url).toBe("http://localhost:8000/v1/auth/login");
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("X-Api-Key")).toBeNull();
    expect(authStorage.getToken()).toBe("user-token");
  });

  it("uses the Bearer token for Me and clears it after an unauthorized response", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ detail: "INVALID_TOKEN" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const authStorage = createAuthStorage(sessionStorage);
    authStorage.setToken("expired-token");
    const onUnauthorized = vi.fn();
    const client = new DocSearchApiClient({
      baseUrl: "http://localhost:8000",
      fetchImpl,
      authStorage,
      onUnauthorized,
    });

    await expect(client.me()).rejects.toMatchObject({ status: 401, code: "INVALID_TOKEN" });

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(url).toBe("http://localhost:8000/v1/auth/me");
    expect(headers.get("Authorization")).toBe("Bearer expired-token");
    expect(headers.get("X-Api-Key")).toBeNull();
    expect(authStorage.getToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
});
