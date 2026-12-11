import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QuotaWidget } from "./QuotaWidget";

describe("QuotaWidget", () => {
  it("shows Cloud query and GB usage with Upgrade and no Point balance", () => {
    render(
      <QuotaWidget
        onUpgrade={vi.fn()}
        quota={{
          tenant_id: "tenant-1",
          plan_type: "cloud",
          queries_used_monthly: 125,
          query_limit_monthly: 1000,
          storage_used_bytes: 2_684_354_560,
          storage_limit_bytes: 53_687_091_200,
        }}
      />,
    );

    expect(screen.getByText(/cloud plan/i)).toBeInTheDocument();
    expect(screen.getByText(/125\s*\/\s*1,000 queries/i)).toBeInTheDocument();
    expect(screen.getByText(/2\.50 GB\s*\/\s*50\.00 GB/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /upgrade/i })).toBeInTheDocument();
    expect(screen.queryByText(/point/i)).not.toBeInTheDocument();
  });

  it("shows unlimited queries and no Upgrade action for on-premise", () => {
    render(
      <QuotaWidget
        onUpgrade={vi.fn()}
        quota={{ tenant_id: "tenant-2", plan_type: "on_premise", storage_used_bytes: 0, storage_limit_bytes: 0 }}
      />,
    );

    expect(screen.getByText(/on-premise/i)).toBeInTheDocument();
    expect(screen.getByText(/unlimited queries/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /upgrade/i })).not.toBeInTheDocument();
  });

  it("accepts the plan labels returned by the current Engineer 2 quota adapter", () => {
    const { rerender } = render(<QuotaWidget quota={{ tenant_id: "tenant-4", plan_type: "cloud_saas", queries_used_monthly: 9, query_limit_monthly: 20, storage_used_bytes: 1, storage_limit_bytes: 10 }} />);
    expect(screen.getByText(/cloud plan/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /upgrade/i })).toBeInTheDocument();

    rerender(<QuotaWidget quota={{ tenant_id: "tenant-5", plan_type: "on_prem_dgx", storage_used_bytes: 1, storage_limit_bytes: 10 }} />);
    expect(screen.getByText(/on-premise/i)).toBeInTheDocument();
    expect(screen.getByText(/unlimited queries/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /upgrade/i })).not.toBeInTheDocument();
  });

  it("prefers the live storage GB counters supplied by the release backend", () => {
    render(<QuotaWidget quota={{ tenant_id: "tenant-6", plan_type: "cloud_saas", queries_used_monthly: 14, query_limit_monthly: 50, storage_used_bytes: 1, storage_limit_bytes: 1, storage_used_gb: 1.25, storage_limit_gb: 10 }} />);
    expect(screen.getByText(/1\.25 GB\s*\/\s*10\.00 GB/i)).toBeInTheDocument();
  });

  it("does not guess a plan when the backend omits plan metadata", () => {
    render(<QuotaWidget quota={{ tenant_id: "tenant-3", storage_used_bytes: 10, storage_limit_bytes: 100 }} />);

    expect(screen.getByText(/plan information unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/query usage unavailable/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /upgrade/i })).not.toBeInTheDocument();
  });
});
