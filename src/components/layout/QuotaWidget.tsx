import { ArrowUpRight, Database, Gauge, Infinity } from "lucide-react";
import type { QuotaResponse } from "../../lib/apiClient";

interface QuotaWidgetProps {
  quota: QuotaResponse | null;
  onUpgrade?: () => void;
}

const GIB = 1024 ** 3;

function formatGb(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return "—";
  return `${(bytes / GIB).toFixed(2)} GB`;
}

function formatQuotaGb(gb: number | undefined, bytes: number | undefined): string {
  if (gb !== undefined && Number.isFinite(gb)) return `${gb.toFixed(2)} GB`;
  return formatGb(bytes);
}

function formatCount(value?: number): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US").format(value);
}

function percent(used?: number, limit?: number): number {
  if (!used || !limit || limit <= 0) return 0;
  return Math.min(100, Math.max(0, (used / limit) * 100));
}

export function QuotaWidget({ quota, onUpgrade }: QuotaWidgetProps) {
  const plan = quota?.plan_type;
  const isCloud = plan === "cloud" || plan === "cloud_saas";
  const isOnPremise = plan === "on_premise" || plan === "on_prem_dgx";
  const storageUsed = quota?.storage_used_bytes;
  const storageLimit = quota?.storage_limit_bytes;

  return (
    <section aria-label="Enterprise quota" className="quota-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-blue-50 text-blue-700"><Gauge size={16} /></span>
          <div>
            <h2 className="text-xs font-semibold text-slate-900">Enterprise quota</h2>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {isCloud ? "Cloud plan" : isOnPremise ? "On-premise" : "Plan information unavailable"}
            </p>
          </div>
        </div>
        {isCloud ? (
          <button className="quota-upgrade" onClick={onUpgrade} type="button">
            Upgrade <ArrowUpRight aria-hidden="true" size={12} />
          </button>
        ) : null}
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
              {isOnPremise ? <Infinity size={13} /> : <Gauge size={13} />}
              Queries
            </span>
            {isOnPremise ? (
              <span className="text-[11px] font-semibold text-emerald-700">Unlimited queries</span>
            ) : isCloud ? (
              <span className="tabular-nums text-[11px] font-semibold text-slate-800">
                {quota?.queries_used_monthly === undefined ? "Query usage unavailable" : `${formatCount(quota.queries_used_monthly)} / ${quota.query_limit_monthly == null ? "No limit" : formatCount(quota.query_limit_monthly)} queries`}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-slate-500">Query usage unavailable</span>
            )}
          </div>
          {isCloud && quota?.query_limit_monthly != null && quota.query_limit_monthly > 0 ? (
            <progress aria-label="Monthly query usage" className="quota-track quota-fill" max={100} value={percent(quota.queries_used_monthly, quota.query_limit_monthly)} />
          ) : null}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600"><Database size={13} />Storage</span>
            <span className="tabular-nums text-[11px] font-semibold text-slate-800">
              {formatQuotaGb(quota?.storage_used_gb, storageUsed)} / {(quota?.storage_limit_gb ?? storageLimit) === undefined || (quota?.storage_limit_gb ?? storageLimit) === 0 ? "Limit unavailable" : formatQuotaGb(quota?.storage_limit_gb, storageLimit)}
            </span>
          </div>
          {(quota?.storage_limit_gb ?? storageLimit ?? 0) > 0 ? (
            <progress aria-label="Storage usage" className="quota-track quota-fill-teal" max={100} value={percent(quota?.storage_used_gb !== undefined ? quota.storage_used_gb * GIB : storageUsed, quota?.storage_limit_gb !== undefined ? quota.storage_limit_gb * GIB : storageLimit)} />
          ) : null}
        </div>
      </div>
    </section>
  );
}
