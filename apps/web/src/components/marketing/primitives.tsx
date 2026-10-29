import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type CtaSize = "sm" | "md" | "lg";
type CtaVariant = "primary" | "outline" | "ink";

/** Classes do botão de chamada (usado em <Link>, sem JS). */
export function ctaClass(
  size: CtaSize = "md",
  variant: CtaVariant = "primary",
) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-all outline-none [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:translate-x-0.5 focus-visible:ring-3 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px",
    size === "sm" && "h-9 px-4 text-sm",
    size === "md" && "h-11 px-5 text-[0.95rem]",
    size === "lg" && "h-13 px-7 text-base",
    variant === "primary" &&
      "bg-primary text-primary-foreground shadow-[0_6px_20px_-8px_var(--primary)] hover:bg-[color-mix(in_oklch,var(--primary),var(--ink)_14%)]",
    variant === "outline" &&
      "border border-foreground/15 bg-card/70 text-foreground hover:border-foreground/30 hover:bg-card",
    variant === "ink" &&
      "bg-[var(--ink)] text-[var(--paper)] hover:bg-[color-mix(in_oklch,var(--ink),var(--paper)_12%)]",
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  id,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "center" | "left";
  id?: string;
}) {
  return (
    <div
      className={cn(
        "flex max-w-2xl flex-col gap-3",
        align === "center" && "mx-auto items-center text-center",
      )}
    >
      {eyebrow ? (
        <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h2
        id={id}
        className="font-display text-3xl leading-[1.1] font-medium text-balance sm:text-4xl"
      >
        {title}
      </h2>
      {description ? (
        <p className="text-base text-pretty text-muted-foreground sm:text-lg">
          {description}
        </p>
      ) : null}
    </div>
  );
}

/** Sublinhado "à mão" para destacar uma palavra do título. */
export function Scribble({
  children,
  draw = false,
}: {
  children: ReactNode;
  /** Desenha o traço na chegada (só no hero). */
  draw?: boolean;
}) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      <span className="relative z-10">{children}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 200 16"
        preserveAspectRatio="none"
        className="absolute -bottom-1 left-0 z-0 h-3 w-full text-primary/45"
      >
        <path
          className={draw ? "scribble-draw" : undefined}
          pathLength={1}
          d="M3 11C40 5 92 3 197 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
