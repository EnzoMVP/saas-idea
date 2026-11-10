import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { PAYMENT_STATUS_LABELS, STORE_STATUS_LABELS } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <div className="text-sm text-muted-foreground">{description}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "primary";
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-xl border bg-card p-4",
        tone === "primary" && "border-primary/30 bg-primary/5",
      )}
    >
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{label}</span>
        {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
      </div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      {hint ? (
        <div className="text-xs text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  children,
  className,
  id,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function StoreStatusBadge({
  status,
  closedAt,
}: {
  status: "active" | "suspended";
  /** Conta encerrada pela vendedora: aparece como "Encerrada", acima de ativa/suspensa. */
  closedAt?: Date | null;
}) {
  const shown: keyof typeof STORE_STATUS_LABELS = closedAt ? "closed" : status;
  return (
    <Badge
      variant={shown === "active" ? "secondary" : "destructive"}
      className={cn(
        shown === "active" && "bg-emerald-100 text-emerald-800",
        shown === "closed" && "bg-muted text-muted-foreground",
      )}
    >
      {STORE_STATUS_LABELS[shown]}
    </Badge>
  );
}

const PAYMENT_TONE: Record<keyof typeof PAYMENT_STATUS_LABELS, string> = {
  pending: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
  refunded: "bg-violet-100 text-violet-800",
};

export function PaymentStatusBadge({
  status,
}: {
  status: keyof typeof PAYMENT_STATUS_LABELS;
}) {
  return (
    <Badge variant="secondary" className={PAYMENT_TONE[status]}>
      {PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
