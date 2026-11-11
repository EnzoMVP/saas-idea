"use client";

// Bloco "Seu plano" da tela de Créditos (§5.5): plano mensal, próxima cobrança, trocar de plano,
// cancelar/reativar e o cartão. Cobranças feitas na hora pedem uma segunda confirmação no próprio botão.
import { cn } from "cn";
import { CalendarClock, CreditCard } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AutoRenewView, PlanPackView } from "@/lib/credits/auto-renew";
import {
  type AutoRenewActionResult,
  cancelPlanAction,
  changePlanAction,
  removeAutoRenewCardAction,
  resumePlanAction,
} from "../auto-renew-actions";
import { AutoRenewCardForm } from "./auto-renew-card-form";

const STATUS: Record<AutoRenewView["state"], { label: string; tone: string }> =
  {
    active: {
      label: "Ativo",
      tone: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
    },
    needs_card: {
      label: "Falta o cartão",
      tone: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    },
    cancelled: {
      label: "Cancelado",
      tone: "bg-muted text-muted-foreground",
    },
    failed: {
      label: "Cobrança recusada",
      tone: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
    },
    none: { label: "Sem plano", tone: "bg-muted text-muted-foreground" },
  };

export function AutoRenewSection({ view }: { view: AutoRenewView }) {
  const [pending, start] = useTransition();
  const [editingCard, setEditingCard] = useState(false);
  /** Botão que já foi tocado uma vez e espera a confirmação (cobrança ou cancelamento). */
  const [confirming, setConfirming] = useState<string | null>(null);

  const act = (fn: () => Promise<AutoRenewActionResult>) =>
    start(async () => {
      setConfirming(null);
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  const twoStep = (key: string, fn: () => Promise<AutoRenewActionResult>) =>
    confirming === key ? act(fn) : setConfirming(key);

  const active = view.state === "active" || view.state === "needs_card";
  /** O mês pago ainda corre e o plano está ativo: trocar para um menor fica para o vencimento. */
  const running = active && view.periodRunning;
  const busy = pending || view.chargeInProgress !== null;
  const status = STATUS[view.state];

  const statusText = view.chargeInProgress
    ? `Pagamento do plano ${view.chargeInProgress.pack.name} em processamento no Mercado Pago. Os créditos entram assim que ele confirmar.`
    : view.state === "active"
      ? `Próxima cobrança em ${view.periodEnd}${view.card ? ` no cartão ${view.card}` : ""}: entram mais ${view.pack.credits} créditos. Os que sobrarem continuam com você.`
      : view.state === "needs_card"
        ? `Cadastre um cartão para a mensalidade de ${view.periodEnd}. Sem cartão, nada é cobrado e o plano para.`
        : view.state === "cancelled"
          ? view.periodRunning
            ? `Cancelado: nada mais será cobrado. Se mudar de ideia até ${view.periodEnd}, é só reativar (sem pagar nada agora).`
            : "Cancelado: nada mais é cobrado. Seus créditos continuam no saldo e você reativa quando quiser."
          : view.state === "failed"
            ? "A mensalidade foi recusada e o plano parou. Sua loja continua no ar com os créditos que você tem. Confira o cartão e reative."
            : "Você ainda não tem plano. Assine um para receber créditos todo mês.";

  const resumeLabel = view.periodRunning
    ? "Reativar plano"
    : `Reativar e pagar ${view.pack.price} agora`;

  return (
    <section
      id="plano"
      className="flex scroll-mt-24 flex-col gap-4 rounded-xl border bg-card p-4"
      aria-labelledby="plan-title"
      data-testid="plan-section"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CalendarClock className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="plan-title" className="text-lg font-semibold">
              Seu plano
            </h2>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                status.tone,
              )}
              data-testid="plan-status"
            >
              {status.label}
            </span>
          </div>
          {view.state !== "none" && (
            <p className="text-base font-medium">
              {view.pack.name} · {view.pack.credits.toLocaleString("pt-BR")}{" "}
              créditos por mês ·{" "}
              <span className="tabular-nums">{view.pack.price}/mês</span>
            </p>
          )}
          <p className="text-sm text-muted-foreground">{statusText}</p>
        </div>
      </div>

      {view.state === "active" || view.state === "needs_card" ? (
        <Button
          type="button"
          variant={confirming === "cancel" ? "destructive" : "outline"}
          size="lg"
          className="h-11 self-start"
          disabled={busy}
          onClick={() => twoStep("cancel", cancelPlanAction)}
          onBlur={() => confirming === "cancel" && setConfirming(null)}
        >
          {confirming === "cancel"
            ? "Confirmar cancelamento"
            : "Cancelar plano"}
        </Button>
      ) : view.state === "cancelled" || view.state === "failed" ? (
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          disabled={busy || !view.card}
          onClick={() =>
            view.periodRunning
              ? act(resumePlanAction)
              : twoStep("resume", resumePlanAction)
          }
        >
          {confirming === "resume"
            ? `Confirmar cobrança de ${view.pack.price}`
            : resumeLabel}
        </Button>
      ) : null}

      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">
          {view.state === "none" ? "Escolha o plano" : "Trocar de plano"}
        </legend>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {view.packs.map((p) => (
            <PlanOption
              key={p.key}
              pack={p}
              current={view.state !== "none" && p.key === view.pack.key}
              action={planAction(p, view, running)}
              confirming={confirming === p.key}
              chargeVerb={running ? "Mudar agora" : "Assinar"}
              disabled={busy || !view.card}
              onPress={() => twoStepPlan(p)}
            />
          ))}
        </ul>
        {!view.card && view.state !== "needs_card" ? (
          <p className="text-xs text-muted-foreground">
            Cadastre o cartão abaixo para assinar ou trocar de plano.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Plano maior: cobra o novo valor hoje, os créditos dele entram na
            hora e o mês recomeça. Plano menor: vale a partir do próximo
            vencimento.
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Cartão</span>
        {view.card && !editingCard ? (
          <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3 sm:flex-row sm:items-center">
            <span className="flex flex-1 items-center gap-2 text-sm">
              <CreditCard className="size-4" aria-hidden /> {view.card}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-11 flex-1"
                disabled={pending || view.cardEntry === null}
                onClick={() => setEditingCard(true)}
              >
                Trocar
              </Button>
              {!active && (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  className="h-11 flex-1"
                  disabled={pending}
                  onClick={() => act(removeAutoRenewCardAction)}
                >
                  Remover
                </Button>
              )}
            </div>
          </div>
        ) : view.cardEntry ? (
          <AutoRenewCardForm
            entry={view.cardEntry}
            onDone={() => setEditingCard(false)}
            onCancel={view.card ? () => setEditingCard(false) : undefined}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Cadastro de cartão indisponível no momento.
          </p>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        A mensalidade é cobrada no cartão, todo mês na mesma data, e você recebe
        um aviso no painel, por e-mail e notificação 3 dias antes. Cancele
        quando quiser: os créditos que sobraram continuam com você e a loja
        segue no ar. Os dados do cartão ficam no Mercado Pago; guardamos só o
        final.
        {view.last
          ? view.last.ok
            ? ` Última mensalidade paga em ${view.last.when}.`
            : ` Última mensalidade recusada em ${view.last.when}.`
          : ""}
      </p>
    </section>
  );

  function twoStepPlan(p: PlanPackView) {
    const kind = planAction(p, view, running);
    if (kind.type === "current") return;
    // Plano menor com o mês correndo não cobra nada: um toque basta.
    if (kind.type === "schedule") act(() => changePlanAction(p.key));
    else twoStep(p.key, () => changePlanAction(p.key));
  }
}

type PlanAction =
  | { type: "current" }
  | { type: "schedule" }
  | { type: "charge"; price: string };

function planAction(
  p: PlanPackView,
  view: AutoRenewView,
  running: boolean,
): PlanAction {
  if (view.state !== "none" && p.key === view.pack.key && running)
    return { type: "current" };
  if (running && p.priceCents < view.pack.priceCents)
    return { type: "schedule" };
  return { type: "charge", price: p.price };
}

function PlanOption({
  pack,
  current,
  action,
  confirming,
  chargeVerb,
  disabled,
  onPress,
}: {
  pack: PlanPackView;
  current: boolean;
  action: PlanAction;
  confirming: boolean;
  chargeVerb: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-3 text-sm",
        current && "border-primary bg-primary/5 ring-1 ring-primary",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex flex-col">
          <span className="font-medium">{pack.name}</span>
          <span className="text-xs text-muted-foreground">
            {pack.credits.toLocaleString("pt-BR")} créditos/mês ·{" "}
            {pack.unitPrice} por produto
          </span>
        </span>
        <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
          {pack.price}
          <span className="text-xs font-normal text-muted-foreground">
            /mês
          </span>
        </span>
      </div>
      {action.type === "current" ? (
        <span className="flex h-11 items-center justify-center rounded-lg bg-primary/10 text-sm font-medium text-primary">
          Seu plano
        </span>
      ) : (
        <Button
          type="button"
          size="lg"
          variant={confirming ? "default" : "outline"}
          className="h-11 w-full"
          disabled={disabled}
          onClick={onPress}
        >
          {action.type === "schedule"
            ? "Mudar no próximo vencimento"
            : confirming
              ? `Confirmar cobrança de ${action.price}`
              : `${current ? "Assinar de novo" : chargeVerb} · ${action.price}`}
        </Button>
      )}
    </li>
  );
}
