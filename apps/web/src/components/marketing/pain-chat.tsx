"use client";

import { ChevronDown, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { fmtMinutes, TimeBar } from "./time-bar";

type Message =
  | { from: "in" | "out"; time: string; text: string }
  | { from: "out"; time: string; covers: readonly string[] }
  | { from: "out"; time: string; cover: string; name: string };

/** A conversa inteira de uma agenda, das 10:02 às 11:45 (e a capa ainda vai ser refeita). */
const CHAT: readonly Message[] = [
  {
    from: "in",
    time: "10:02",
    text: "Oi! Tudo bem? Queria uma agenda 2027 😊",
  },
  {
    from: "out",
    time: "10:05",
    text: "Oi! Tudo sim 💕 Vou te mandar os modelos",
  },
  {
    from: "out",
    time: "10:05",
    covers: ["bolinhas", "folhas", "listras", "poa"],
  },
  { from: "in", time: "10:18", text: "Que lindas!! Tem em outro tamanho?" },
  { from: "out", time: "10:19", text: "Tenho A5 e A6. A A5 é a mais pedida" },
  { from: "in", time: "10:31", text: "A5 então. Gostei da floral rosa" },
  { from: "out", time: "10:32", text: "Ótima escolha! Qual nome vai na capa?" },
  { from: "in", time: "10:47", text: "Ana Luiza" },
  { from: "out", time: "10:48", text: "E o miolo? Diário ou semanal?" },
  { from: "in", time: "10:58", text: "Qual a diferença? 🤔" },
  {
    from: "out",
    time: "10:59",
    text: "No diário é um dia por página. No semanal, a semana toda em duas páginas",
  },
  { from: "in", time: "11:06", text: "Semanal!" },
  { from: "out", time: "11:07", text: "Arame preto, prata ou dourado?" },
  { from: "in", time: "11:15", text: "Preto" },
  {
    from: "out",
    time: "11:16",
    text: "Perfeito! Vou montar a capa e já te mando",
  },
  { from: "out", time: "11:20", cover: "bolinhas", name: "Ana Luiza" },
  { from: "in", time: "11:42", text: "Ops, é Luísa com S e acento 😅" },
  { from: "in", time: "11:43", text: "E dá pra trocar o arame pra dourado?" },
  { from: "out", time: "11:45", text: "Claro! Vou refazer 🙃" },
];

const START = "10:02";
const toMin = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const elapsedAt = (i: number) => toMin(CHAT[i]?.time ?? START) - toMin(START);
const LAST = CHAT.length - 1;

const PAINS = ["Arte refeita", "Nome errado", "Tempo perdido"];

/**
 * Cartão "sem o Capricha": a conversa completa numa janela com rolagem própria. Conforme quem
 * visita desce a conversa, o relógio e a barra andam até a última mensagem que está na tela.
 */
export function WithoutChat() {
  const wallRef = useRef<HTMLOListElement>(null);
  // Índice da última mensagem visível; o servidor mostra o fim (1h43), sem JS fica assim.
  const [seen, setSeen] = useState(LAST);
  const [scrolled, setScrolled] = useState(false);

  const measure = useCallback(() => {
    const wall = wallRef.current;
    if (!wall) return;
    const bottom = wall.scrollTop + wall.clientHeight;
    const items = wall.querySelectorAll<HTMLElement>("[data-msg]");
    let last = 0;
    items.forEach((el, i) => {
      // Conta a mensagem quando metade dela já apareceu.
      if (el.offsetTop + el.offsetHeight / 2 <= bottom) last = i;
    });
    setSeen(last);
    setScrolled(wall.scrollTop > 8);
  }, []);

  useEffect(() => {
    const wall = wallRef.current;
    if (!wall) return;
    measure();
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    wall.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      wall.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [measure]);

  const elapsed = elapsedAt(seen);
  const done = seen === LAST;
  const now = CHAT[seen]?.time ?? START;

  return (
    <article
      aria-labelledby="sem-title"
      className="compare-card flex min-w-0 flex-col gap-4 rounded-[1.75rem] border border-border bg-[var(--muted)] p-4 sm:p-6"
    >
      <header className="flex items-center justify-between gap-3">
        <h3
          id="sem-title"
          className="inline-flex items-center gap-2 font-semibold text-muted-foreground"
        >
          <span className="grid size-7 place-items-center rounded-full bg-foreground/10">
            <X className="size-4" strokeWidth={3} aria-hidden="true" />
          </span>
          Sem o {BRAND_NAME}
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {START} → {now}
        </span>
      </header>

      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-baseline gap-x-2" aria-live="off">
          <span className="font-display text-5xl leading-none font-medium whitespace-nowrap tabular-nums sm:text-6xl">
            {fmtMinutes(elapsed)}
          </span>
          <span className="text-sm text-muted-foreground">
            {done
              ? "de conversa, e a capa ainda vai ser refeita"
              : "de conversa até aqui"}
          </span>
        </p>
        <TimeBar minutes={elapsed} tone="bad" />
      </div>

      {/* Celular de mentira: a conversa inteira, com rolagem própria. */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_18px_40px_-30px_var(--ink)]">
        <div className="flex items-center gap-3 bg-[var(--chat-bar)] px-4 py-2.5 text-white">
          <span className="grid size-8 place-items-center rounded-full bg-[var(--blush)] font-display text-[var(--rose-deep)] italic">
            A
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold">Cliente</span>
            <span className="text-xs opacity-80">
              {done ? "online" : "digitando…"}
            </span>
          </span>
        </div>
        <div className="relative">
          <ol
            ref={wallRef}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: janela rolável precisa de foco pelo teclado
            tabIndex={0}
            aria-label="Conversa de WhatsApp com uma cliente, das 10:02 às 11:45. Role para ler."
            className="chat-wall chat-scroll flex h-[22rem] flex-col gap-2 overflow-y-auto px-3 py-4 outline-none focus-visible:ring-3 focus-visible:ring-primary focus-visible:ring-inset sm:h-[24rem]"
          >
            {CHAT.map((m, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: conversa fixa
                key={i}
                data-msg=""
                className={cn(
                  "chat-bubble flex flex-col gap-0.5",
                  m.from === "out" ? "chat-out self-end" : "chat-in self-start",
                )}
              >
                {"text" in m ? (
                  <span className="text-[0.9rem] leading-snug">{m.text}</span>
                ) : "covers" in m ? (
                  <span className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {m.covers.map((c) => (
                      <span
                        key={c}
                        className="pain-cover h-16 w-12"
                        data-cover={c}
                      />
                    ))}
                  </span>
                ) : (
                  <span
                    className="pain-cover mt-0.5 grid h-28 w-20 place-items-center"
                    data-cover={m.cover}
                  >
                    <span className="rounded-full bg-white/85 px-1.5 py-0.5 font-display text-xs text-[var(--rose-deep)] italic">
                      {m.name}
                    </span>
                  </span>
                )}
                <span className="self-end text-[0.65rem] text-muted-foreground tabular-nums">
                  {m.time}
                </span>
              </li>
            ))}
          </ol>
          {/* Convite para rolar: some assim que a pessoa começa a descer. */}
          <span
            aria-hidden="true"
            className={cn(
              "chat-hint pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-[var(--chat-wall)] to-transparent pt-10 pb-3 transition-opacity duration-300",
              (scrolled || done) && "opacity-0",
            )}
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow">
              Role a conversa
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </span>
          </span>
        </div>
      </div>

      <ul className="flex flex-wrap gap-2">
        {PAINS.map((p) => (
          <li
            key={p}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-[var(--rose-deep)]"
          >
            <X className="size-3.5" strokeWidth={3} aria-hidden="true" />
            {p}
          </li>
        ))}
      </ul>
    </article>
  );
}
