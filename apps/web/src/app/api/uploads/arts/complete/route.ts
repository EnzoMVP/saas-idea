// POST /api/uploads/arts/complete — confirma os PUTs e enfileira `cover-art.process`.
import { completeArts } from "@/lib/upload/arts.server";
import { handle, json, parseBody, sellerOr401 } from "@/lib/upload/http";
import {
  type CompleteArtsResponse,
  completeArtsBody,
} from "@/lib/upload/schemas";

export const POST = handle(async (request: Request) => {
  const { store } = await sellerOr401();
  const { artIds } = await parseBody(request, completeArtsBody);
  return json<CompleteArtsResponse>({
    results: await completeArts(store.id, artIds),
  });
});
