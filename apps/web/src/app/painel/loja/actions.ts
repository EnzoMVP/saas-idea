"use server";
// Server Actions da loja: criar (primeiro uso), perfil (nome, WhatsApp, imagens), mensagem do WhatsApp e troca de link.
import { getSystemDb, schema, withStore } from "@capaki/db";
import type { OnboardingState } from "@capaki/db/schema";
import { createStoreFromPurchase, isOrdersError } from "@capaki/orders";
import { deleteObject } from "@capaki/storage";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSellerSession, requireSeller } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";
import { EMPTY_ONBOARDING } from "@/lib/panel/onboarding";
import { firstIssue } from "@/lib/panel/product-input";
import { nextSlugChangeAt, oldSlugRedirectExpiry } from "@/lib/panel/slug";
import { checkSlug, type SlugCheck } from "@/lib/panel/slug-availability";
import { isStoreImageKey } from "@/lib/panel/storage-keys";
import { markOnboarding } from "@/lib/panel/store-data";
import { EMPTY_TOUR } from "@/lib/panel/tour";
import { normalizeWhatsapp } from "@/lib/panel/whatsapp";
import { startTrialSafely } from "@/lib/trial/start";
import {
  CUSTOMER_CONTACT_TEMPLATE_MAX,
  DEFAULT_CUSTOMER_CONTACT_TEMPLATE,
} from "@/lib/whatsapp";

const { stores, storeSlugRedirects } = schema;

const nameSchema = z
  .string()
  .trim()
  .min(2, "Dê um nome à loja.")
  .max(60, "Nome longo demais (máximo 60 letras).");

/** Checagem ao vivo enquanto a vendedora digita o link. */
export async function checkSlugAvailability(slug: string): Promise<SlugCheck> {
  const session = await getSellerSession();
  if (!session) return { available: false, message: "Entre de novo." };
  return checkSlug(slug, session.store?.id ?? null);
}

export async function createStore(input: {
  name: string;
  slug: string;
  whatsapp: string;
}): Promise<ActionResult> {
  const session = await getSellerSession();
  if (!session) return fail("Sua sessão expirou. Entre de novo.");
  if (session.store) return { ok: true };
  const name = nameSchema.safeParse(input.name);
  if (!name.success) return fail(firstIssue(name.error));
  const whatsapp = normalizeWhatsapp(input.whatsapp);
  if (!whatsapp) return fail("Confira o WhatsApp com DDD.");
  const slug = input.slug.trim();
  const check = await checkSlug(slug, null);
  if (!check.available) return fail(check.message);

  const id = crypto.randomUUID();
  const onboarding: OnboardingState = { ...EMPTY_ONBOARDING, storeDone: true };
  try {
    // Só com pacote pago (§5.4.1): recusa sem pagamento aprovado não usado; os créditos aprovados
    // entram no extrato da loja nova na mesma transação.
    await createStoreFromPurchase({
      userId: session.userId,
      storeId: id,
      store: {
        name: name.data,
        slug,
        whatsapp,
        onboarding,
        // Loja nova = primeiro contato: o tutorial guiado é obrigatório (§6.2.1).
        tour: EMPTY_TOUR,
      },
    });
  } catch (err) {
    if (isOrdersError(err)) {
      // Outra aba criou a loja primeiro (e usou o pagamento): segue para o painel.
      if (err.code === "store_exists" || (await userHasStore(session.userId)))
        return { ok: true };
      return fail(err.message);
    }
    console.error("[loja] criar", err);
    return fail("Não conseguimos criar a loja agora. Tente de novo.");
  }
  revalidatePath("/painel", "layout");
  return { ok: true };
}

/** A loja ainda não é conhecida para o RLS: conexão de sistema, só para saber se existe. */
async function userHasStore(userId: string): Promise<boolean> {
  const [row] = await getSystemDb()
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.ownerUserId, userId));
  return Boolean(row);
}

export async function updateStoreProfile(input: {
  name: string;
  whatsapp: string;
}): Promise<ActionResult> {
  const { store } = await requireSeller();
  const name = nameSchema.safeParse(input.name);
  if (!name.success) return fail(firstIssue(name.error));
  const whatsapp = normalizeWhatsapp(input.whatsapp);
  if (!whatsapp) return fail("Confira o WhatsApp com DDD.");
  await withStore(store.id, (tx) =>
    tx
      .update(stores)
      .set({ name: name.data, whatsapp })
      .where(eq(stores.id, store.id)),
  );
  revalidatePath("/painel", "layout");
  return { ok: true };
}

/**
 * Modelo da mensagem do "Chamar no WhatsApp" (§6.8). Vazio ou igual ao padrão grava null (segue o padrão,
 * inclusive se ele mudar um dia).
 */
export async function updateCustomerContactTemplate(
  template: string,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (typeof template !== "string") return fail("Mensagem inválida.");
  const text = template.replace(/\r\n?/g, "\n").trim();
  if (text.length > CUSTOMER_CONTACT_TEMPLATE_MAX)
    return fail(
      `Mensagem longa demais (máximo ${CUSTOMER_CONTACT_TEMPLATE_MAX} letras).`,
    );
  const value =
    text === "" || text === DEFAULT_CUSTOMER_CONTACT_TEMPLATE ? null : text;
  await withStore(store.id, (tx) =>
    tx
      .update(stores)
      .set({ customerContactTemplate: value })
      .where(eq(stores.id, store.id)),
  );
  revalidatePath("/painel", "layout");
  return { ok: true };
}

/** Troca o link: 1 vez a cada 30 dias; o antigo redireciona por 90 dias (spec §6.3). */
export async function changeSlug(newSlug: string): Promise<ActionResult> {
  const { store } = await requireSeller();
  const slug = newSlug.trim();
  if (slug === store.slug) return { ok: true };
  const wait = nextSlugChangeAt(store.slugChangedAt);
  if (wait)
    return fail(
      `Você trocou o link há pouco. Poderá trocar de novo em ${wait.toLocaleDateString("pt-BR")}.`,
    );
  const check = await checkSlug(slug, store.id);
  if (!check.available) return fail(check.message);
  try {
    await withStore(store.id, async (tx) => {
      // Se o novo link é um antigo da própria loja, ele deixa de redirecionar.
      await tx
        .delete(storeSlugRedirects)
        .where(eq(storeSlugRedirects.oldSlug, slug));
      await tx
        .insert(storeSlugRedirects)
        .values({
          oldSlug: store.slug,
          storeId: store.id,
          expiresAt: oldSlugRedirectExpiry(),
        })
        .onConflictDoUpdate({
          target: storeSlugRedirects.oldSlug,
          set: { expiresAt: oldSlugRedirectExpiry() },
        });
      await tx
        .update(stores)
        .set({ slug, slugChangedAt: new Date() })
        .where(eq(stores.id, store.id));
    });
  } catch (err) {
    console.error("[loja] trocar link", err);
    return fail("Este link acabou de ser usado. Tente outro.");
  }
  revalidatePath("/painel", "layout");
  return { ok: true };
}

export async function setStoreImage(
  kind: "avatar" | "banner",
  key: string | null,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (key && !isStoreImageKey(store.id, key, kind))
    return fail("Imagem inválida.");
  const previous = kind === "avatar" ? store.avatarKey : store.bannerKey;
  await withStore(store.id, (tx) =>
    tx
      .update(stores)
      .set(kind === "avatar" ? { avatarKey: key } : { bannerKey: key })
      .where(eq(stores.id, store.id)),
  );
  // Extensão diferente (ou remoção) deixa o arquivo antigo órfão: apaga.
  if (previous && previous !== key)
    await deleteObject(previous).catch(() => undefined);
  revalidatePath("/painel", "layout");
  return { ok: true };
}

/** Marca uma etapa do primeiro uso que não se detecta sozinha (capas, fontes, folha de teste, loja no ar). */
export async function markOnboardingStep(
  key:
    | "materialsDone"
    | "coversDone"
    | "layoutDone"
    | "fontsDone"
    | "testSheetDone"
    | "publishedDone",
): Promise<ActionResult> {
  const { store } = await requireSeller();
  await markOnboarding(store.id, { [key]: true });
  // Convite de mês grátis (§5.4.4): a etapa "Loja no ar" com produto começa o mês grátis.
  if (key === "publishedDone") await startTrialSafely(store.id);
  revalidatePath("/painel", "layout");
  return { ok: true };
}
