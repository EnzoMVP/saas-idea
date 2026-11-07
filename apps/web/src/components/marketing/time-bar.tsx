import type { CSSProperties } from "react";

/** Minutos do exemplo: a conversa no WhatsApp vai das 10:02 às 11:45. */
export const WITHOUT_MIN = 103;
/** Com a loja: conferir o pedido e mandar imprimir. */
export const WITH_MIN = 10;

export const fmtMinutes = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`
    : `${min} min`;

/** Barra de tempo na mesma escala dos dois lados (a conversa inteira ocupa a barra toda). */
export function TimeBar({
  minutes,
  tone,
}: {
  minutes: number;
  tone: "bad" | "good";
}) {
  return (
    <div
      aria-hidden="true"
      className="h-2.5 overflow-hidden rounded-full bg-foreground/8"
    >
      <div
        className="compare-bar h-full rounded-full"
        data-tone={tone}
        style={
          {
            "--w": `${Math.max(3, Math.min(100, (minutes / WITHOUT_MIN) * 100))}%`,
          } as CSSProperties
        }
      />
    </div>
  );
}
