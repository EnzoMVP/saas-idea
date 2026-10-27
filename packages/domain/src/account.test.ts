import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DELETION_GRACE_DAYS,
  accountDeletionCutoff,
  accountDeletionDueAt,
  CLOSE_ACCOUNT_CONFIRMATION_WORD,
  canReopenAccount,
  daysUntilAccountDeletion,
  isAccountDeletionDue,
  isCloseAccountConfirmed,
  isStoreOnline,
  PAYMENT_RECORD_RETENTION_YEARS,
  paymentRecordPurgeCutoff,
} from "./index";

const DAY = 24 * 60 * 60 * 1000;
const closedAt = new Date("2026-10-01T12:00:00Z");

describe("loja no ar", () => {
  it("só fica no ar ativa e não encerrada", () => {
    expect(isStoreOnline({ status: "active", closedAt: null })).toBe(true);
    expect(isStoreOnline({ status: "suspended", closedAt: null })).toBe(false);
    expect(isStoreOnline({ status: "active", closedAt })).toBe(false);
    expect(isStoreOnline({ status: "suspended", closedAt })).toBe(false);
  });
});

describe("prazo de exclusão da conta encerrada", () => {
  it("é de 30 dias", () => {
    expect(ACCOUNT_DELETION_GRACE_DAYS).toBe(30);
    expect(accountDeletionDueAt(closedAt).toISOString()).toBe(
      "2026-10-31T12:00:00.000Z",
    );
  });

  it("vence exatamente no 30º dia", () => {
    const due = accountDeletionDueAt(closedAt);
    expect(isAccountDeletionDue(closedAt, new Date(due.getTime() - 1))).toBe(
      false,
    );
    expect(isAccountDeletionDue(closedAt, due)).toBe(true);
    expect(isAccountDeletionDue(closedAt, new Date(due.getTime() + DAY))).toBe(
      true,
    );
    expect(isAccountDeletionDue(null, due)).toBe(false);
  });

  it("reabrir só enquanto encerrada e dentro do prazo", () => {
    const due = accountDeletionDueAt(closedAt);
    expect(canReopenAccount(closedAt, closedAt)).toBe(true);
    expect(canReopenAccount(closedAt, new Date(due.getTime() - 1))).toBe(true);
    expect(canReopenAccount(closedAt, due)).toBe(false);
    expect(canReopenAccount(null, closedAt)).toBe(false);
  });

  it("o corte da varredura é agora menos 30 dias (coerente com o vencimento)", () => {
    const now = new Date("2026-11-15T08:00:00Z");
    const cutoff = accountDeletionCutoff(now);
    expect(cutoff.toISOString()).toBe("2026-10-16T08:00:00.000Z");
    expect(isAccountDeletionDue(cutoff, now)).toBe(true);
    expect(isAccountDeletionDue(new Date(cutoff.getTime() + 1), now)).toBe(
      false,
    );
  });

  it("dias restantes arredondam para cima e param em zero", () => {
    expect(daysUntilAccountDeletion(closedAt, closedAt)).toBe(30);
    expect(
      daysUntilAccountDeletion(closedAt, new Date(closedAt.getTime() + 1)),
    ).toBe(30);
    expect(
      daysUntilAccountDeletion(closedAt, new Date(closedAt.getTime() + DAY)),
    ).toBe(29);
    expect(
      daysUntilAccountDeletion(
        closedAt,
        new Date(closedAt.getTime() + 29.5 * DAY),
      ),
    ).toBe(1);
    expect(
      daysUntilAccountDeletion(closedAt, accountDeletionDueAt(closedAt)),
    ).toBe(0);
    expect(
      daysUntilAccountDeletion(
        closedAt,
        new Date(closedAt.getTime() + 40 * DAY),
      ),
    ).toBe(0);
  });
});

describe("confirmação do encerramento", () => {
  it("aceita a palavra sem diferenciar maiúsculas nem espaços nas pontas", () => {
    expect(CLOSE_ACCOUNT_CONFIRMATION_WORD).toBe("ENCERRAR");
    expect(isCloseAccountConfirmed("ENCERRAR")).toBe(true);
    expect(isCloseAccountConfirmed("  encerrar ")).toBe(true);
    expect(isCloseAccountConfirmed("Encerrar")).toBe(true);
  });

  it("recusa qualquer outra coisa", () => {
    expect(isCloseAccountConfirmed("")).toBe(false);
    expect(isCloseAccountConfirmed("encerra")).toBe(false);
    expect(isCloseAccountConfirmed("ENCERRAR CONTA")).toBe(false);
    expect(isCloseAccountConfirmed("sim")).toBe(false);
  });
});

describe("registros de compra de créditos", () => {
  it("ficam guardados por 5 anos", () => {
    expect(PAYMENT_RECORD_RETENTION_YEARS).toBe(5);
    expect(
      paymentRecordPurgeCutoff(new Date("2031-03-10T10:00:00Z")).toISOString(),
    ).toBe("2026-03-10T10:00:00.000Z");
  });
});
