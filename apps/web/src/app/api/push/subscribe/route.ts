import type { NextRequest } from "next/server";
import { requireSeller } from "@/lib/auth/session";
import {
  pushSubscriptionSchema,
  savePushSubscription,
} from "@/lib/notifications/subscriptions";

export async function POST(request: NextRequest): Promise<Response> {
  const session = await requireSeller();
  const parsed = pushSubscriptionSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return Response.json({ error: "invalid_subscription" }, { status: 400 });
  await savePushSubscription({
    storeId: session.store.id,
    userId: session.userId,
    subscription: parsed.data,
    userAgent: request.headers.get("user-agent"),
  });
  return Response.json({ ok: true });
}
