"use client";

import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { formatBRL, formatNumber } from "./money";

/**
 * "static": sem animação (servidor, sem JS, movimento reduzido ou cartão já visível ao carregar).
 * "pending": escondido, esperando entrar na tela. "shown": entrou; o CSS faz a transição.
 */
type RevealPhase = "static" | "pending" | "shown";

const RevealContext = createContext<{ phase: RevealPhase; delayMs: number }>({
  phase: "static",
  delayMs: 0,
});

/** Atraso entre cartões quando aparecem lado a lado (lg); empilhados, cada um entra sozinho. */
const STAGGER_MS = 120;

/**
 * Cartão de pacote: entra na tela com fade/slide (escalonado no desktop) e repassa a fase para os
 * números com contagem. O realce de hover/toque/foco é só CSS (`.price-card` em marketing.css).
 */
export function PricingCard({
  index,
  highlighted,
  packKey,
  className,
  children,
}: {
  index: number;
  highlighted: boolean;
  packKey: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const [phase, setPhase] = useState<RevealPhase>("static");
  const [delayMs, setDelayMs] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // iOS Safari só aplica :active no toque quando o elemento tem listener de toque.
    const noop = () => {};
    el.addEventListener("touchstart", noop, { passive: true });
    const cleanup = () => el.removeEventListener("touchstart", noop);

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      return cleanup;
    }
    // Só anima o que ainda está abaixo da dobra; quem já está na tela (ou acima) fica parado.
    if (el.getBoundingClientRect().top < window.innerHeight * 0.85) {
      return cleanup;
    }
    setDelayMs(
      window.matchMedia("(min-width: 1024px)").matches ? index * STAGGER_MS : 0,
    );
    setPhase("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPhase("shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cleanup();
    };
  }, [index]);

  return (
    <li
      ref={ref}
      data-pack={packKey}
      data-highlighted={highlighted ? "" : undefined}
      data-reveal={phase === "static" ? undefined : phase}
      style={{ "--reveal-delay": `${delayMs}ms` } as CSSProperties}
      className={cn("price-card", className)}
    >
      <RevealContext.Provider value={{ phase, delayMs }}>
        {children}
      </RevealContext.Provider>
    </li>
  );
}

const FORMATS = {
  brl: (v: number) => formatBRL(Math.round(v)),
  integer: (v: number) => formatNumber(Math.round(v), 0),
} as const;

/**
 * Número que corre de `from` até `value` quando o cartão entra na tela. Sem animação, mostra o
 * valor final (é o que o servidor renderiza). Leitor de tela sempre ouve só o valor final.
 */
export function CountUp({
  value,
  from,
  format,
  durationMs = 900,
  className,
}: {
  value: number;
  from: number;
  format: keyof typeof FORMATS;
  durationMs?: number;
  className?: string;
}) {
  const { phase, delayMs } = useContext(RevealContext);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (phase === "static" || from === value) {
      setShown(value);
      return;
    }
    if (phase === "pending") {
      setShown(from);
      return;
    }
    let frame = 0;
    const timer = setTimeout(() => {
      const start = performance.now();
      frame = requestAnimationFrame(function step(now) {
        const t = Math.min(1, (now - start) / durationMs);
        setShown(from + (value - from) * (1 - (1 - t) ** 3));
        if (t < 1) frame = requestAnimationFrame(step);
      });
    }, delayMs + 150);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [phase, delayMs, from, value, durationMs]);

  const text = FORMATS[format];
  return (
    <>
      <span className="sr-only">{text(value)}</span>
      <span aria-hidden="true" data-count className={className}>
        {text(shown)}
      </span>
    </>
  );
}
