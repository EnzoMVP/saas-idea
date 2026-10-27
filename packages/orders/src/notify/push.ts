// Web Push (VAPID) para as inscrições da loja (pesquisa técnica §12).
// Payload no formato "Declarative Web Push" (Safari 18.4+ mostra sem service worker); o
// public/sw.js lê o mesmo JSON no Chrome/Android/Firefox.

import { getSystemDb, schema } from "@capaki/db";
import { and, eq, inArray } from "drizzle-orm";
import webpush from "web-push";

const { pushSubscriptions } = schema;

export interface PushMessage {
  title: string;
  body: string;
  /** Caminho ou URL absoluta aberta ao tocar. */
  url: string;
  /** Agrupa/substitui notificações do mesmo assunto. */
  tag?: string;
}

export function pushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
  );
}

let vapidReady = false;
function ensureVapid(): void {
  if (vapidReady) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:contato@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
    process.env.VAPID_PRIVATE_KEY ?? "",
  );
  vapidReady = true;
}

export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${base}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export function pushPayload(message: PushMessage): string {
  const navigate = absoluteUrl(message.url);
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title: message.title,
      body: message.body,
      navigate,
      ...(message.tag ? { tag: message.tag } : {}),
      lang: "pt-BR",
      dir: "ltr",
    },
  });
}

/** Envia para todas as inscrições ativas da loja. Inscrições vencidas (404/410) são apagadas. */
export async function sendPush(
  storeId: string,
  message: PushMessage,
): Promise<{ sent: number; removed: number }> {
  if (!pushConfigured()) {
    console.log(
      `[push] (sem VAPID) loja ${storeId} · ${message.title}: ${message.body}`,
    );
    return { sent: 0, removed: 0 };
  }
  ensureVapid();
  const db = getSystemDb();
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.storeId, storeId),
        eq(pushSubscriptions.enabled, true),
      ),
    );
  const payload = pushPayload(message);
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 24 * 3600, urgency: "high" },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.id);
        else console.error(`[push] falha ao enviar para ${s.id}`, err);
      }
    }),
  );
  if (gone.length > 0)
    await db
      .delete(pushSubscriptions)
      .where(inArray(pushSubscriptions.id, gone));
  return { sent, removed: gone.length };
}
