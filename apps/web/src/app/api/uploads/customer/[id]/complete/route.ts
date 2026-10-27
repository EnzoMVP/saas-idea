// POST /api/uploads/customer/{id}/complete — o PUT terminou: enfileira o processamento.
import { z } from "zod";
import { completeCustomerUpload } from "@/lib/upload/customer.server";
import { HttpError, handle, json } from "@/lib/upload/http";

export const POST = handle(
  async (
    _request: Request,
    ctx: RouteContext<"/api/uploads/customer/[id]/complete">,
  ) => {
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success)
      throw new HttpError(404, "not_found", "Imagem não encontrada.");
    return json(await completeCustomerUpload(id));
  },
);
