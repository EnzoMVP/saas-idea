"use client";
// Cliente do Better Auth para os formulários de login/cadastro/senha e o botão "Sair".
import { adminClient, inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "./server";

export const authClient = createAuthClient({
  plugins: [adminClient(), inferAdditionalFields<typeof auth>()],
});

/** Mensagens em português para os códigos de erro mais comuns do Better Auth. */
export function authErrorMessage(
  error: { code?: string; message?: string; status?: number } | null,
): string {
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "E-mail ou senha incorretos.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Já existe uma conta com este e-mail. Tente entrar.";
    case "PASSWORD_TOO_SHORT":
      return "A senha precisa ter pelo menos 8 caracteres.";
    case "PASSWORD_TOO_LONG":
      return "A senha é longa demais.";
    case "INVALID_EMAIL":
      return "Confira o e-mail digitado.";
    case "INVALID_TOKEN":
      return "Este link expirou ou já foi usado. Peça um novo.";
    case "BANNED_USER":
      return "Esta conta está bloqueada. Fale com o suporte.";
    case "CREDENTIAL_ACCOUNT_NOT_FOUND":
      return "Esta conta entra com o Google. Use o botão do Google.";
    case "MISSING_RESPONSE":
    case "VERIFICATION_FAILED":
      return "Não conseguimos confirmar que você não é um robô. Espere uns segundos e tente de novo.";
  }
  if (error?.status === 429)
    return "Muitas tentativas. Espere um minuto e tente de novo.";
  return "Algo deu errado. Tente de novo.";
}
