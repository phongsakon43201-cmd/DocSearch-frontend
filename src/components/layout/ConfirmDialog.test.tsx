import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)} type="button">Open confirmation</button>{open ? <ConfirmDialog confirmLabel="Delete" message="Confirm the deletion." onCancel={() => setOpen(false)} onConfirm={vi.fn()} title="Delete item?" /> : null}</>;
}

describe("ConfirmDialog keyboard behavior", () => {
  it("contains Tab focus, closes with Escape, and restores focus to its opener", async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    const opener = screen.getByRole("button", { name: "Open confirmation" });
    await user.click(opener);
    const close = screen.getByRole("button", { name: "Close dialog" });
    const confirm = screen.getByRole("button", { name: "Delete" });

    expect(close).toHaveFocus();
    confirm.focus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
