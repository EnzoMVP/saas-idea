import { Check, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { PlayOnView } from "./play-on-view";
import { Scribble } from "./primitives";

/**
 * A dor da vendedora (logo depois do hero): um pedido montado no WhatsApp, das 10:02 às 11:45, e
 * o retrabalho que vem dele. Depois, a virada: o pedido já chega pronto para imprimir.
 */

type Message =
  | { from: "client" | "seller"; time: string; text: ReactNode }
  | { from: "seller"; time: string; covers: readonly string[] }
  | { from: "seller"; time: string; cover: string; name: string };

const CHAT: readonly Message[] = [
  { from: "client", time: "10:02", text: "Oi! Queria uma agenda 2027 😊" },
  { from: "seller", time: "10:05", text: "Oi! Vou te mandar os modelos" },
  {
    from: "seller",
    time: "10:05",
    covers: ["bolinhas", "folhas", "listras", "poa"],
  },
  { from: "client", time: "10:31", text: "Gostei da floral rosa" },
  { from: "seller", time: "10:32", text: "Qual nome vai na capa?" },
  { from: "client", time: "10:47", text: "Ana Luiza" },
  { from: "seller", time: "11:20", cover: "bolinhas", name: "Ana Luiza" },
  { from: "client", time: "11:42", text: "Ops, é Luísa com S e acento 😅" },
  {
    from: "client",
    time: "11:45",
    text: "E dá pra trocar o arame pra dourado?",
  },
];

const PAINS = [
  {
    title: "Arte refeita",
    text: "A cliente muda de ideia depois que a capa está pronta e você volta para o computador.",
  },
  {
    title: "Nome errado",
    text: "Um acento perdido no meio da conversa vira uma capa impressa no lixo.",
  },
  {
    title: "Tempo perdido",
    text: "Horas respondendo mensagem por um pedido, em vez de produzir e vender.",
  },
];

const FIXES = [
  "Arte pronta, sem refazer",
  "A cliente digita o próprio nome",
  "Sem horas no WhatsApp",
];

export function Pain() {
  return (
    <section
      id="sem-retrabalho"
      aria-labelledby="sem-retrabalho-title"
      className="scroll-mt-16 border-y border-border/70 bg-[var(--paper)] py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_minmax(0,24rem)] lg:gap-16">
        <div className="flex flex-col gap-8 lg:py-6">
          <div className="flex flex-col gap-4">
            <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">
              Você, que vende papelaria personalizada
            </p>
            <h2
              id="sem-retrabalho-title"
              className="font-display text-3xl leading-[1.08] font-medium text-balance sm:text-5xl"
            >
              Ainda monta cada pedido{" "}
              <span className="text-primary italic">no WhatsApp?</span>
            </h2>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              Manda os modelos, espera a resposta, pergunta o nome, monta a
              capa, manda a prévia… e começa tudo de novo quando a cliente pede
              uma mudança. Todo pedido vira retrabalho.
            </p>
          </div>

          <PlayOnView className="pain-list">
            <ul className="flex flex-col gap-3">
              {PAINS.map((p, i) => (
                <li
                  key={p.title}
                  style={{ "--i": i } as CSSProperties}
                  className="pain-item flex items-start gap-4 rounded-2xl border border-border/80 bg-card p-4 shadow-[0_8px_24px_-18px_var(--ink)]"
                >
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                    <X className="size-4" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="font-semibold">{p.title}</span>
                    <span className="text-sm leading-relaxed text-pretty text-muted-foreground">
                      {p.text}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </PlayOnView>
        </div>

        <figure className="flex flex-col items-center gap-4">
          <PlayOnView className="pain-chat w-full max-w-[24rem]">
            <ChatMock />
          </PlayOnView>
          <figcaption className="flex flex-col items-center gap-1 text-center">
            <span className="font-display text-2xl font-medium tabular-nums sm:text-3xl">
              das 10:02 às 11:45
            </span>
            <span className="text-sm text-muted-foreground">
              e a capa ainda vai ser refeita
            </span>
          </figcaption>
        </figure>
      </div>

      <Turn />
    </section>
  );
}

function ChatMock() {
  return (
    <div
      role="img"
      aria-label="Conversa de WhatsApp com uma cliente, das 10:02 às 11:45: a vendedora manda os modelos, pergunta o nome, monta a capa com “Ana Luiza” e a cliente avisa que é Luísa, com S e acento, e ainda pede para trocar o arame."
      className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-[0_24px_60px_-30px_var(--ink)]"
    >
      <div className="flex items-center gap-3 bg-[var(--chat-bar)] px-4 py-3 text-white">
        <span className="grid size-9 place-items-center rounded-full bg-[var(--blush)] font-display text-lg text-[var(--rose-deep)] italic">
          A
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Cliente</span>
          <span className="text-xs opacity-80">online</span>
        </span>
      </div>
      <ol className="chat-wall flex flex-col gap-2 px-3 py-4">
        {CHAT.map((m, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa
            key={i}
            style={{ "--i": i } as CSSProperties}
            className={`chat-bubble flex flex-col gap-1 ${
              m.from === "seller" ? "chat-out self-end" : "chat-in self-start"
            }`}
          >
            {"text" in m ? (
              <span className="text-[0.9rem] leading-snug">{m.text}</span>
            ) : "covers" in m ? (
              <span className="grid grid-cols-2 gap-1.5">
                {m.covers.map((c) => (
                  <span
                    key={c}
                    className="pain-cover h-16 w-14"
                    data-cover={c}
                  />
                ))}
              </span>
            ) : (
              <span
                className="pain-cover grid h-32 w-24 place-items-center"
                data-cover={m.cover}
              >
                <span className="rounded-full bg-white/85 px-2 py-0.5 font-display text-sm text-[var(--rose-deep)] italic">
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
    </div>
  );
}

/** A virada: e se o pedido já chegasse pronto para imprimir? */
function Turn() {
  return (
    <div className="mx-auto mt-16 max-w-6xl px-4 sm:mt-24 sm:px-6">
      <div className="paper-grain relative grid gap-8 overflow-hidden rounded-[2rem] border border-primary/15 bg-card px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-14">
        <div
          className="washi absolute -top-1 left-10 h-6 w-28 rotate-[-4deg] rounded-[2px]"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-4">
          <h3 className="font-display text-3xl leading-[1.08] font-medium text-balance sm:text-5xl">
            E se o pedido já chegasse{" "}
            <span className="text-primary italic">
              <Scribble>pronto pra imprimir?</Scribble>
            </span>
          </h3>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            Com o {BRAND_NAME}, você só manda o link da sua loja. A cliente
            escolhe entre os modelos e materiais que você oferece, confere a
            prévia, e o pedido cai no seu painel com o PDF no tamanho certo.
          </p>
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <s className="font-display text-xl text-muted-foreground decoration-primary decoration-2 tabular-nums">
              das 10:02 às 11:45
            </s>
            <span className="font-display text-2xl font-medium sm:text-3xl">
              Pedido pronto{" "}
              <span className="text-primary italic">em minutos.</span>
            </span>
          </p>
        </div>
        <PlayOnView className="pain-list">
          <ul className="flex flex-col gap-3">
            {FIXES.map((f, i) => (
              <li
                key={f}
                style={{ "--i": i } as CSSProperties}
                className="pain-item flex items-center gap-4 rounded-2xl border border-border/80 bg-background p-4 font-semibold shadow-[0_8px_24px_-18px_var(--ink)]"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--sage-deep)] text-white">
                  <Check
                    className="size-4"
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                </span>
                {f}
              </li>
            ))}
          </ul>
        </PlayOnView>
      </div>
    </div>
  );
}
