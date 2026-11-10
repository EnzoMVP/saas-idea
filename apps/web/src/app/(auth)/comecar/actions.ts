"use server";
// Primeiro passo de quem vai comprar um pacote: e-mail e WhatsApp (contato para remarketing), depois a conta.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNextPath, withNext } from "@/lib/auth/redirect";
import { parseChosenPack, readChosenPack } from "@/lib/credits/chosen-pack";
import { normalizeLeadEmail, saveLead } from "@/lib/leads";
import { normalizeWhatsapp } from "@/lib/panel/whatsapp";
import { clientIp, RateLimiter } from "@/lib/upload/rate-limit";

// Antirrobô sem captcha (não atrapalha quem quer começar): 8 envios a cada 10 min por IP e um campo-isca
// escondido ("site") que pessoas não veem e robôs preenchem.
const limiter = new RateLimiter(8, 10 * 60_000);
// (arquivo "use server" só exporta funções: o nome do campo é repetido em lead-form.tsx)
const LEAD_HONEYPOT = "site";

export interface LeadFormState {
  email?: string;
  whatsapp?: string;
  form?: string;
}

export async function saveLeadAction(
  _prev: LeadFormState,
  data: FormData,
): Promise<LeadFormState> {
  const next = safeNextPath(String(data.get("voltar") ?? ""));
  // Robô: finge que deu certo e não grava nada.
  if (String(data.get(LEAD_HONEYPOT) ?? "").trim())
    redirect(withNext("/cadastro", next));
  if (!limiter.hit(clientIp(await headers())))
    return {
      form: "Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.",
    };

  const email = normalizeLeadEmail(String(data.get("email") ?? ""));
  const whatsapp = normalizeWhatsapp(String(data.get("whatsapp") ?? ""));
  const errors: LeadFormState = {};
  if (!email) errors.email = "Confira o e-mail. Ex.: voce@exemplo.com";
  if (!whatsapp)
    errors.whatsapp = "Confira o número com DDD. Ex.: (11) 99999-8888";
  if (!email || !whatsapp) return errors;

  const pack =
    parseChosenPack(String(data.get("pacote") ?? "")) ??
    (await readChosenPack());
  try {
    await saveLead({
      email,
      whatsapp,
      packKey: pack?.key ?? null,
      // "loja-demo" = "Quero minha loja assim" na loja de demonstração; "pacote" = tocou num pacote;
      // "criar-loja" = tocou em "Criar minha loja" (ainda sem pacote).
      source:
        data.get("origem") === "loja-demo"
          ? "loja-demo"
          : pack
            ? "pacote"
            : "criar-loja",
    });
  } catch (err) {
    console.error("[leads] falha ao salvar contato", err);
    return { form: "Não deu para continuar agora. Tente de novo." };
  }
  redirect(withNext("/cadastro", next));
}
