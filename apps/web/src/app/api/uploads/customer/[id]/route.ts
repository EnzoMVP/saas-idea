// GET /api/uploads/customer/{id} — status da imagem da cliente (+ URL web e tamanho quando pronta).
import { z } from "zod";
import { customerUploadStatus } from "@/lib/upload/customer.server";
import { HttpError, handle, json } from "@/lib/upload/http";

export const GET = handle(
  async (
    _request: Request,
    ctx: RouteContext<"/api/uploads/customer/[id]">,
  ) => {
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success)
      throw new HttpError(404, "not_found", "Imagem não encontrada.");
    return json(await customerUploadStatus(id));
  },
);
