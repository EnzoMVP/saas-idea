import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  pgPolicy,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** Papel usado pela aplicação em tempo de execução (não é dono das tabelas, então RLS se aplica). */
export const RUNTIME_ROLE = "app_rt";

export const id = () => uuid("id").primaryKey().defaultRandom();

export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/**
 * Coluna de loja + política de isolamento. Toda tabela de dados de loja usa as duas.
 * FK para stores com cascata (apagar a loja apaga os dados dela). Recebe a coluna em vez de importar
 * `stores` aqui: stores.ts importa este arquivo, e o ciclo quebraria o drizzle-kit.
 */
export const storeId = (storesId: () => AnyPgColumn) =>
  uuid("store_id").notNull().references(storesId, { onDelete: "cascade" });

export const tenantPolicy = (column = "store_id") =>
  pgPolicy("tenant_isolation", {
    for: "all",
    to: RUNTIME_ROLE,
    using: sql.raw(
      `${column} = nullif(current_setting('app.store_id', true), '')::uuid`,
    ),
    withCheck: sql.raw(
      `${column} = nullif(current_setting('app.store_id', true), '')::uuid`,
    ),
  });
