// POST /api/uploads/customer — imagem da cliente (público, limitado por IP). Contrato: src/lib/upload/README.md
import { createCustomerUpload } from "@/lib/upload/customer.server";
import { handle, json, parseBody } from "@/lib/upload/http";
import { clientIp } from "@/lib/upload/rate-limit";
import {
  type CreateCustomerUploadResponse,
  createCustomerUploadBody,
} from "@/lib/upload/schemas";

export const POST = handle(async (request: Request) => {
  const body = await parseBody(request, createCustomerUploadBody);
  return json<CreateCustomerUploadResponse>(
    await createCustomerUpload(body, clientIp(request.headers)),
    201,
  );
});
