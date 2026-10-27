import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id } from "./_shared";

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
    storeId: uuid("store_id").notNull(),
    action: text("action").$type<AdminAction>().notNull(),
    reason: text("reason").notNull(),
    /** user id do admin. */
    actor: text("actor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("admin_audit_log_store_idx").on(t.storeId, t.createdAt)],
).enableRLS();
