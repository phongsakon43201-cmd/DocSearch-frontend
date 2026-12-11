import { beforeEach, describe, expect, it } from "vitest";
import { createAuthStorage } from "./authStorage";

describe("auth storage", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("keeps the Bearer token in tab-scoped session storage", () => {
    const auth = createAuthStorage(sessionStorage);

    auth.setToken("session-token");

    expect(auth.getToken()).toBe("session-token");
    expect(sessionStorage.getItem("docsearch.access_token")).toBe("session-token");
    expect(localStorage.length).toBe(0);
  });

  it("clears the stored token when the session ends", () => {
    const auth = createAuthStorage(sessionStorage);
    auth.setToken("session-token");
    sessionStorage.setItem("workspace.preference", "compact");

    auth.clear();

    expect(auth.getToken()).toBeNull();
    expect(sessionStorage.getItem("workspace.preference")).toBe("compact");
  });
});
