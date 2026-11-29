// Aviso de erro ao dono da plataforma (spec §9): o site (`instrumentation.ts`) e o worker gravam cada erro do
// servidor em `error_events`; a cada 10 min o worker manda UM e-mail para ADMIN_EMAILS com o resumo do que ainda
// não foi avisado (agrupado por onde aconteceu e mensagem). Sem enxurrada: no máximo um e-mail por rodada.

import { getSystemDb, schema } from "@capaki/db";
import { and, inArray, isNull, lt, sql } from "drizzle-orm";
import { sendEmail, simpleEmailHtml } from "./notify/email";
import { ownerAlertRecipients } from "./owner-alerts";

const { errorEvents } = schema;

/** Eventos guardados por este tempo (depois, apagados). */
export const ERROR_EVENT_RETENTION_DAYS = 30;
/** Grupos listados no e-mail (o resto vira "e mais N"). */
const MAX_GROUPS = 10;

export type ErrorSource = "web" | "worker";

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** Grava um erro. Nunca lança: falhar ao registrar não pode derrubar quem chamou. */
export async function recordError(input: {
  source: ErrorSource;
  location: string;
  error: unknown;
}): Promise<void> {
  try {
    const err = input.error;
    const message =
      err instanceof Error ? err.message || err.name : String(err ?? "erro");
    const digest =
      typeof err === "object" && err !== null && "digest" in err
        ? String((err as { digest: unknown }).digest)
        : null;
    const stack = err instanceof Error ? err.stack : undefined;
    const detail = [digest ? `digest ${digest}` : "", stack ?? ""]
      .filter(Boolean)
      .join("\n");
    await getSystemDb()
      .insert(errorEvents)
      .values({
        source: input.source,
        location: clip(input.location, 300),
        message: clip(message, 1000),
        detail: detail ? clip(detail, 4000) : null,
      });
  } catch (e) {
    console.error("[avisos de erro] não consegui registrar o erro", e);
  }
}

export interface ErrorGroup {
  source: string;
  location: string;
  message: string;
  count: number;
  first: Date;
  last: Date;
}

/** Agrupa eventos iguais (mesma origem, lugar e mensagem), do mais frequente para o menos. Puro (testado). */
export function groupErrors(
  events: {
    source: string;
    location: string;
    message: string;
    createdAt: Date;
  }[],
): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();
  for (const e of events) {
    const k = `${e.source}\u0000${e.location}\u0000${e.message}`;
    const g = groups.get(k);
    if (g) {
      g.count++;
      if (e.createdAt < g.first) g.first = e.createdAt;
      if (e.createdAt > g.last) g.last = e.createdAt;
    } else
      groups.set(k, {
        source: e.source,
        location: e.location,
        message: e.message,
        count: 1,
        first: e.createdAt,
        last: e.createdAt,
      });
  }
  return [...groups.values()].sort(
    (a, b) => b.count - a.count || b.last.getTime() - a.last.getTime(),
  );
}

const SOURCE_LABEL: Record<string, string> = {
  web: "Site",
  worker: "Tarefa do worker",
};

/** Assunto e corpo do resumo. Puro (testado). */
export function errorDigestMessage(groups: ErrorGroup[]): {
  subject: string;
  text: string;
} {
  const total = groups.reduce((n, g) => n + g.count, 0);
  const shown = groups.slice(0, MAX_GROUPS);
  const lines = shown.map(
    (g) =>
      `• ${SOURCE_LABEL[g.source] ?? g.source} · ${g.location} — ${g.count}x\n  ${clip(g.message, 300)}`,
  );
  if (groups.length > shown.length)
    lines.push(`… e mais ${groups.length - shown.length} tipo(s) de erro.`);
  return {
    subject: `Capricha: ${total} erro(s) no servidor`,
    text: [
      `Nos últimos minutos o servidor registrou ${total} erro(s):`,
      lines.join("\n\n"),
      "Os detalhes técnicos ficam na tabela error_events e nos logs (docker compose logs web worker).",
    ].join("\n\n"),
  };
}

/** Uma rodada: manda o resumo do que falta, marca como avisado e apaga os antigos. Sem ADMIN_EMAILS, só limpa. */
export async function runErrorDigest(
  opts: { now?: Date } = {},
): Promise<{ sent: number }> {
  const db = getSystemDb();
  const now = opts.now ?? new Date();
  await db
    .delete(errorEvents)
    .where(
      lt(
        errorEvents.createdAt,
        new Date(now.getTime() - ERROR_EVENT_RETENTION_DAYS * 86_400_000),
      ),
    );
  const to = ownerAlertRecipients();
  if (to.length === 0) return { sent: 0 };
  const pending = await db
    .select({
      id: errorEvents.id,
      source: errorEvents.source,
      location: errorEvents.location,
      message: errorEvents.message,
      createdAt: errorEvents.createdAt,
    })
    .from(errorEvents)
    .where(isNull(errorEvents.notifiedAt))
    .orderBy(errorEvents.createdAt)
    .limit(1000);
  if (pending.length === 0) return { sent: 0 };
  const msg = errorDigestMessage(groupErrors(pending));
  await sendEmail({
    to,
    subject: msg.subject,
    text: msg.text,
    html: simpleEmailHtml({ title: msg.subject, body: msg.text }),
  });
  await db
    .update(errorEvents)
    .set({ notifiedAt: sql`now()` })
    .where(
      and(
        inArray(
          errorEvents.id,
          pending.map((p) => p.id),
        ),
        isNull(errorEvents.notifiedAt),
      ),
    );
  return { sent: pending.length };
}
