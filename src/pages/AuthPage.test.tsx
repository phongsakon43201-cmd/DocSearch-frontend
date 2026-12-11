import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";

describe("AuthPage", () => {
  it("submits the email and password through the login interface", async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<AuthPage onLogin={onLogin} onSignup={vi.fn()} />);

    await user.type(screen.getByLabelText(/email/i), "owner@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(onLogin).toHaveBeenCalledWith({ email: "owner@example.test", password: "a-long-test-password" });
  });

  it("shows the session-expired message without rendering raw HTML", () => {
    const dangerousMessage = '<img src=x onerror="alert(1)">';
    render(
      <AuthPage
        onLogin={vi.fn()}
        onSignup={vi.fn()}
        sessionExpired
        notice={dangerousMessage}
      />,
    );

    expect(screen.getByText(/เซสชันหมดอายุแล้ว/i)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(dangerousMessage)).toBeInTheDocument();
  });

  it("switches to the signup form", async () => {
    const user = userEvent.setup();
    render(<AuthPage onLogin={vi.fn()} onSignup={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("heading", { name: /create your account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
  });

  it("submits signup only when both password fields match", async () => {
    const user = userEvent.setup();
    const onSignup = vi.fn().mockResolvedValue(undefined);
    render(<AuthPage onLogin={vi.fn()} onSignup={onSignup} />);
    await user.click(screen.getByRole("button", { name: /^create account$/i }));
    await user.type(screen.getByLabelText(/email address/i), "new@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "a-long-test-password");
    await user.type(screen.getByLabelText(/confirm password/i), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: /^create account$/i }));

    expect(onSignup).toHaveBeenCalledWith({ email: "new@example.test", password: "a-long-test-password" });
  });
});
