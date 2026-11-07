import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { DEMO_SIGNUP_HREF } from "@/lib/storefront/demo";

/** Faixa da loja de demonstração (§4.8): avisa que é um teste e leva a criar a loja de verdade. */
export function DemoBanner() {
  return (
    <div
      className="border-b border-primary/20 bg-[color-mix(in_oklch,var(--primary)_10%,white)]"
      data-testid="demo-banner"
    >
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
        <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 text-[13px] leading-snug">
          <strong className="font-semibold">Loja de demonstração.</strong>{" "}
          <span className="text-foreground/75">
            Mexa à vontade: é assim que a sua cliente vê a sua loja.
          </span>
        </p>
        <Link
          href={DEMO_SIGNUP_HREF}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition active:scale-95"
        >
          <span className="hidden sm:inline">Quero minha loja assim</span>
          <span className="sm:hidden">Quero a minha</span>
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
