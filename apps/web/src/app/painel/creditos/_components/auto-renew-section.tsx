"use client";

// Bloco "Renovação automática" da tela de Créditos (§5.5): liga/desliga, pacote e cartão.
import { cn } from "cn";
import { CreditCard, RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { AutoRenewView } from "@/lib/credits/auto-renew";
import {
  type AutoRenewActionResult,
  enableAutoRenewWithPackAction,
  removeAutoRenewCardAction,
  setAutoRenewEnabledAction,
  setAutoRenewPackAction,
} from "../auto-renew-actions";
import { AutoRenewCardForm } from "./auto-renew-card-form";

export function AutoRenewSection({ view }: { view: AutoRenewView }) {
  const [pending, start] = useTransition();
  const [editingCard, setEditingCard] = useState(false);

  const act = (fn: () => Promise<AutoRenewActionResult>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });

  const statusText =
    view.state === "on"
      ? `Ligada: quando restarem ${view.pack.threshold} créditos ou menos, você recebe um aviso e, 24 horas depois, renovamos o pacote ${view.pack.name}.`
      : view.state === "needs_card"
        ? "Ligada, mas falta cadastrar o cartão. Sem cartão, nada é cobrado."
        : view.state === "failed"
          ? "Desativada porque a última cobrança foi recusada. Confira o cartão e ative de novo."
          : "Desligada. Quando os créditos acabarem, os pedidos novos ficam em espera até você comprar.";

  const showCardForm =
    view.enabled && (!view.card || editingCard) && view.cardEntry !== null;

  return (
    <section
      id="renovacao"
      className="flex scroll-mt-24 flex-col gap-4 rounded-xl border bg-card p-4"
      aria-labelledby="auto-renew-title"
      data-testid="auto-renew-section"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <RefreshCw className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="auto-renew-title" className="text-lg font-semibold">
            Renovação automática
          </h2>
          <p className="text-sm text-muted-foreground">{statusText}</p>
        </div>
        <Switch
          aria-label="Renovação automática"
          checked={view.enabled}
          disabled={pending}
          onCheckedChange={(checked) =>
            act(() =>
              checked
                ? enableAutoRenewWithPackAction(view.pack.key)
                : setAutoRenewEnabledAction(false),
            )
          }
          className="mt-2"
          data-testid="auto-renew-switch"
        />
      </div>

      <fieldset className="flex flex-col gap-2" disabled={pending}>
        <legend className="mb-2 text-sm font-medium">
          Pacote da renovação
        </legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {view.packs.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={p.key === view.pack.key}
              onClick={() =>
                p.key !== view.pack.key &&
                act(() => setAutoRenewPackAction(p.key))
              }
              className={cn(
                "flex min-h-12 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition",
                p.key === view.pack.key
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "hover:bg-muted",
              )}
            >
              <span className="flex flex-col">
                <span className="font-medium">{p.name}</span>
                <span className="text-xs text-muted-foreground">
                  {p.credits} créditos · avisa com ≤ {p.threshold}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                {p.price}
              </span>
            </button>
          ))}
        </div>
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
            </div>
          </div>
        ) : showCardForm && view.cardEntry ? (
          <AutoRenewCardForm
            entry={view.cardEntry}
            packKey={view.pack.key}
            onDone={() => setEditingCard(false)}
            onCancel={view.card ? () => setEditingCard(false) : undefined}
          />
        ) : view.enabled && view.cardEntry === null ? (
          <p className="text-sm text-muted-foreground">
            Cadastro de cartão indisponível no momento.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Ative a renovação para cadastrar o cartão.
          </p>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Você sempre recebe um aviso no painel, por e-mail e notificação 24 horas
        antes de cada cobrança, e pode desativar a qualquer momento. Cobrança só
        no cartão (Pix não permite cobrança automática). Os dados do cartão
        ficam no Mercado Pago; guardamos só o final.
        {view.last
          ? view.last.ok
            ? ` Última renovação: ${view.last.when}.`
            : ` Última tentativa recusada: ${view.last.when}.`
          : ""}
      </p>
    </section>
  );
}
