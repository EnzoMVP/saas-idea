// GET /api/uploads/batches/{id} — progresso e relatório do lote (a tela consulta a cada poucos segundos).
import { z } from "zod";
import { batchStatus } from "@/lib/upload/arts.server";
import { HttpError, handle, json, sellerOr401 } from "@/lib/upload/http";

export const GET = handle(
  async (_request: Request, ctx: RouteContext<"/api/uploads/batches/[id]">) => {
    const { store } = await sellerOr401();
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success)
      throw new HttpError(404, "not_found", "Envio não encontrado.");
    return json(await batchStatus(store.id, id));
  },
);
