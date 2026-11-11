// Saúde da plataforma para um monitor externo gratuito (ex.: UptimeRobot) e para o healthcheck do Docker.
// 200 = site e banco no ar e worker vivo; 503 = algo parado. Não expõe dados: só o nome do que falhou.
import { getSystemDb } from "@capaki/db";
import { sql } from "drizzle-orm";

// cron.subscriptions roda a cada 30 min (§5.5): sem conclusão há 75 min, o worker parou.
const WORKER_MAX_SILENCE_MIN = 75;

export async function GET() {
  const failures: string[] = [];
  try {
    const rows = await getSystemDb().execute<{ minutes: number | null }>(
      sql`select extract(epoch from now() - max(completed_on)) / 60 as minutes
          from pgboss.job where name = 'cron.subscriptions' and state = 'completed'`,
    );
    const minutes = rows[0]?.minutes;
    if (minutes == null || Number(minutes) > WORKER_MAX_SILENCE_MIN)
      failures.push("worker");
  } catch (err) {
    console.error("[saude] banco indisponível", err);
    failures.push("banco");
  }
  return Response.json(
    { ok: failures.length === 0, falhas: failures },
    {
      status: failures.length === 0 ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
