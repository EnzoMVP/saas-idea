// Aviso nas telas de contato e cadastro quando ela veio pelo convite de mês grátis (§5.4.4).
import { TRIAL_DAYS } from "@capaki/domain";
import { GiftIcon } from "lucide-react";
import { hasOpenInvite } from "@/lib/trial/invite-cookie";

export async function InviteNotice() {
  if (!(await hasOpenInvite())) return null;
  return (
    <p
      className="mt-4 flex items-center gap-2.5 rounded-2xl bg-primary/10 p-3 text-sm text-foreground"
      data-testid="invite-notice"
    >
      <GiftIcon className="size-5 shrink-0 text-primary" aria-hidden />
      <span>
        <strong>Convite de {TRIAL_DAYS} dias grátis.</strong> Crie sua conta e
        monte a loja, sem cartão.
      </span>
    </p>
  );
}
