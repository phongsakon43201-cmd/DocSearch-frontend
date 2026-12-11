import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as echarts from "echarts";
import type { EChartsBlock, TableBlock } from "../../lib/a2uiSchema";
import { A2UIRenderer } from "./A2UIRenderer";

vi.mock("echarts", () => ({ init: vi.fn() }));

const table: TableBlock = {
  type: "table",
  columns: ["A", "B", "C", "D", "E"],
  rows: [["one", "two", "three", "four", "five"]],
  fallback_markdown: "A: one",
};

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.removeAttribute("open"); } });
});

describe("A2UIRenderer", () => {
  it("keeps wide tables scrollable, sticks the first column, and opens a native full-screen dialog", async () => {
    const user = userEvent.setup();
    render(<A2UIRenderer blocks={[table]} />);
    const renderedTable = screen.getByRole("table");
    expect(renderedTable.parentElement).toHaveClass("a2ui-table-scroll");
    expect(renderedTable).toHaveClass("has-sticky-first");

    await user.click(screen.getByRole("button", { name: /expand results table/i }));
    const dialog = screen.getByRole("dialog", { name: "Expanded results table" });
    expect(dialog).toBeInTheDocument();
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog).toHaveAttribute("open");
    await user.click(screen.getByRole("button", { name: "Close expanded table" }));
    expect(screen.queryByRole("dialog", { name: "Expanded results table" })).not.toBeInTheDocument();
  });

  it("resizes the chart when ResizeObserver reports a panel size change", async () => {
    let triggerResize: ResizeObserverCallback | undefined;
    const observer = { observe: vi.fn(), disconnect: vi.fn(), unobserve: vi.fn() };
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: ResizeObserverCallback) { triggerResize = callback; }
      observe = observer.observe;
      disconnect = observer.disconnect;
      unobserve = observer.unobserve;
    });
    const chart = { resize: vi.fn(), setOption: vi.fn(), dispose: vi.fn() };
    vi.mocked(echarts.init).mockReturnValue(chart as unknown as ReturnType<typeof echarts.init>);
    const block: EChartsBlock = { type: "echarts", option: { series: [] }, fallback_markdown: "Chart data" };
    const { unmount } = render(<A2UIRenderer blocks={[block]} />);

    await waitFor(() => expect(echarts.init).toHaveBeenCalledOnce());
    expect(observer.observe).toHaveBeenCalledOnce();
    act(() => triggerResize?.([], {} as ResizeObserver));
    expect(chart.resize).toHaveBeenCalledOnce();
    unmount();
    expect(observer.disconnect).toHaveBeenCalledOnce();
    expect(chart.dispose).toHaveBeenCalledOnce();
  });

  it("renders an offline SVG flow and does not interpret Markdown HTML", () => {
    const { container } = render(<A2UIRenderer blocks={[
      { type: "markdown", markdown: "<img src='https://outside.invalid/pixel' onerror='alert(1)'>" },
      { type: "diagram", kind: "flow", nodes: [{ id: "start", label: "Start" }, { id: "end", label: "End" }], edges: [{ from: "start", to: "end", label: "Next" }], fallback_markdown: "Start → End" },
    ]} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "Flow diagram" })).toBeInTheDocument();
    expect(screen.getByText("Next")).toBeInTheDocument();
  });
});
