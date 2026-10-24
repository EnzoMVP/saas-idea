// POST /api/uploads/zip/sign — `signRequest` do @uppy/aws-s3 para o .zip inteiro (multipart retomável).
import { signZipRequest } from "@/lib/upload/arts.server";
import { handle, json, parseBody, sellerOr401 } from "@/lib/upload/http";
import { type SignZipResponse, signZipBody } from "@/lib/upload/schemas";

export const POST = handle(async (request: Request) => {
  const { store } = await sellerOr401();
  const body = await parseBody(request, signZipBody);
  return json<SignZipResponse>(await signZipRequest(store.id, body));
});
