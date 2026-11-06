"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Marca o bloco com `data-play` quando ele entra na tela; o CSS escalona a entrada dos filhos.
 * Sem JS, com movimento reduzido ou sem IntersectionObserver, fica `static` (tudo visível).
 */
export function PlayOnView({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"static" | "pending" | "shown">("static");

  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      return;
    }
    setPhase("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPhase("shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -20% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-play={phase === "static" ? undefined : phase}
      className={className}
    >
      {children}
    </div>
  );
}
