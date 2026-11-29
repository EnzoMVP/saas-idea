// Aviso de erro (§9) contra o Postgres local: erros viram UM resumo por rodada, não repetem, e nada sai sem
// ADMIN_EMAILS.
import { getSystemDb, schema } from "@capaki/db";
import { like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailMessage } from "./notify/email";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const { errorDigestMessage, groupErrors, recordError, runErrorDigest } =
  await import("./index");
const { setEmailSender } = await import("./notify/email");

const db = getSystemDb();
const { errorEvents } = schema;
const TAG = `teste-erro-${Date.now()}`;
const sent: EmailMessage[] = [];

beforeEach(() => {
  sent.length = 0;
  setEmailSender({
    async send(m) {
      sent.push(m);
    },
  });
  process.env.ADMIN_EMAILS = "dono@example.com";
});

afterAll(async () => {
  setEmailSender(undefined);
  delete process.env.ADMIN_EMAILS;
  await db.delete(errorEvents).where(like(errorEvents.location, `${TAG}%`));
});

describe("avisos de erro", () => {
  it("um resumo por rodada, sem repetir", async () => {
    const boom = Object.assign(new Error("falhou ao gerar PDF"), {
      digest: "123",
    });
    await recordError({
      source: "worker",
      location: `${TAG}-pdf`,
      error: boom,
    });
    await recordError({
      source: "worker",
      location: `${TAG}-pdf`,
      error: boom,
    });
    await recordError({ source: "web", location: `${TAG}-rota`, error: "x" });
    const res = await runErrorDigest();
    expect(res.sent).toBeGreaterThanOrEqual(3);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toEqual(["dono@example.com"]);
    expect(sent[0]?.text).toContain(`${TAG}-pdf — 2x`);
    expect(sent[0]?.text).toContain("falhou ao gerar PDF");

    sent.length = 0;
    await runErrorDigest();
    expect(sent).toEqual([]);
  });

  it("sem ADMIN_EMAILS não manda nem marca", async () => {
    delete process.env.ADMIN_EMAILS;
    await recordError({ source: "web", location: `${TAG}-sem`, error: "y" });
    expect(await runErrorDigest()).toEqual({ sent: 0 });
    const rows = await db
      .select()
      .from(errorEvents)
      .where(like(errorEvents.location, `${TAG}-sem`));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.notifiedAt).toBeNull();
  });
});

describe("groupErrors / errorDigestMessage", () => {
  const at = (m: number) => new Date(2026, 10, 29, 10, m);
  it("agrupa iguais, mais frequente primeiro, e limita a lista", () => {
    const events = [
      { source: "web", location: "GET /a", message: "m1", createdAt: at(1) },
      { source: "web", location: "GET /b", message: "m2", createdAt: at(2) },
      { source: "web", location: "GET /b", message: "m2", createdAt: at(3) },
    ];
    const g = groupErrors(events);
    expect(g.map((x) => [x.location, x.count])).toEqual([
      ["GET /b", 2],
      ["GET /a", 1],
    ]);
    expect(g[0]?.first).toEqual(at(2));
    expect(g[0]?.last).toEqual(at(3));
    const many = groupErrors(
      Array.from({ length: 12 }, (_, i) => ({
        source: "worker",
        location: `t${i}`,
        message: "m",
        createdAt: at(i),
      })),
    );
    const msg = errorDigestMessage(many);
    expect(msg.subject).toBe("Capricha: 12 erro(s) no servidor");
    expect(msg.text).toContain("e mais 2 tipo(s)");
  });
});
