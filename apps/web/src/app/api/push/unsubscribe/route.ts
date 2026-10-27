import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { removePushSubscription } from "@/lib/notifications/subscriptions";

const bodySchema = z.object({ endpoint: z.url().max(2048) });

export async function POST(request: NextRequest): Promise<Response> {
  const session = await requireSeller();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "invalid_endpoint" }, { status: 400 });
  await removePushSubscription(session.store.id, parsed.data.endpoint);
  return Response.json({ ok: true });
}
