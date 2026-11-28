// Plano e uso do plano de uma loja no admin (spec §9).
import type { SubscriptionStatus } from "@capaki/domain";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import {
  type StorePlan,
  SUBSCRIPTION_STATUS_LABEL,
} from "@/lib/admin/subscriptions";

const STATUS_TONE: Record<SubscriptionStatus, string> = {
  pending: "bg-muted text-muted-foreground",
  authorized: "bg-sky-100 text-sky-800",
  active: "bg-emerald-100 text-emerald-800",
  past_due: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

export function PlanStatusBadge({ status }: { status: SubscriptionStatus }) {
  return (
    <Badge variant="secondary" className={STATUS_TONE[status]}>
      {SUBSCRIPTION_STATUS_LABEL[status]}
    </Badge>
  );
}

/** "Popular · Em dia". Sem assinatura: traço. */
export function PlanSummary({ plan }: { plan: StorePlan | undefined }) {
  if (!plan) return <span className="text-muted-foreground">Sem plano</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="font-medium">{plan.planName}</span>
      <PlanStatusBadge status={plan.status} />
    </span>
  );
}

/** Uso do plano nos últimos 30 dias: barra + "52/80 (65%)" e o alerta (perto do limite / pouco uso). */
export function PlanUsageMeter({
  plan,
  compact = false,
}: {
  plan: StorePlan | undefined;
  compact?: boolean;
}) {
  if (!plan || plan.planCredits === 0 || plan.status === "cancelled")
    return <span className="text-muted-foreground">—</span>;
  const pct = Math.round(plan.usage.ratio * 100);
  const high = plan.usage.level === "high";
  const low = plan.lowUsageAlert;
  return (
    <div className={cn("grid gap-1", compact ? "min-w-28" : "min-w-36")}>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div
          className={cn(
            "h-full rounded-full",
            high ? "bg-amber-500" : low ? "bg-red-400" : "bg-emerald-500",
          )}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">
        <span className="sr-only">Uso do plano nos últimos 30 dias: </span>
        {plan.consumed}/{plan.planCredits} ({pct}%)
        {high && (
          <span className="ml-1 font-medium text-amber-700">
            · perto do limite
          </span>
        )}
        {low && (
          <span className="ml-1 font-medium text-red-700">· pouco uso</span>
        )}
      </span>
    </div>
  );
}
