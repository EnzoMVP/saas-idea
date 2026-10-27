import { index, pgTable, text } from "drizzle-orm/pg-core";
import { createdAt, id, storeId } from "./_shared";
import { stores } from "./stores";

export const ADMIN_ACTIONS = ["suspend", "reactivate"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

/**
 * Registro das ações administrativas sobre lojas (suspender/reativar), com motivo.
 * Só o admin lê/escreve (conexão de sistema). RLS ligado sem política: o papel de runtime
 * (app_rt) não enxerga nenhuma linha. Ajustes de crédito ficam no `credit_ledger`.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    action: text("action").$type<AdminAction>().notNull(),
    reason: text("reason").notNull(),
    /** user id do admin. */
    actor: text("actor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("admin_audit_log_store_idx").on(t.storeId, t.createdAt)],
).enableRLS();
