import { cn } from "cn";
import { BRAND_C_PATH, BRAND_COLORS } from "@/lib/brand-assets";

const RINGS_Y = [11, 17, 23, 29, 35, 41, 47];

/** Ícone Capricha: caderno framboesa com arame, o "C" e o marcador. */
export function BrandIcon({ className }: { className?: string }) {
  const { raspberry, cream, rose, dark, sparkle } = BRAND_COLORS;
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn("size-9 shrink-0", className)}
    >
      <rect
        x="17.5"
        y="8.5"
        width="36"
        height="46"
        rx="5"
        fill={rose}
        opacity=".55"
      />
      <rect x="14" y="7" width="36" height="46" rx="5" fill={raspberry} />
      {RINGS_Y.map((y) => (
        <rect
          key={y}
          x="8.5"
          y={y}
          width="11"
          height="2.6"
          rx="1.3"
          fill="none"
          stroke={dark}
          strokeWidth="1.5"
        />
      ))}
      <path
        transform="translate(22.17 42.26) scale(0.0372)"
        d={BRAND_C_PATH}
        fill={cream}
      />
      <path
        d="M44.5 10.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z"
        fill={sparkle}
      />
      <path d="M39 50h5v10l-2.5-2.2L39 60z" fill={dark} />
    </svg>
  );
}
