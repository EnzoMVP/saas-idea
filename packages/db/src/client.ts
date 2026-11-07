import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const DEFAULT_OWNER_URL = "postgres://app:app@localhost:5432/app";
const DEFAULT_RUNTIME_URL = "postgres://app_rt:app_rt@localhost:5432/app";

let systemDb: Db | undefined;
let runtimeDb: Db | undefined;

/**
 * Conexão de sistema (dono das tabelas, ignora RLS). Só para: worker, admin, webhooks,
 * resolução de slug da loja pública e migrações. Nunca use em código que atende a vendedora.
 */
export function getSystemDb(): Db {
  systemDb ??= drizzle(
    postgres(process.env.DATABASE_URL ?? DEFAULT_OWNER_URL, { max: 5 }),
    { schema },
  );
  return systemDb;
}

function getRuntimeDb(): Db {
  runtimeDb ??= drizzle(
    postgres(process.env.DATABASE_RUNTIME_URL ?? DEFAULT_RUNTIME_URL, {
      max: 10,
    }),
    { schema },
  );
  return runtimeDb;
}

/**
 * Executa `fn` numa transação isolada na loja: o RLS só deixa ver/alterar linhas com este store_id.
 * Todo acesso a dados de loja feito em nome da vendedora ou da cliente passa por aqui.
 */
export async function withStore<T>(
  storeId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return getRuntimeDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.store_id', ${storeId}, true)`);
    return fn(tx);
  });
}

/**
 * Transação em nome de uma usuária ainda sem loja (compra do primeiro pacote, §5.4.1): o RLS só deixa
 * ver/alterar os pagamentos sem loja dela. Com `storeId`, também abre o contexto da loja (criação da
 * loja: os pagamentos dela passam para a loja nova na mesma transação).
 */
export async function withUser<T>(
  userId: string,
  fn: (tx: Tx) => Promise<T>,
  options: { storeId?: string } = {},
): Promise<T> {
  return getRuntimeDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    if (options.storeId)
      await tx.execute(
        sql`select set_config('app.store_id', ${options.storeId}, true)`,
      );
    return fn(tx);
  });
}
