// Utilitários das rotas /api/uploads/*.
import "server-only";
import type { z } from "zod";
import {
  requireSeller,
  type SellerSession,
  type Store,
} from "@/lib/auth/session";
import type { ApiError } from "./schemas";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function jsonError(status: number, code: string, message: string) {
  return Response.json({ error: code, message } satisfies ApiError, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function json<T>(data: T, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function parseBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new HttpError(400, "invalid_json", "Corpo da requisição inválido.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw new HttpError(
      400,
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
    );
  return parsed.data;
}

/**
 * Vendedora logada com loja. Numa API não faz sentido redirecionar: sem sessão vira 401.
 * (`requireSeller` redireciona/lança; aqui isso é convertido em HttpError.)
 */
export async function sellerOr401(): Promise<SellerSession & { store: Store }> {
  try {
    return await requireSeller();
  } catch {
    throw new HttpError(
      401,
      "unauthorized",
      "Entre na sua conta para enviar capas.",
    );
  }
}

/** Envolve um handler: HttpError → JSON com status; outros erros → 500 genérico. */
export function handle<A extends unknown[]>(
  fn: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError)
        return jsonError(err.status, err.code, err.message);
      console.error("[uploads]", err);
      return jsonError(
        500,
        "internal",
        "Algo deu errado do nosso lado. Tente de novo em instantes.",
      );
    }
  };
}
