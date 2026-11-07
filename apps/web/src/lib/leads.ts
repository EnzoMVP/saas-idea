// Contato antes da compra (§5.4.1): quem toca em "Criar minha loja" ou num pacote deixa primeiro e-mail e WhatsApp, para o
// remarketing de quem não termina. Guardado pela conexão de sistema (tabela sem acesso do papel de runtime).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";

export const LEAD_COOKIE = "capaki_contato";
const LEAD_MAX_AGE_S = 60 * 60 * 24 * 90;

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

export interface LeadRow {
  email: string;
  whatsapp: string;
  packKey: string | null;
  source: string;
  converted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Admin: contatos para remarketing, os mais recentes primeiro. `pending` = só quem não criou conta. */
export async function listLeads(pending: boolean): Promise<LeadRow[]> {
  const rows = await getSystemDb()
    .select({
      email: schema.leads.email,
      whatsapp: schema.leads.whatsapp,
      packKey: schema.leads.packKey,
      source: schema.leads.source,
      userId: schema.leads.userId,
      createdAt: schema.leads.createdAt,
      updatedAt: schema.leads.updatedAt,
    })
    .from(schema.leads)
    .where(pending ? isNull(schema.leads.userId) : undefined)
    .orderBy(desc(schema.leads.updatedAt))
    .limit(5000);
  return rows.map(({ userId, ...r }) => ({ ...r, converted: !!userId }));
}
