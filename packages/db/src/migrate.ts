// Cria o papel de runtime (app_rt), aplica as migrações e concede permissões.

import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL ?? "postgres://app:app@localhost:5432/app";
const runtimePassword = process.env.RUNTIME_DB_PASSWORD ?? "app_rt";

const client = postgres(url, { max: 1, onnotice: () => {} });

await client.unsafe(`
  DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_rt') THEN
      CREATE ROLE app_rt LOGIN PASSWORD '${runtimePassword.replaceAll("'", "''")}';
    END IF;
  END $$;
`);

await migrate(drizzle(client), {
  // fileURLToPath decodifica o caminho (ex.: "ç" em pastas com acento) e trata a letra do drive no Windows.
  migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
});

await client.unsafe(`
  GRANT USAGE ON SCHEMA public TO app_rt;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_rt;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rt;
`);

await client.end();
console.log("migrações aplicadas");
