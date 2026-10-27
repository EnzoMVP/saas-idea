// Integração real (Postgres + armazenamento S3 do worktree): a tarefa diária apaga a conta encerrada há 30 dias.
import { getSystemDb, schema } from "@capaki/db";
import { addDays } from "@capaki/domain";
import { JOB_NAMES } from "@capaki/queue";
import {
  deletePrefix,
  ensureBucket,
  keys,
  objectExists,
  putObject,
} from "@capaki/storage";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { deleteClosedStoresJob } from "./delete-closed-stores";

const { stores, products, user } = schema;
const enabled = Boolean(process.env.DATABASE_URL && process.env.S3_BUCKET);

it("é uma tarefa periódica registrada na fila", () => {
  expect(JOB_NAMES).toContain(deleteClosedStoresJob.name);
  expect(deleteClosedStoresJob.cron).toBeTruthy();
});

describe.skipIf(!enabled)("conta encerrada (integração)", () => {
  const db = getSystemDb();
  const tag = `close${Date.now()}`;
  const created: string[] = [];

  async function store(suffix: string, closedAt: Date | null) {
    const ownerUserId = `${tag}-${suffix}`;
    await db.insert(user).values({
      id: ownerUserId,
      name: "Vendedora",
      email: `${ownerUserId}@example.com`,
    });
    const [s] = await db
      .insert(stores)
      .values({
        ownerUserId,
        slug: `${tag}-${suffix}`,
        name: "Teste",
        whatsapp: "5511900000000",
        closedAt,
      })
      .returning();
    if (!s) throw new Error("loja");
    created.push(s.id);
    await db
      .insert(products)
      .values({ storeId: s.id, name: "Agenda", kind: "agenda" });
    const key = keys.artWeb(s.id, "arte");
    await putObject(key, new Uint8Array([1, 2, 3]), "image/webp");
    return { id: s.id, ownerUserId, key };
  }

  afterAll(async () => {
    for (const id of created) await deletePrefix(`${keys.storePrefix(id)}/`);
    if (created.length)
      await db.delete(stores).where(inArray(stores.id, created));
    await db
      .delete(user)
      .where(inArray(user.id, [`${tag}-due`, `${tag}-recent`, `${tag}-open`]));
  });

  it("apaga a vencida (arquivos, banco e usuária) e deixa as outras", async () => {
    await ensureBucket();
    const now = new Date();
    const due = await store("due", addDays(now, -30.5));
    const recent = await store("recent", addDays(now, -10));
    const open = await store("open", null);

    await deleteClosedStoresJob.handler({}, "job-1");

    expect(await objectExists(due.key)).toBe(false);
    expect(
      await db.select().from(stores).where(eq(stores.id, due.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(products).where(eq(products.storeId, due.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(user).where(eq(user.id, due.ownerUserId)),
    ).toHaveLength(0);

    for (const s of [recent, open]) {
      expect(await objectExists(s.key)).toBe(true);
      expect(
        await db.select().from(stores).where(eq(stores.id, s.id)),
      ).toHaveLength(1);
      expect(
        await db.select().from(user).where(eq(user.id, s.ownerUserId)),
      ).toHaveLength(1);
    }
  });
});
