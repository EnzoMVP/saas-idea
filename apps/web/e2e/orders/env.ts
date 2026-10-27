// Carrega apps/web/.env.local quando o ambiente não traz DATABASE_URL (o seed fala com banco e S3).
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export function loadEnv() {
  const file = resolve(__dirname, "../../.env.local");
  if (!process.env.DATABASE_URL && existsSync(file)) process.loadEnvFile(file);
}
