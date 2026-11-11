// Assinatura mensal (§5.5): o que o painel mostra (Início, Créditos e a primeira assinatura).
import "server-only";
import {
  CREDIT_PACKS,
  findCreditPack,
  formatBrl,
  packDiscountPercent,
  packUnitPriceDisplayCents,
  planChangeKind,
  quoteUpgrade,
  type SubscriptionView,
  subscriptionView,
} from "@capaki/domain";
import {
  getStoreSubscription,
  listSubscriptionPayments,
  type SubscriptionRow,
  subscriptionProviderEnabled,
  subscriptionSimulationEnabled,
} from "@capaki/orders";
import { cardBrandLabel, formatChargeDate } from "@capaki/orders/notify";
import type { CardEntry } from "@/components/billing/card-brick";

export interface PlanPackView {
  key: string;
  name: string;
  credits: number;
  /** "R$ 159,90" (por mês). */
  price: string;
  priceCents: number;
  /** "R$ 2,00" por produto. */
  unitPrice: string;
  discount: number;
  highlighted: boolean;
}

export function planPackView(key: string): PlanPackView {
  const pack =
    findCreditPack(key) ??
    CREDIT_PACKS.find((p) => p.highlighted) ??
    CREDIT_PACKS[0];
  if (!pack) throw new Error("sem planos");
  return {
    key: pack.key,
    name: pack.name,
    credits: pack.credits,
    price: formatBrl(pack.priceCents),
    priceCents: pack.priceCents,
    unitPrice: formatBrl(packUnitPriceDisplayCents(pack)),
    discount: packDiscountPercent(pack),
    highlighted: pack.highlighted === true,
  };
}

export const allPlanPacks = (): PlanPackView[] =>
  CREDIT_PACKS.map((p) => planPackView(p.key));

/** Como o cartão é digitado: Card Payment Brick do Mercado Pago ou, em desenvolvimento, simulado. */
export function cardEntry(): CardEntry | null {
  const publicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY;
  return subscriptionProviderEnabled() && publicKey
    ? { publicKey }
    : subscriptionSimulationEnabled()
      ? { simulated: true }
      : null;
}

export function cardLabel(
  s: Pick<SubscriptionRow, "cardBrand" | "cardLast4"> | null,
): string | null {
  return s?.cardLast4
    ? `${cardBrandLabel(s.cardBrand)} •••• ${s.cardLast4}`
    : s?.cardBrand
      ? cardBrandLabel(s.cardBrand)
      : null;
}

export interface UpgradeQuoteView {
  /** "R$ 219,55" cobrado agora. */
  amount: string;
  amountCents: number;
  /** Créditos que entram agora. */
  credits: number;
}

export interface PaymentHistoryView {
  id: string;
  when: string;
  label: string;
  amount: string;
  status: "approved" | "pending" | "rejected" | "cancelled" | "refunded";
}

export interface PlanView {
  state: SubscriptionView;
  /** Plano atual (null = nunca assinou). */
  pack: PlanPackView | null;
  /** Plano menor agendado para a próxima cobrança. */
  nextPack: PlanPackView | null;
  packs: PlanPackView[];
  card: string | null;
  /** Fim do mês pago / próxima cobrança: "10/12 às 14:00". */
  periodEnd: string | null;
  /** O mês pago ainda não acabou. */
  periodRunning: boolean;
  /** Quanto custa subir agora para cada plano maior. */
  upgrades: Record<string, UpgradeQuoteView>;
  /** Uma troca para plano maior aguardando o Mercado Pago. */
  upgradePending: boolean;
  history: PaymentHistoryView[];
  cardEntry: CardEntry | null;
}

const STATUS_LABEL: Record<PaymentHistoryView["status"], string> = {
  approved: "Pago",
  pending: "Processando",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
};
export const paymentStatusLabel = (s: PaymentHistoryView["status"]) =>
  STATUS_LABEL[s];

export async function getPlanView(
  storeId: string,
  now: Date = new Date(),
): Promise<PlanView> {
  const [sub, payments] = await Promise.all([
    getStoreSubscription(storeId),
    listSubscriptionPayments(storeId),
  ]);
  const state = subscriptionView(sub);
  const current = sub ? findCreditPack(sub.packKey) : null;
  const end = sub?.currentPeriodEnd ?? null;
  const upgrades: Record<string, UpgradeQuoteView> = {};
  if (current && (state === "active" || state === "past_due"))
    for (const next of CREDIT_PACKS) {
      if (planChangeKind(current, next) !== "upgrade") continue;
      const q = quoteUpgrade({ current, next, periodEnd: end, now });
      upgrades[next.key] = {
        amount: formatBrl(q.amountCents),
        amountCents: q.amountCents,
        credits: q.credits,
      };
    }
  return {
    state,
    pack: sub ? planPackView(sub.packKey) : null,
    nextPack:
      sub?.nextPackKey && sub.status !== "cancelled"
        ? planPackView(sub.nextPackKey)
        : null,
    packs: allPlanPacks(),
    card: sub && sub.status !== "cancelled" ? cardLabel(sub) : null,
    periodEnd: end ? formatChargeDate(end) : null,
    periodRunning: end !== null && end.getTime() > now.getTime(),
    upgrades,
    upgradePending: payments.some(
      (p) => p.source === "upgrade" && p.status === "pending",
    ),
    history: payments.map((p) => ({
      id: p.id,
      when: formatChargeDate(p.approvedAt ?? p.createdAt),
      label:
        p.source === "upgrade"
          ? `Troca para o plano ${planPackView(p.packKey).name} (+${p.credits} créditos)`
          : `Mensalidade do plano ${planPackView(p.packKey).name}`,
      amount: formatBrl(p.amountCents),
      status: p.status,
    })),
    cardEntry: cardEntry(),
  };
}
