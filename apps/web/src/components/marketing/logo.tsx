import { cn } from "@/lib/utils";

/** Marca provisória: agendinha com arame + nome da plataforma. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
    >
      <rect x="7" y="4" width="21" height="25" rx="3.5" fill="var(--primary)" />
      <rect x="13" y="10" width="11" height="3" rx="1.5" fill="var(--paper)" />
      <rect
        x="13"
        y="16"
        width="7"
        height="2"
        rx="1"
        fill="var(--paper)"
        opacity=".7"
      />
      {[8, 13, 18, 23].map((y) => (
        <rect
          key={y}
          x="3.5"
          y={y}
          width="7"
          height="2.6"
          rx="1.3"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="1.6"
        />
      ))}
    </svg>
  );
}

export function Logo({
  brand,
  className,
}: {
  brand: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">
        {brand}
      </span>
    </span>
  );
}
