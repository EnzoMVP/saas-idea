// Reconquista (spec §5.4.3): quem deixou e-mail e WhatsApp e não assinou recebe poucos e-mails espaçados
// (1 hora, 1 dia, 1 semana com a oferta, 2 semanas com a oferta de novo). A oferta é 15% no primeiro mês,
// ligada ao contato (sem código para digitar). Assinou, pediu para sair ou acabou a sequência: para.
// Tabela `leads` só pela conexão de sistema.

import { getSystemDb, schema } from "@capaki/db";
import {
  CREDIT_PACKS,
  dueWinbackStep,
  isWinbackOfferActive,
  WINBACK_DISCOUNT_PERCENT,
  WINBACK_LAST_STEP,
  WINBACK_MAX_AGE_DAYS,
  type WinbackStep,
  winbackIntroPriceCents,
  winbackOfferExpiry,
} from "@capaki/domain";
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { type EmailMessage, sendEmail, simpleEmailHtml } from "./notify/email";
import { invitedUserIds } from "./trial";

const { leads, payments } = schema;

export interface WinbackOffer {
  percent: number;
  expiresAt: Date;
}

/** Oferta de volta ativa para esta pessoa (pelo contato ligado à conta ou pelo mesmo e-mail), ou null. */
export async function winbackOfferForUser(
  userId: string,
  email: string,
  now: Date = new Date(),
): Promise<WinbackOffer | null> {
  const [row] = await getSystemDb()
    .select({ offerExpiresAt: leads.offerExpiresAt })
    .from(leads)
    .where(
      and(
        or(
          eq(leads.userId, userId),
          eq(leads.email, email.trim().toLowerCase()),
        ),
        gt(leads.offerExpiresAt, now),
      ),
    )
    .limit(1);
  if (!row?.offerExpiresAt || !isWinbackOfferActive(row.offerExpiresAt, now))
    return null;
  return { percent: WINBACK_DISCOUNT_PERCENT, expiresAt: row.offerExpiresAt };
}

/** "Não quero mais receber": para a sequência. Retorna false se o link não existe. */
export async function unsubscribeLead(leadId: string): Promise<boolean> {
  if (!isUuid(leadId)) return false;
  const rows = await getSystemDb()
    .update(leads)
    .set({ unsubscribedAt: sql`coalesce(${leads.unsubscribedAt}, now())` })
    .where(eq(leads.id, leadId))
    .returning({ id: leads.id });
  return rows.length > 0;
}

/** Contato pelo id do link do e-mail (para lembrar dele no navegador e saber se já tem conta). */
export async function findLeadForLink(
  leadId: string,
): Promise<{ id: string; hasAccount: boolean } | null> {
  if (!isUuid(leadId)) return null;
  const [row] = await getSystemDb()
    .select({ id: leads.id, userId: leads.userId })
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1);
  return row ? { id: row.id, hasAccount: !!row.userId } : null;
}

/** Ids de usuárias que já têm algum pagamento aprovado (assinaram): saem da reconquista. */
export async function paidUserIds(userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await getSystemDb()
    .selectDistinct({ userId: payments.userId })
    .from(payments)
    .where(
      and(inArray(payments.userId, userIds), eq(payments.status, "approved")),
    );
  return new Set(rows.map((r) => r.userId).filter((v): v is string => !!v));
}

export interface WinbackRunResult {
  sent: number;
  failed: number;
}

/** Tarefa do worker: envia o e-mail que venceu para cada contato (no máximo um por contato por vez). */
export async function runWinback(input: {
  appUrl: string;
  now?: Date;
  limit?: number;
}): Promise<WinbackRunResult> {
  const now = input.now ?? new Date();
  const db = getSystemDb();
  const since = new Date(now.getTime() - WINBACK_MAX_AGE_DAYS * 86_400_000);
  const candidates = await db
    .select({
      id: leads.id,
      email: leads.email,
      userId: leads.userId,
      winbackStep: leads.winbackStep,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .where(
      and(
        isNull(leads.unsubscribedAt),
        lt(leads.winbackStep, WINBACK_LAST_STEP),
        gt(leads.createdAt, since),
      ),
    )
    .orderBy(leads.createdAt)
    .limit(input.limit ?? 200);
  const accountIds = candidates
    .map((c) => c.userId)
    .filter((v): v is string => !!v);
  const paid = await paidUserIds(accountIds);
  // Quem usou um convite de mês grátis (§5.4.4) não recebe a oferta de desconto.
  for (const id of await invitedUserIds(accountIds)) paid.add(id);
  let sent = 0;
  let failed = 0;
  for (const lead of candidates) {
    if (lead.userId && paid.has(lead.userId)) continue;
    const step = dueWinbackStep(lead.createdAt, lead.winbackStep, now);
    if (!step) continue;
    const offerExpiresAt = step.offer ? winbackOfferExpiry(now) : null;
    // Reserva o envio antes (duas execuções ao mesmo tempo não mandam o mesmo e-mail duas vezes).
    const claimed = await db
      .update(leads)
      .set({
        winbackStep: step.step,
        winbackSentAt: now,
        ...(offerExpiresAt ? { offerExpiresAt } : {}),
      })
      .where(and(eq(leads.id, lead.id), lt(leads.winbackStep, step.step)))
      .returning({ id: leads.id });
    if (claimed.length === 0) continue;
    try {
      await sendEmail(
        winbackEmail({
          step,
          to: lead.email,
          leadId: lead.id,
          appUrl: input.appUrl,
          offerExpiresAt,
        }),
      );
      sent++;
    } catch (err) {
      failed++;
      console.error(`[reconquista] falha ao enviar o e-mail ${step.step}`, err);
      // Devolve a etapa para tentar de novo na próxima rodada.
      await db
        .update(leads)
        .set({ winbackStep: lead.winbackStep })
        .where(and(eq(leads.id, lead.id), eq(leads.winbackStep, step.step)));
    }
  }
  return { sent, failed };
}

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dayMonth = (d: Date) =>
  d.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "America/Sao_Paulo",
  });

/** Texto de cada e-mail da sequência. Fala da dor da vendedora (pedido no WhatsApp, capa refeita). */
export function winbackEmail(input: {
  step: WinbackStep;
  to: string;
  leadId: string;
  appUrl: string;
  offerExpiresAt: Date | null;
}): EmailMessage {
  const base = input.appUrl.replace(/\/$/, "");
  const actionUrl = `${base}/volta/${input.leadId}`;
  const unsubscribeUrl = `${base}/contato/sair/${input.leadId}`;
  // One-click (RFC 8058): o provedor de e-mail faz POST aqui, sem abrir página.
  const oneClickUrl = `${base}/api/contato/sair/${input.leadId}`;
  const popular = CREDIT_PACKS.find((p) => p.key === "p80") ?? CREDIT_PACKS[0];
  const example = popular
    ? `Por exemplo, o plano ${popular.name} sai por ${brl(winbackIntroPriceCents(popular.priceCents))} no primeiro mês, em vez de ${brl(popular.priceCents)}.`
    : "";
  const until = input.offerExpiresAt ? dayMonth(input.offerExpiresAt) : "";
  const pct = WINBACK_DISCOUNT_PERCENT;

  const copy: Record<
    number,
    { subject: string; title: string; body: string; action: string }
  > = {
    1: {
      subject: "Sua loja ficou pela metade",
      title: "Sua loja ficou pela metade",
      body: "Você começou a criar sua loja na Capricha e parou no meio. Seu contato ficou guardado: dá para continuar de onde parou em poucos minutos.\n\nCom a loja no ar, você manda o link e o pedido chega pronto para imprimir, com capa, nome e opções certinhos. Sem refazer arte e sem conversa longa no WhatsApp.",
      action: "Continuar minha loja",
    },
    2: {
      subject: "Quanto tempo você perde montando pedido no WhatsApp?",
      title: "Chega de montar pedido no WhatsApp",
      body: "Mandar foto de capa, perguntar o nome, conferir a fonte, refazer porque saiu errado… Cada pedido vira uma conversa enorme.\n\nNa Capricha, você manda o link da sua loja e o pedido já chega em PDF, pronto para imprimir. Você só confere e imprime.",
      action: "Criar minha loja",
    },
    3: {
      subject: `${pct}% de desconto no seu primeiro mês`,
      title: `${pct}% de desconto no seu primeiro mês`,
      body: `Para você começar: o primeiro mês de qualquer plano da Capricha sai com ${pct}% de desconto. ${example}\n\nO desconto já fica aplicado para você, não precisa de código. Vale até ${until}. Do segundo mês em diante é o preço normal, e você cancela quando quiser.`,
      action: "Usar meu desconto",
    },
    4: {
      subject: `Seu desconto de ${pct}% ainda está aqui`,
      title: `Seu desconto de ${pct}% ainda está aqui`,
      body: `Separamos de novo os ${pct}% de desconto no primeiro mês para você criar sua loja. ${example}\n\nVale até ${until}. Este é o nosso último lembrete: depois dele, não mandamos mais nada.`,
      action: "Usar meu desconto",
    },
  };
  const c = copy[input.step.step] ?? copy[1];
  if (!c) throw new Error("e-mail de reconquista inexistente");
  const footerText =
    "Você recebeu este e-mail porque deixou seu contato ao criar uma loja na Capricha.";
  return {
    to: input.to,
    subject: c.subject,
    text: `${c.body}\n\n${c.action}: ${actionUrl}\n\n${footerText} Para não receber mais: ${unsubscribeUrl}`,
    html: simpleEmailHtml({
      title: c.title,
      body: c.body,
      actionLabel: c.action,
      actionUrl,
      footer: {
        text: footerText,
        linkLabel: "Não quero mais receber",
        linkUrl: unsubscribeUrl,
      },
    }),
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    v,
  );
}
