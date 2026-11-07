// Ajudantes do tutorial guiado (spec §6.2.1) para os testes do painel.
// Testes que não são do tutorial desligam ele direto no banco (mesmo DATABASE_URL do servidor de teste).
import { deflateSync } from "node:zlib";
import { getSystemDb, schema } from "@capaki/db";
import { expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";

/**
 * Primeira compra (spec §5.4.1): a loja só é criada depois do pacote pago. No servidor de teste o
 * Mercado Pago não está configurado, então o pagamento é aprovado pelo botão de simulação.
 */
export async function buyFirstPack(
  page: Page,
  packName = "Popular",
): Promise<void> {
  await expect(page.getByText("Escolha seu pacote de créditos")).toBeVisible();
  await page.getByRole("button", { name: `Comprar ${packName}` }).click();
  await expect(
    page.getByRole("heading", { name: "Aguardando pagamento" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Simular pagamento aprovado" })
    .click();
  await expect(page.getByLabel("Nome da loja")).toBeVisible({
    timeout: 15_000,
  });
}

/** Desliga o tutorial da loja (como uma loja antiga): o painel fica livre para o resto do teste. */
export async function disableTour(slug: string): Promise<void> {
  await getSystemDb()
    .update(schema.stores)
    .set({ tour: null })
    .where(eq(schema.stores.slug, slug));
}

/** Espera o worker preparar a primeira capa da loja (o editor de modelo só lista capas prontas). */
export async function waitCoverReady(slug: string, timeoutMs = 180_000) {
  const db = getSystemDb();
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const [row] = await db
      .select({ id: schema.coverArts.id })
      .from(schema.coverArts)
      .innerJoin(schema.stores, eq(schema.stores.id, schema.coverArts.storeId))
      .where(
        and(eq(schema.stores.slug, slug), eq(schema.coverArts.status, "ready")),
      )
      .limit(1);
    if (row) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("capa não ficou pronta (worker rodando?)");
}

/** PNG RGB liso (sem dependências), para subir como capa. */
export function solidPng(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = (crcTable[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // profundidade
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = 0xe8;
    row[2 + x * 3] = 0xa0;
    row[3 + x * 3] = 0xb4;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Primeiro passo de quem vai criar a loja (§5.4.1): e-mail e WhatsApp em /comecar, que leva ao cadastro. */
export async function leaveContact(page: Page, email: string): Promise<void> {
  await page.goto("/comecar");
  await page.getByLabel("Seu e-mail").fill(email);
  await page.getByLabel("Seu WhatsApp").fill("11988887777");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/cadastro/, { timeout: 60_000 });
  await expect(page.getByLabel("E-mail")).toHaveValue(email);
}
