// Inscrições de Web Push da vendedora (uma por navegador/aparelho).
import "server-only";
import { getSystemDb, schema, withStore } from "@capaki/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

const { pushSubscriptions } = schema;

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(2048),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(4).max(256),
  }),
});

export async function savePushSubscription(input: {
  storeId: string;
  userId: string;
  subscription: z.infer<typeof pushSubscriptionSchema>;
  userAgent: string | null;
}): Promise<void> {
  const { endpoint, keys } = input.subscription;
  // O endpoint é do navegador: se ele já estava ligado a outra conta, passa para esta.
  await getSystemDb()
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint));
  await withStore(input.storeId, (tx) =>
    tx.insert(pushSubscriptions).values({
      storeId: input.storeId,
      userId: input.userId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: input.userAgent?.slice(0, 300) ?? null,
    }),
  );
}

export async function removePushSubscription(
  storeId: string,
  endpoint: string,
): Promise<void> {
  await withStore(storeId, (tx) =>
    tx
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.storeId, storeId),
          eq(pushSubscriptions.endpoint, endpoint),
        ),
      ),
  );
}
