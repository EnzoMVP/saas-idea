"use client";
// Cupom de criadora na primeira compra (§5.4.2): "Aplicar" confere na hora (existe, está ativo, é a primeira
// compra) e mostra o bônus. O cupom aplicado vai junto com a assinatura; o servidor confere de novo ao pagar.
import { CheckCircle2Icon, Loader2Icon, TicketIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkCouponAction } from "../actions";

type Applied = { code: string; creatorName: string; bonusCredits: number };

export function CouponField({
  initialCode,
  initialError,
  onAppliedChange,
}: {
  initialCode: string;
  initialError: string | null;
  /** Avisa o cupom aplicado (null = sem cupom). */
  onAppliedChange?: (code: string | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(initialCode !== "");
  const [code, setCode] = useState(initialCode);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [error, setError] = useState(initialError);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const apply = (raw: string) =>
    start(async () => {
      if (!raw.trim()) {
        setError("Digite o cupom.");
        return;
      }
      const r = await checkCouponAction(raw);
      if (r.ok) {
        setApplied(r);
        setCode(r.code);
        setError(null);
        onAppliedChange?.(r.code);
      } else {
        setApplied(null);
        setError(r.message);
        onAppliedChange?.(null);
      }
    });

  // Veio pelo link da criadora (?cupom=): confere sozinho.
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || !initialCode || initialError) return;
    auto.current = true;
    apply(initialCode);
  });

  if (applied)
    return (
      <div
        className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
        data-testid="coupon-applied"
      >
        <CheckCircle2Icon className="size-5 shrink-0 text-emerald-600" />
        <p className="min-w-0 flex-1">
          Cupom <strong>{applied.code}</strong>
          {applied.creatorName ? `, de ${applied.creatorName},` : ""} aplicado:{" "}
          <strong>+{applied.bonusCredits} créditos de bônus</strong> em qualquer
          plano.
        </p>
        <input type="hidden" name="coupon" value={applied.code} />
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Tirar o cupom"
          onClick={() => {
            setApplied(null);
            setCode("");
            setOpen(false);
            onAppliedChange?.(null);
          }}
        >
          <XIcon />
        </Button>
      </div>
    );

  if (!open)
    return (
      <button
        type="button"
        className="inline-flex h-11 items-center gap-2 self-start rounded-xl px-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
      >
        <TicketIcon className="size-4" />
        Tenho um cupom de criadora
      </button>
    );

  return (
    <div className="grid gap-2 rounded-2xl border bg-background p-4">
      <label htmlFor={id} className="text-sm font-medium">
        Cupom de criadora
      </label>
      <div className="flex gap-2">
        <Input
          ref={input}
          id={id}
          name="coupon"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError(null);
          }}
          onKeyDown={(e) => {
            // Enter aqui confere o cupom (não envia o formulário).
            if (e.key === "Enter") {
              e.preventDefault();
              apply(code);
            }
          }}
          placeholder="EX.: MARI10"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={24}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-erro` : undefined}
          className="h-11 flex-1 rounded-xl font-semibold tracking-wide uppercase"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl px-4"
          disabled={pending}
          onClick={() => apply(code)}
        >
          {pending ? <Loader2Icon className="animate-spin" /> : null}
          Aplicar
        </Button>
      </div>
      {error ? (
        <p id={`${id}-erro`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Na assinatura, o cupom dá +10 créditos de bônus (uma vez) em qualquer
          plano.
        </p>
      )}
    </div>
  );
}
