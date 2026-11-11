"use client";

// Bloco "Seu plano" da tela de Créditos (§5.5): situação da assinatura, próxima cobrança, subir/descer de
// plano, trocar o cartão, cancelar, assinar de novo e o histórico de cobranças. Quem cobra todo mês é o
// Mercado Pago; subir de plano paga agora só a diferença proporcional, com o cartão confirmado de novo.
import { cn } from "cn";
import { CalendarClock, CreditCard, Receipt } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CardBrick } from "@/components/billing/card-brick";
import { Button } from "@/components/ui/button";
import type { PlanPackView, PlanView } from "@/lib/billing/subscription";
import {
  cancelPlanAction,
  changePlanAction,
  resubscribeAction,
  updateCardAction,
} from "../plan-actions";

const STATUS: Record<PlanView["state"], { label: string; tone: string }> = {
  active: {
    label: "Ativo",
    tone: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  },
  processing: {
    label: "Confirmando pagamento",
    tone: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  },
  past_due: {
    label: "Cobrança recusada",
    tone: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
  },
  cancelled: { label: "Cancelado", tone: "bg-muted text-muted-foreground" },
  none: { label: "Sem plano", tone: "bg-muted text-muted-foreground" },
};

const HISTORY_TONE: Record<PlanView["history"][number]["status"], string> = {
  approved: "text-emerald-700 dark:text-emerald-300",
  pending: "text-amber-700 dark:text-amber-300",
  rejected: "text-rose-700 dark:text-rose-300",
  cancelled: "text-muted-foreground",
  refunded: "text-muted-foreground",
};
const HISTORY_LABEL: Record<PlanView["history"][number]["status"], string> = {
  approved: "Pago",
  pending: "Processando",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
};

/** O que está aberto: o cartão para subir/assinar um plano, ou para trocar o cartão. */
type Open =
  | { kind: "upgrade"; pack: PlanPackView }
  | { kind: "subscribe"; pack: PlanPackView }
  | { kind: "card" }
  | null;

export function PlanSection({
  view,
  email,
}: {
  view: PlanView;
  email: string | null;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<Open>(null);
  /** Botão tocado uma vez esperando a confirmação (cancelar, descer de plano). */
  const [confirming, setConfirming] = useState<string | null>(null);

  const act = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      setConfirming(null);
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  const twoStep = (
    key: string,
    fn: () => Promise<{ ok: boolean; message: string }>,
  ) => (confirming === key ? act(fn) : setConfirming(key));

  const live =
    view.state === "active" ||
    view.state === "past_due" ||
    view.state === "processing";
  const canChange = view.state === "active" && !view.upgradePending;
  const status = STATUS[view.state];
  const pack = view.pack;

  const statusText = (() => {
    if (view.upgradePending)
      return "A troca de plano está em processamento no Mercado Pago. O plano novo vale assim que ele confirmar.";
    switch (view.state) {
      case "active":
        return view.nextPack
          ? `Na próxima cobrança, em ${view.periodEnd}, seu plano passa para o ${view.nextPack.name}: ${view.nextPack.price} e ${view.nextPack.credits} créditos.`
          : `Próxima cobrança em ${view.periodEnd}${view.card ? ` no cartão ${view.card}` : ""}: entram mais ${pack?.credits ?? ""} créditos. Os que sobrarem continuam com você.`;
      case "processing":
        return "Assinatura feita. Os créditos entram assim que o Mercado Pago confirmar o pagamento.";
      case "past_due":
        return "A última mensalidade foi recusada. O Mercado Pago vai tentar de novo nos próximos dias; troque o cartão para não ficar sem os créditos do mês. Sua loja continua no ar com os créditos que você tem.";
      case "cancelled":
        return view.periodRunning
          ? `Cancelado: nada mais será cobrado e seus créditos continuam no saldo. Se assinar de novo até ${view.periodEnd}, a primeira cobrança só sai nessa data.`
          : "Cancelado: nada mais é cobrado. Seus créditos continuam no saldo; assine de novo quando quiser.";
      case "none":
        return "Você ainda não tem plano. Assine um para receber créditos todo mês: os que sobrarem continuam com você.";
    }
  })();

  return (
    <section
      id="plano"
      aria-labelledby="plano-title"
      className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5"
    >
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="plano-title" className="text-lg font-semibold">
            Seu plano
          </h2>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-medium",
              status.tone,
            )}
            data-testid="plan-status"
          >
            {status.label}
          </span>
        </div>
        {pack && live && (
          <p className="font-medium">
            {pack.name} · {pack.credits} créditos por mês · {pack.price}/mês
          </p>
        )}
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{statusText}</span>
        </p>
      </header>

      {live && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            type="button"
            variant={view.state === "past_due" ? "default" : "outline"}
            className="h-auto min-h-11 whitespace-normal py-2"
            disabled={pending || open?.kind === "card"}
            onClick={() => setOpen({ kind: "card" })}
          >
            <CreditCard className="size-4" aria-hidden />
            {view.card ? `Trocar cartão (${view.card})` : "Trocar cartão"}
          </Button>
          <Button
            type="button"
            variant={confirming === "cancel" ? "destructive" : "ghost"}
            className="h-auto min-h-11 whitespace-normal py-2"
            disabled={pending}
            onClick={() => twoStep("cancel", cancelPlanAction)}
          >
            {confirming === "cancel"
              ? "Confirmar cancelamento"
              : "Cancelar plano"}
          </Button>
        </div>
      )}

      {open?.kind === "card" && view.cardEntry && pack && (
        <CardBrick
          entry={view.cardEntry}
          amountCents={pack.priceCents}
          email={email}
          submitLabel="Salvar cartão"
          note="Nada é cobrado agora: as próximas mensalidades saem neste cartão."
          onCard={updateCardAction}
          onDone={() => setOpen(null)}
          onCancel={() => setOpen(null)}
        />
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">
          {live ? "Trocar de plano" : "Escolha um plano"}
        </h3>
        <ul
          className="grid min-w-0 grid-cols-1 gap-2"
          data-testid="plan-options"
        >
          {view.packs.map((p) => {
            const isCurrent = live && pack?.key === p.key;
            const upgrade = view.upgrades[p.key];
            const isScheduled = view.nextPack?.key === p.key;
            return (
              <li
                key={p.key}
                className={cn(
                  "flex min-w-0 flex-col gap-2 rounded-xl border p-3",
                  isCurrent && "border-primary bg-primary/5",
                )}
                data-pack={p.key}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{p.name}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">
                    {p.price}
                    <span className="text-sm font-normal text-muted-foreground">
                      /mês
                    </span>
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {p.credits} créditos/mês · {p.unitPrice} por produto
                </p>
                {isCurrent ? (
                  view.nextPack ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-auto min-h-11 whitespace-normal py-2"
                      disabled={pending || !canChange}
                      onClick={() => act(() => changePlanAction(p.key))}
                    >
                      Manter este plano
                    </Button>
                  ) : (
                    <span className="rounded-lg bg-primary/10 px-3 py-2 text-center text-sm font-medium text-primary">
                      Seu plano
                    </span>
                  )
                ) : !live ? (
                  <Button
                    type="button"
                    className="h-auto min-h-11 whitespace-normal py-2"
                    disabled={pending || !view.cardEntry}
                    onClick={() => setOpen({ kind: "subscribe", pack: p })}
                  >
                    Assinar {p.name}
                  </Button>
                ) : upgrade ? (
                  <Button
                    type="button"
                    className="h-auto min-h-11 whitespace-normal py-2"
                    disabled={pending || !canChange || !view.cardEntry}
                    onClick={() => setOpen({ kind: "upgrade", pack: p })}
                  >
                    Subir agora · {upgrade.amount} (+{upgrade.credits} créditos)
                  </Button>
                ) : isScheduled ? (
                  <span className="rounded-lg bg-muted px-3 py-2 text-center text-sm">
                    Vale na próxima cobrança
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant={
                      confirming === `down-${p.key}` ? "default" : "outline"
                    }
                    className="h-auto min-h-11 whitespace-normal py-2"
                    disabled={pending || !canChange}
                    onClick={() =>
                      twoStep(`down-${p.key}`, () => changePlanAction(p.key))
                    }
                  >
                    {confirming === `down-${p.key}`
                      ? `Confirmar: ${p.price}/mês a partir de ${view.periodEnd}`
                      : "Mudar na próxima cobrança"}
                  </Button>
                )}

                {open &&
                  open.kind !== "card" &&
                  open.pack.key === p.key &&
                  view.cardEntry && (
                    <CardBrick
                      entry={view.cardEntry}
                      amountCents={
                        open.kind === "upgrade" && upgrade
                          ? upgrade.amountCents
                          : p.priceCents
                      }
                      email={email}
                      submitLabel={
                        open.kind === "upgrade" && upgrade
                          ? `Pagar ${upgrade.amount} e subir para o ${p.name}`
                          : view.periodRunning
                            ? `Assinar ${p.name} (1ª cobrança em ${view.periodEnd})`
                            : `Assinar ${p.name} · ${p.price}/mês`
                      }
                      note={
                        open.kind === "upgrade" && upgrade
                          ? `Agora: ${upgrade.amount} (a diferença pelos dias que faltam) e +${upgrade.credits} créditos na hora. Depois, ${p.price} todo mês na mesma data.`
                          : view.periodRunning
                            ? `Nada é cobrado agora. A partir de ${view.periodEnd}, ${p.price} todo mês no cartão.`
                            : `Hoje ${p.price} e ${p.credits} créditos. Depois, ${p.price} todo mês na mesma data.`
                      }
                      onCard={(card) =>
                        open.kind === "upgrade"
                          ? changePlanAction(p.key, card)
                          : resubscribeAction(p.key, card)
                      }
                      onDone={() => setOpen(null)}
                      onCancel={() => setOpen(null)}
                    />
                  )}
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          Subir de plano vale na hora: você paga só a diferença pelos dias que
          faltam até a próxima cobrança e a diferença de créditos entra já.
          Descer de plano vale a partir da próxima cobrança. Cancele quando
          quiser: os créditos que você tem continuam no saldo.
        </p>
      </div>

      {view.history.length > 0 && (
        <details className="rounded-xl border p-3">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <Receipt className="size-4" aria-hidden />
            Cobranças
          </summary>
          <ul className="mt-2 flex flex-col divide-y">
            {view.history.map((h) => (
              <li
                key={h.id}
                className="flex items-start justify-between gap-3 py-2 text-sm"
              >
                <span className="flex min-w-0 flex-col">
                  <span>{h.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {h.when}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="tabular-nums">{h.amount}</span>
                  <span className={cn("text-xs", HISTORY_TONE[h.status])}>
                    {HISTORY_LABEL[h.status]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
