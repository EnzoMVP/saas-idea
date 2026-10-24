// Regras puras do painel admin (sem I/O): validação de formulários e cálculo de ajuste de saldo.

export const REASON_MIN_LENGTH = 5;
export const REASON_MAX_LENGTH = 500;
/** Teto de segurança para um único ajuste manual (evita digitar um zero a mais). */
export const MAX_ADJUSTMENT = 10_000;

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export type ParseResult<T, K extends string> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors<K> };

type FormLike = { get(name: string): FormDataEntryValue | null };

function text(form: FormLike, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export function validateReason(reason: string): string | undefined {
  if (reason.length < REASON_MIN_LENGTH) {
    return `Escreva o motivo (mínimo de ${REASON_MIN_LENGTH} caracteres).`;
  }
  if (reason.length > REASON_MAX_LENGTH) {
    return `O motivo pode ter até ${REASON_MAX_LENGTH} caracteres.`;
  }
  return undefined;
}

export interface CreditAdjustmentInput {
  /** Positivo adiciona, negativo remove créditos do saldo. */
  delta: number;
  reason: string;
}

/**
 * Lê o formulário de ajuste manual. Campos: `direction` ("add" | "remove"), `amount` (inteiro > 0), `reason`.
 */
export function parseCreditAdjustment(
  form: FormLike,
): ParseResult<CreditAdjustmentInput, "amount" | "reason" | "direction"> {
  const errors: FieldErrors<"amount" | "reason" | "direction"> = {};
  const direction = text(form, "direction");
  if (direction !== "add" && direction !== "remove") {
    errors.direction = "Escolha se vai adicionar ou remover créditos.";
  }
  const rawAmount = text(form, "amount");
  const amount = /^\d+$/.test(rawAmount) ? Number(rawAmount) : Number.NaN;
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    errors.amount = "Informe uma quantidade inteira maior que zero.";
  } else if (amount > MAX_ADJUSTMENT) {
    errors.amount = `Máximo de ${MAX_ADJUSTMENT.toLocaleString("pt-BR")} créditos por ajuste.`;
  }
  const reason = text(form, "reason");
  const reasonError = validateReason(reason);
  if (reasonError) errors.reason = reasonError;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { delta: direction === "remove" ? -amount : amount, reason },
  };
}

export interface StoreStatusInput {
  status: "active" | "suspended";
  reason: string;
}

/** Formulário de suspender/reativar: `status` desejado + `reason` obrigatório. */
export function parseStoreStatusChange(
  form: FormLike,
): ParseResult<StoreStatusInput, "status" | "reason"> {
  const errors: FieldErrors<"status" | "reason"> = {};
  const status = text(form, "status");
  if (status !== "active" && status !== "suspended") {
    errors.status = "Status inválido.";
  }
  const reason = text(form, "reason");
  const reasonError = validateReason(reason);
  if (reasonError) errors.reason = reasonError;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { status: status as StoreStatusInput["status"], reason },
  };
}

export type BalanceAfterAdjustment =
  | { ok: true; balance: number; reserved: number }
  | { ok: false; error: string };

/**
 * Novo saldo depois de um ajuste manual. O ajuste mexe só no saldo total; nunca deixa o saldo
 * ficar abaixo do reservado (créditos presos a pedidos aguardando aprovação) nem negativo.
 */
export function applyAdjustment(
  balance: number,
  reserved: number,
  delta: number,
): BalanceAfterAdjustment {
  if (!Number.isSafeInteger(delta) || delta === 0) {
    return {
      ok: false,
      error: "O ajuste precisa ser um inteiro diferente de zero.",
    };
  }
  const next = balance + delta;
  if (next < reserved) {
    const removable = Math.max(0, balance - reserved);
    return {
      ok: false,
      error: `Só é possível remover até ${removable} crédito(s): ${reserved} estão reservados para pedidos aguardando aprovação.`,
    };
  }
  return { ok: true, balance: next, reserved };
}

/** Normaliza a busca da lista de lojas (?q=). */
export function normalizeSearch(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim().slice(0, 100);
}
