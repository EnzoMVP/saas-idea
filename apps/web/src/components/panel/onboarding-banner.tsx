"use client";
import { ArrowRightIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ONBOARDING_STEPS } from "@/lib/panel/onboarding";

/** Faixa "Sua loja está 4/6 pronta" enquanto o primeiro uso não terminou. */
export function OnboardingBanner({
  done,
  nextStep,
}: {
  done: number;
  nextStep: number;
}) {
  const pathname = usePathname();
  // Só no Início: nas telas de trabalho (pedidos, produtos...) a faixa ocupava espaço sem ajudar;
  // o Início já mostra o passo a passo inteiro logo abaixo.
  if (pathname !== "/painel") return null;
  const total = ONBOARDING_STEPS.length;
  const step = ONBOARDING_STEPS[nextStep - 1];
  return (
    <Link
      href={`/painel/comecar?passo=${nextStep}`}
      className="group flex items-center gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 to-accent px-4 py-3 transition hover:border-primary/40"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <SparklesIcon className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          Sua loja está {done}/{total} pronta
        </span>
        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-primary/15">
          <span
            className="block h-full rounded-full bg-primary transition-all"
            style={{ width: `${(done / total) * 100}%` }}
          />
        </span>
        {step ? (
          <span className="mt-1 block truncate text-xs text-muted-foreground">
            Próximo: {step.title}
          </span>
        ) : null}
      </span>
      <ArrowRightIcon className="size-5 shrink-0 text-primary transition group-hover:translate-x-0.5" />
    </Link>
  );
}
