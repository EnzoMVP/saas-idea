// Início do painel: saudação, aviso de pedidos novos desde a última visita, créditos, contadores, atalhos e progresso do primeiro uso.
import { LOW_BALANCE_THRESHOLD } from "@capaki/domain";
import { getStoreTrial } from "@capaki/orders";
import { cn } from "cn";
import {
  ArrowRightIcon,
  BookOpenIcon,
  CoinsIcon,
  ExternalLinkIcon,
  ImagesIcon,
  InboxIcon,
  PrinterIcon,
  StoreIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NewOrdersNotice } from "@/components/panel/new-orders-notice";
import { PlanNotice } from "@/components/panel/plan-notice";
import { ShareActions } from "@/components/panel/share-actions";
import { TrialNotice } from "@/components/panel/trial-notice";
import { PushOptIn } from "@/components/push/push-opt-in";
import { HomeScreenNotice } from "@/components/pwa/home-screen";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { getPlanView } from "@/lib/billing/subscription";
import { APP_URL } from "@/lib/brand";
import { getNewOrders } from "@/lib/panel/new-orders-server";
import {
  firstPendingStep,
  isOnboardingComplete,
  ONBOARDING_STEPS,
} from "@/lib/panel/onboarding";
import {
  availableCredits,
  getOnboardingState,
  orderCounts,
} from "@/lib/panel/store-data";
import { isTourActive, parseTourState } from "@/lib/panel/tour";
import { storeIconUrl } from "@/lib/pwa/store-app";

export const metadata: Metadata = { title: "Início" };

function greeting(now = new Date()): string {
  const hour = Number(
    now.toLocaleString("pt-BR", {
      hour: "2-digit",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }),
  );
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function StatCard({
  href,
  icon: Icon,
  label,
  value,
  tone = "default",
  hint,
}: {
  href: string;
  icon: typeof InboxIcon;
  label: string;
  value: number;
  tone?: "default" | "primary" | "warning";
  hint?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 transition hover:ring-primary/30",
        tone === "primary" && value > 0 && "ring-primary/30",
      )}
    >
      <span className="flex items-center justify-between text-sm text-muted-foreground">
        {label}
        <Icon
          className={cn(
            "size-5",
            tone === "primary" && "text-primary",
            tone === "warning" && "text-amber-600",
          )}
        />
      </span>
      <span className="text-3xl font-bold tracking-tight">{value}</span>
      {hint ? (
        <span className="text-xs text-muted-foreground">{hint}</span>
      ) : null}
    </Link>
  );
}

export default async function PanelHome() {
  const session = await requireSeller();
  const { store } = session;
  // Antes das consultas: pedido que chegar enquanto a tela monta não some ao dispensar o aviso.
  const renderedAt = new Date();
  const [state, counts, newOrders, plan, trial] = await Promise.all([
    getOnboardingState(store),
    orderCounts(store.id, [
      "awaiting_approval",
      "awaiting_credits",
      "approved",
      "in_production",
    ]),
    getNewOrders(store),
    getPlanView(store.id),
    getStoreTrial(store.id),
  ]);
  const credits = availableCredits(store);
  const firstName = session.name.split(" ")[0] || session.name;
  const storeUrl = `${APP_URL}/${store.slug}`;
  const pendingStep = isOnboardingComplete(state)
    ? null
    : ONBOARDING_STEPS[firstPendingStep(state) - 1];

  return (
    <div className="grid grid-cols-1 gap-6">
      <header>
        <p className="text-sm text-muted-foreground">{greeting()},</p>
        <h1 className="text-2xl font-bold tracking-tight">Olá, {firstName}!</h1>
      </header>

      {/* No celular, até ela pôr o painel na tela inicial (§6.1); durante o tutorial, ele mesmo pede. */}
      {isTourActive(parseTourState(store.tour)) ? null : (
        <HomeScreenNotice
          storeName={store.name}
          iconUrl={storeIconUrl(store, 192)}
          added={!!store.homeScreenAt}
        />
      )}

      {/* Até ativar os avisos de pedido neste aparelho (§6.9); sem botão de fechar. */}
      {isTourActive(parseTourState(store.tour)) ? null : (
        <PushOptIn variant="home" />
      )}

      <NewOrdersNotice newOrders={newOrders} renderedAt={renderedAt} />

      <PlanNotice view={plan} />
      <TrialNotice trial={trial} />

      <section
        className={cn(
          "flex flex-wrap items-center gap-4 rounded-3xl p-5 text-white shadow-sm",
          "bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),#f59e0b_35%)]",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-white/20">
          <CoinsIcon className="size-6" />
        </span>
        <div className="min-w-40 flex-1">
          <p className="text-sm text-white/85">Créditos disponíveis</p>
          <p className="text-3xl font-bold tracking-tight">{credits}</p>
          <p className="text-xs text-white/80">
            1 crédito = 1 produto personalizado
            {store.creditReserved > 0
              ? ` · ${store.creditReserved} reservado${store.creditReserved > 1 ? "s" : ""} em pedidos`
              : ""}
          </p>
          {plan.state === "active" && plan.pack ? (
            <p className="mt-1 text-xs text-white/90" data-testid="plan-line">
              Plano {(plan.nextPack ?? plan.pack).name}: +
              {(plan.nextPack ?? plan.pack).credits} créditos em{" "}
              {plan.periodEnd}
            </p>
          ) : null}
        </div>
        <Link
          href="/painel/creditos#plano"
          className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-primary shadow-sm transition hover:bg-white/90 sm:w-auto"
        >
          Créditos e plano
        </Link>
        {/* Montando a loja com convite: os créditos ainda vão entrar (o aviso do mês grátis explica). */}
        {credits <= LOW_BALANCE_THRESHOLD && trial?.status !== "setting_up" ? (
          <p className="w-full rounded-xl bg-white/15 px-3 py-2 text-sm">
            {credits === 0
              ? "Sem créditos, os pedidos novos ficam em espera. Suba de plano para liberar agora: a diferença de créditos entra na hora."
              : "Seus créditos estão acabando. Suba de plano para não segurar pedidos: a diferença de créditos entra na hora."}
          </p>
        ) : null}
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          href="/painel/pedidos"
          icon={InboxIcon}
          label="Para aprovar"
          value={counts.awaiting_approval ?? 0}
          tone="primary"
          hint="Pedidos novos"
        />
        <StatCard
          href="/painel/pedidos"
          icon={CoinsIcon}
          label="Em espera"
          value={counts.awaiting_credits ?? 0}
          tone="warning"
          hint="Aguardando créditos"
        />
        <StatCard
          href="/painel/pedidos"
          icon={PrinterIcon}
          label="Para imprimir"
          value={counts.approved ?? 0}
          hint="Aprovados"
        />
        <StatCard
          href="/painel/pedidos"
          icon={BookOpenIcon}
          label="Em produção"
          value={counts.in_production ?? 0}
        />
      </section>

      {pendingStep ? (
        <section className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5">
          <h2 className="font-semibold">Deixe sua loja pronta</h2>
          <ul className="mt-3 grid gap-1">
            {ONBOARDING_STEPS.map((step) => (
              <li key={step.key}>
                <Link
                  href={`/painel/comecar?passo=${step.number}`}
                  className="flex h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-muted"
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
                      state[step.key]
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/30 text-muted-foreground",
                    )}
                  >
                    {state[step.key] ? "✓" : step.number}
                  </span>
                  <span
                    className={cn(
                      "flex-1",
                      state[step.key] && "text-muted-foreground line-through",
                    )}
                  >
                    {step.title}
                  </span>
                  {step.key === pendingStep.key ? (
                    <ArrowRightIcon className="size-4 text-primary" />
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-3">
        <h2 className="font-semibold">Atalhos</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { href: "/painel/pedidos", label: "Pedidos", icon: InboxIcon },
            { href: "/painel/capas", label: "Subir capas", icon: ImagesIcon },
            { href: "/painel/produtos", label: "Produtos", icon: BookOpenIcon },
            { href: "/painel/loja", label: "Minha loja", icon: StoreIcon },
          ].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-sm font-medium shadow-sm ring-1 ring-foreground/5 transition hover:ring-primary/30"
            >
              <Icon className="size-5 text-primary" />
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Divulgue sua loja</h2>
          <a
            href={`/${store.slug}`}
            target="_blank"
            rel="noreferrer"
            data-tour="view-store"
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-10 rounded-xl text-primary",
            )}
          >
            <ExternalLinkIcon />
            Ver loja
          </a>
        </div>
        <ShareActions storeName={store.name} url={storeUrl} />
      </section>
    </div>
  );
}
