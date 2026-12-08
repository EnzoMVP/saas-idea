// Convites de mês grátis (§5.4.4, §9): criar um link por vendedora e acompanhar quem montou a loja, quem está no
// mês grátis, quantos pedidos recebeu e quem assinou.
import {
  TRIAL_CREDITS,
  TRIAL_DAYS,
  TRIAL_INVITE_DAYS,
  TRIAL_INVITE_STATUS_LABELS,
  type TrialInviteStatus,
} from "@capaki/domain";
import { type AdminTrialInvite, listTrialInvites } from "@capaki/orders";
import { BadgeCheck, Gift, Hammer, Send } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InviteForm } from "@/components/admin/invite-form";
import { InviteLinkActions } from "@/components/admin/invite-link-actions";
import {
  EmptyState,
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatInt } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { APP_URL } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { revokeInviteAction } from "./actions";

export const metadata: Metadata = { title: "Convites" };

const TONE: Record<TrialInviteStatus, string> = {
  sent: "bg-muted text-foreground",
  setting_up: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100",
  trial: "bg-primary/15 text-primary",
  subscribed:
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  ended: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  expired: "bg-muted text-muted-foreground",
  revoked: "bg-muted text-muted-foreground",
};

function progress(r: AdminTrialInvite): string {
  switch (r.status) {
    case "sent":
      return `Ainda não abriu o link · vale até ${formatDateTime(r.expiresAt)}`;
    case "setting_up":
      return r.store
        ? `Montando: ${r.store.stepsDone}/8 etapas${r.store.hasProduct ? "" : ", sem produto"} · prazo ${formatDateTime(r.expiresAt)}`
        : `Criou a conta, ainda sem loja · prazo ${formatDateTime(r.expiresAt)}`;
    case "trial":
      return `${r.daysLeft === 1 ? "Falta 1 dia" : `Faltam ${r.daysLeft} dias`} · até ${formatDateTime(r.endsAt)}`;
    case "ended":
      return `Acabou em ${formatDateTime(r.endsAt)}`;
    case "subscribed":
      return "Virou assinante";
    case "expired":
      return r.store
        ? `Parou em ${r.store.stepsDone}/8 etapas`
        : r.claimedAt
          ? "Criou a conta e não montou a loja"
          : "Ninguém usou o link";
    case "revoked":
      return "Cancelado por você";
  }
}

export default async function AdminInvitesPage() {
  await assertAdmin();
  const rows = await listTrialInvites();
  const count = (s: TrialInviteStatus) =>
    rows.filter((r) => r.status === s).length;
  const started = rows.filter((r) => r.startedAt).length;
  const subscribed = count("subscribed");

  return (
    <>
      <PageHeader
        title="Convites de mês grátis"
        description={`Um link por vendedora, de uso único. Ela monta a loja sem cartão; os ${TRIAL_DAYS} dias e os ${TRIAL_CREDITS} créditos começam quando a loja fica pronta (produto + fim do tutorial ou etapa “Loja no ar”), em até ${TRIAL_INVITE_DAYS} dias. Depois, sem plano, os pedidos novos ficam em espera.`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Enviados, sem uso"
          value={formatInt(count("sent"))}
          icon={Send}
        />
        <StatCard
          label="Montando a loja"
          value={formatInt(count("setting_up"))}
          icon={Hammer}
        />
        <StatCard
          label="No mês grátis"
          value={formatInt(count("trial"))}
          icon={Gift}
          tone="primary"
        />
        <StatCard
          label="Assinaram"
          value={formatInt(subscribed)}
          hint={
            started > 0
              ? `${Math.round((subscribed / started) * 100)}% de quem começou o mês grátis`
              : undefined
          }
          icon={BadgeCheck}
        />
      </div>

      <SectionCard
        title="Novo convite"
        description="Crie um para cada pessoa com quem você conversou e mande o link só para ela."
      >
        <InviteForm />
      </SectionCard>

      <SectionCard title="Convites" description="Os mais recentes primeiro.">
        {rows.length === 0 ? (
          <EmptyState>Nenhum convite ainda.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {rows.map((r) => {
              const open = r.status === "sent" || r.status === "setting_up";
              return (
                <li
                  key={r.id}
                  className="grid gap-2 rounded-xl border p-3 sm:p-4"
                  data-testid="invite-row"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{r.name}</p>
                    <Badge className={cn("border-0", TONE[r.status])}>
                      {TRIAL_INVITE_STATUS_LABELS[r.status]}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{progress(r)}</p>
                  {r.store || r.email ? (
                    <p className="text-sm">
                      {r.store ? (
                        <Link
                          href={`/admin/lojas/${r.store.id}`}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {r.store.name}
                        </Link>
                      ) : null}
                      {r.store && r.email ? " · " : null}
                      {r.email ? (
                        <span className="text-muted-foreground">{r.email}</span>
                      ) : null}
                      {r.store ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {formatInt(r.orders)}{" "}
                          {r.orders === 1 ? "pedido" : "pedidos"}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  {open ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {r.status === "sent" ? (
                        <InviteLinkActions
                          link={`${APP_URL}/convite/${r.token}`}
                        />
                      ) : null}
                      <form action={revokeInviteAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button
                          type="submit"
                          className="h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          Cancelar convite
                        </button>
                      </form>
                    </div>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Criado em {formatDateTime(r.createdAt)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
