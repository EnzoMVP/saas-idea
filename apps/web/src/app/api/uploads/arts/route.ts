// POST /api/uploads/arts — cria (ou retoma) capas e devolve URLs assinadas para o PUT direto ao armazenamento.
import { createArts } from "@/lib/upload/arts.server";
import { handle, json, parseBody, sellerOr401 } from "@/lib/upload/http";
import { type CreateArtsResponse, createArtsBody } from "@/lib/upload/schemas";

export const POST = handle(async (request: Request) => {
  const { store } = await sellerOr401();
  const body = await parseBody(request, createArtsBody);
  return json<CreateArtsResponse>({
    results: await createArts(store.id, body),
  });
});
