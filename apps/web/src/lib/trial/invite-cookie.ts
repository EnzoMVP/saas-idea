// Convite de mês grátis (spec §5.4.4) aberto neste navegador: guardado num cookie até a conta existir,
// para sobreviver ao contato, ao cadastro e ao login (várias telas).
import "server-only";
import { findTrialInviteForLink, isTrialInviteToken } from "@capaki/orders";
import { cookies } from "next/headers";

export const TRIAL_INVITE_COOKIE = "capricha_convite";
export const TRIAL_INVITE_MAX_AGE_S = 60 * 60 * 24 * 8;

export async function readInviteToken(): Promise<string | null> {
  const raw = (await cookies()).get(TRIAL_INVITE_COOKIE)?.value ?? "";
  return isTrialInviteToken(raw) ? raw : null;
}

/** Convite deste navegador ainda valendo (para o aviso nas telas de contato e cadastro). */
export async function hasOpenInvite(): Promise<boolean> {
  const token = await readInviteToken();
  if (!token) return false;
  const found = await findTrialInviteForLink(token);
  return found !== null && found.state !== "closed";
}
