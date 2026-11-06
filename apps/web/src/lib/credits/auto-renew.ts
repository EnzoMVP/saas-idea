// Renovação automática (§5.5): o que o painel mostra (Início e Créditos).
import "server-only";
import {
  autoRenewThreshold,
  CREDIT_PACKS,
  formatBrl,
  showAutoRenewOptInAtCheckout,
} from "@capaki/domain";
import {
  getAutoRenewStatus,
  recurringProviderEnabled,
  recurringSimulationEnabled,
} from "@capaki/orders";
import { cardBrandLabel, formatChargeDate } from "@capaki/orders/notify";

export interface AutoRenewPackView {
  key: string;
  name: string;
  credits: number;
  price: string;
  /** "quando restarem 8 créditos ou menos" */
  threshold: number;
}

export interface AutoRenewView {
  /** off = desligada; needs_card = ligada sem cartão; on = pronta; failed = desligada por recusa. */
  state: "off" | "needs_card" | "on" | "failed";
  enabled: boolean;
  pack: AutoRenewPackView;
  packs: AutoRenewPackView[];
  /** "Visa •••• 4242" */
  card: string | null;
  /** Aviso dado: cobrança agendada (ou já enviada ao Mercado Pago). */
  pending: {
    charging: boolean;
    when: string;
    pack: AutoRenewPackView;
  } | null;
  /** Último resultado ("Renovado em 05/11 às 10:00"). */
  last: { ok: boolean; when: string } | null;
  /** A opção "Renovar automaticamente" aparece no checkout (só na primeira compra). */
  showCheckoutOptIn: boolean;
  /** Campos seguros do Mercado Pago (chave pública) ou modo simulado (desenvolvimento). */
  cardEntry: { publicKey: string } | { simulated: true } | null;
}

function packView(key: string): AutoRenewPackView {
  const pack =
    CREDIT_PACKS.find((p) => p.key === key) ??
    CREDIT_PACKS.find((p) => p.highlighted) ??
    CREDIT_PACKS[0];
  if (!pack) throw new Error("sem pacotes");
  return {
    key: pack.key,
    name: pack.name,
    credits: pack.credits,
    price: formatBrl(pack.priceCents),
    threshold: autoRenewThreshold(pack),
  };
}

export async function getAutoRenewView(
  storeId: string,
  fallbackPackKey?: string,
): Promise<AutoRenewView> {
  const s = await getAutoRenewStatus(storeId);
  const settings = s.settings;
  const defaultPack =
    fallbackPackKey ?? CREDIT_PACKS.find((p) => p.highlighted)?.key ?? "p80";
  const pack = packView(settings?.packKey ?? defaultPack);
  const hasCard = Boolean(settings?.providerPaymentProfileId);
  const state: AutoRenewView["state"] =
    settings?.disabledReason === "charge_failed" && !settings.enabled
      ? "failed"
      : !settings?.enabled
        ? "off"
        : hasCard
          ? "on"
          : "needs_card";
  const publicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY;
  const open = s.openCycle;
  const last = s.lastClosedCycle;
  return {
    state,
    enabled: Boolean(settings?.enabled),
    pack,
    packs: CREDIT_PACKS.map((p) => packView(p.key)),
    card:
      hasCard && settings?.cardLast4
        ? `${cardBrandLabel(settings.cardBrand)} •••• ${settings.cardLast4}`
        : null,
    pending: open
      ? {
          charging: open.status === "charging",
          when: formatChargeDate(open.chargedAt ?? open.chargeAfter),
          pack: packView(open.packKey),
        }
      : null,
    last:
      last && (last.status === "succeeded" || last.status === "failed")
        ? {
            ok: last.status === "succeeded",
            when: formatChargeDate(last.finishedAt ?? last.createdAt),
          }
        : null,
    showCheckoutOptIn: showAutoRenewOptInAtCheckout(s.approvedPurchases),
    cardEntry:
      recurringProviderEnabled() && publicKey
        ? { publicKey }
        : recurringSimulationEnabled()
          ? { simulated: true }
          : null,
  };
}
