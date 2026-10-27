// POST /api/uploads/batches — cria um lote de importação (navegador ou .zip inteiro).
import { createBatch } from "@/lib/upload/arts.server";
import { handle, json, parseBody, sellerOr401 } from "@/lib/upload/http";
import {
  type CreateBatchResponse,
  createBatchBody,
} from "@/lib/upload/schemas";

export const POST = handle(async (request: Request) => {
  const { store } = await sellerOr401();
  const body = await parseBody(request, createBatchBody);
  return json<CreateBatchResponse>(
    { batchId: await createBatch(store.id, body) },
    201,
  );
});
