import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

describe("App authentication flow", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("signs in, restores the tab session, and logs out without network access in mock mode", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const first = render(<App />);

    await user.type(screen.getByLabelText(/email address/i), "owner@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByRole("heading", { name: /your knowledge workspace/i })).toBeInTheDocument();
    expect(sessionStorage.getItem("docsearch.access_token")).toBe("docsearch-mock-session");
    expect(fetchSpy).not.toHaveBeenCalled();

    first.unmount();
    render(<App />);
    await waitFor(() => expect(screen.getByText("owner@example.test")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
    expect(sessionStorage.getItem("docsearch.access_token")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
