// Contato antes da compra (§5.4.1): quem toca em "Criar minha loja" ou num pacote deixa primeiro e-mail e WhatsApp, para o
// remarketing de quem não termina. Guardado pela conexão de sistema (tabela sem acesso do papel de runtime).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { isWinbackOfferActive, WINBACK_DISCOUNT_PERCENT } from "@capaki/domain";
import { paidUserIds } from "@capaki/orders";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { APP_URL } from "@/lib/brand";

export const LEAD_COOKIE = "capaki_contato";
export const LEAD_MAX_AGE_S = 60 * 60 * 24 * 90;

export interface LeadContact {
  email: string;
  whatsapp: string;
}

export function normalizeLeadEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254
    ? email
    : null;
}

/** Salva (ou atualiza, pelo e-mail) o contato e lembra dele neste navegador. */
export async function saveLead(input: {
  email: string;
  whatsapp: string;
  packKey: string | null;
  source: string;
}): Promise<void> {
  const [row] = await getSystemDb()
    .insert(schema.leads)
    .values(input)
    .onConflictDoUpdate({
      target: schema.leads.email,
      set: {
        whatsapp: input.whatsapp,
        packKey: sql`coalesce(excluded.pack_key, ${schema.leads.packKey})`,
        updatedAt: new Date(),
      },
    })
    .returning({ id: schema.leads.id });
  if (!row) return;
  (await cookies()).set(LEAD_COOKIE, row.id, {
    path: "/",
    maxAge: LEAD_MAX_AGE_S,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

/** Contato já deixado neste navegador (para pular a tela e preencher o cadastro). */
export async function readLead(): Promise<LeadContact | null> {
  const id = (await cookies()).get(LEAD_COOKIE)?.value;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await getSystemDb()
    .select({ email: schema.leads.email, whatsapp: schema.leads.whatsapp })
    .from(schema.leads)
    .where(eq(schema.leads.id, id))
    .limit(1);
  return row ?? null;
}

/** A conta criada com o mesmo e-mail "converte" o contato (o remarketing para de mirar nela). */
export async function claimLead(userId: string, email: string): Promise<void> {
  const normalized = normalizeLeadEmail(email);
  if (!normalized) return;
  await getSystemDb()
    .update(schema.leads)
    .set({ userId, updatedAt: new Date() })
    .where(
      and(eq(schema.leads.email, normalized), isNull(schema.leads.userId)),
    );
}

/** Onde a pessoa parou: sem conta, conta criada sem plano, ou assinou (pagamento aprovado). */
export type LeadStage = "sem-conta" | "conta-sem-plano" | "assinou";

export interface LeadRow {
  id: string;
  email: string;
  whatsapp: string;
  packKey: string | null;
  source: string;
  stage: LeadStage;
  /** Último e-mail da reconquista enviado (0 a 4, §5.4.3). */
  winbackStep: number;
  offerExpiresAt: Date | null;
  unsubscribed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Admin: contatos para remarketing, os mais recentes primeiro. `pending` = quem ainda não assinou. */
export async function listLeads(pending: boolean): Promise<LeadRow[]> {
  const rows = await getSystemDb()
    .select({
      id: schema.leads.id,
      email: schema.leads.email,
      whatsapp: schema.leads.whatsapp,
      packKey: schema.leads.packKey,
      source: schema.leads.source,
      userId: schema.leads.userId,
      winbackStep: schema.leads.winbackStep,
      offerExpiresAt: schema.leads.offerExpiresAt,
      unsubscribedAt: schema.leads.unsubscribedAt,
      createdAt: schema.leads.createdAt,
      updatedAt: schema.leads.updatedAt,
    })
    .from(schema.leads)
    .orderBy(desc(schema.leads.updatedAt))
    .limit(5000);
  const paid = await paidUserIds(
    rows.map((r) => r.userId).filter((v): v is string => !!v),
  );
  return rows
    .map(({ userId, unsubscribedAt, ...r }) => ({
      ...r,
      unsubscribed: !!unsubscribedAt,
      stage: (!userId
        ? "sem-conta"
        : paid.has(userId)
          ? "assinou"
          : "conta-sem-plano") as LeadStage,
    }))
    .filter((r) => !pending || r.stage !== "assinou");
}

/**
 * Mensagem pronta para o botão de WhatsApp do admin (§5.4.3): a pessoa da Capricha só aperta enviar.
 * Com a oferta ativa, lembra o desconto; o link é o mesmo dos e-mails.
 */
export function winbackWhatsappUrl(
  lead: Pick<LeadRow, "id" | "whatsapp" | "offerExpiresAt">,
  now: Date = new Date(),
): string {
  const link = `${APP_URL.replace(/\/$/, "")}/volta/${lead.id}`;
  const offer = isWinbackOfferActive(lead.offerExpiresAt, now)
    ? ` Separei ${WINBACK_DISCOUNT_PERCENT}% de desconto no seu primeiro mês, válido até ${lead.offerExpiresAt?.toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "America/Sao_Paulo" })}.`
    : "";
  const text = `Oi! Aqui é da Capricha 😊 Vi que você começou a criar sua loja e não terminou.${offer} Ficou alguma dúvida? Te ajudo a deixar tudo pronto. Dá para continuar por aqui: ${link}`;
  return `https://wa.me/${lead.whatsapp}?text=${encodeURIComponent(text)}`;
}
