// Plano mensal (§5.5): o que o painel mostra (Início e Créditos).
import "server-only";
import {
  CREDIT_PACKS,
  formatBrl,
  packDiscountPercent,
  packUnitPriceDisplayCents,
  type SubscriptionState,
  subscriptionState,
} from "@capaki/domain";
import {
  getAutoRenewStatus,
  recurringProviderEnabled,
  recurringSimulationEnabled,
} from "@capaki/orders";
import { cardBrandLabel, formatChargeDate } from "@capaki/orders/notify";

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

export interface AutoRenewView {
  /** active = cobra no vencimento; cancelled/failed = parado; needs_card = sem cartão; none = nunca assinou. */
  state: SubscriptionState;
  /** Plano atual (ou o que será cobrado no próximo vencimento). */
  pack: PlanPackView;
  packs: PlanPackView[];
  /** "Visa •••• 4242" */
  card: string | null;
  /** Vencimento do mês atual: "10/12 às 14:00" (null = nunca assinou). */
  periodEnd: string | null;
  /** O mês pago ainda não venceu (reativar não cobra nada). */
  periodRunning: boolean;
  /** Aviso dado: mensalidade agendada (ou já enviada ao Mercado Pago). */
  pending: {
    charging: boolean;
    when: string;
    pack: PlanPackView;
  } | null;
  /** Troca/reativação cobrada na hora aguardando o Mercado Pago. */
  chargeInProgress: { pack: PlanPackView } | null;
  /** Último resultado ("Mensalidade paga em 05/11 às 10:00"). */
  last: { ok: boolean; when: string } | null;
  /** Campos seguros do Mercado Pago (chave pública) ou modo simulado (desenvolvimento). */
  cardEntry: CardEntry | null;
}

export type CardEntry = { publicKey: string } | { simulated: true };

export function planPackView(key: string): PlanPackView {
  const pack =
    CREDIT_PACKS.find((p) => p.key === key) ??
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

/** Como o cartão é digitado: campos seguros do Mercado Pago ou, em desenvolvimento, simulado. */
export function cardEntry(): CardEntry | null {
  const publicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY;
  return recurringProviderEnabled() && publicKey
    ? { publicKey }
    : recurringSimulationEnabled()
      ? { simulated: true }
      : null;
}

export async function getAutoRenewView(
  storeId: string,
  fallbackPackKey?: string,
): Promise<AutoRenewView> {
  const s = await getAutoRenewStatus(storeId);
  const settings = s.settings;
  const defaultPack =
    fallbackPackKey ?? CREDIT_PACKS.find((p) => p.highlighted)?.key ?? "p80";
  const pack = planPackView(settings?.packKey ?? defaultPack);
  const hasCard = Boolean(settings?.providerPaymentProfileId);
  const state = subscriptionState(
    settings
      ? {
          enabled: settings.enabled,
          hasCard,
          periodEnd: settings.currentPeriodEnd,
          disabledReason: settings.disabledReason,
        }
      : null,
  );
  const open = s.openCycle;
  const last = s.lastClosedCycle;
  const end = settings?.currentPeriodEnd ?? null;
  return {
    state,
    pack,
    packs: CREDIT_PACKS.map((p) => planPackView(p.key)),
    card:
      hasCard && settings?.cardLast4
        ? `${cardBrandLabel(settings.cardBrand)} •••• ${settings.cardLast4}`
        : null,
    periodEnd: end ? formatChargeDate(end) : null,
    periodRunning: end !== null && end.getTime() > Date.now(),
    pending: open
      ? {
          charging: open.status === "charging",
          when: formatChargeDate(open.chargedAt ?? open.chargeAfter),
          pack: planPackView(open.packKey),
        }
      : null,
    chargeInProgress: s.pendingCharge
      ? { pack: planPackView(s.pendingCharge.packKey) }
      : null,
    last:
      last && (last.status === "succeeded" || last.status === "failed")
        ? {
            ok: last.status === "succeeded",
            when: formatChargeDate(last.finishedAt ?? last.createdAt),
          }
        : null,
    cardEntry: cardEntry(),
  };
}
