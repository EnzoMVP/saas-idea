// POST /api/uploads/zip/complete — o .zip terminou de subir: enfileira `import.zip`.
import { batchStatus, completeZip } from "@/lib/upload/arts.server";
import { handle, json, parseBody, sellerOr401 } from "@/lib/upload/http";
import { completeZipBody } from "@/lib/upload/schemas";

export const POST = handle(async (request: Request) => {
  const { store } = await sellerOr401();
  const { batchId } = await parseBody(request, completeZipBody);
  await completeZip(store.id, batchId);
  return json(await batchStatus(store.id, batchId));
});
