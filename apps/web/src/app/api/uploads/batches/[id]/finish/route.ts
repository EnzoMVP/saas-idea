// POST /api/uploads/batches/{id}/finish — o navegador terminou de enviar o lote.
import { z } from "zod";
import { batchStatus, finishBatch } from "@/lib/upload/arts.server";
import {
  HttpError,
  handle,
  json,
  parseBody,
  sellerOr401,
} from "@/lib/upload/http";
import { finishBatchBody } from "@/lib/upload/schemas";

export const POST = handle(
  async (
    request: Request,
    ctx: RouteContext<"/api/uploads/batches/[id]/finish">,
  ) => {
    const { store } = await sellerOr401();
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success)
      throw new HttpError(404, "not_found", "Envio não encontrado.");
    const body = await parseBody(request, finishBatchBody);
    await finishBatch(store.id, id, body);
    return json(await batchStatus(store.id, id));
  },
);
