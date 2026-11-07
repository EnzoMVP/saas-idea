import { Bell, Check, Clock, FileCheck2 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { LogoMark } from "./logo";
import { WithoutChat } from "./pain-chat";
import { PlayOnView } from "./play-on-view";
import { Scribble } from "./primitives";
import { fmtMinutes, TimeBar, WITH_MIN, WITHOUT_MIN } from "./time-bar";

/**
 * A dor da vendedora (logo depois do hero), em dois tempos:
 * 1. "Ainda monta cada pedido no WhatsApp?": a conversa inteira, sem o Capricha (10:02 → 11:45).
 * 2. "E se o pedido já chegasse pronto pra imprimir?": com o Capricha, ela manda o link (ou a
 *    cliente toca no link da bio), o pedido chega com os detalhes, e o tempo que sobra.
 * Os tempos são do exemplo ilustrado (o mesmo do vídeo de divulgação).
 */

const BENEFITS = [
  "Arte pronta, sem refazer",
  "A cliente faz as próprias personalizações",
  "Nome conferido por quem digitou",
  "PDF no tamanho certo, direto pra impressora",
  "Sem horas no WhatsApp",
];

const ORDER = [
  ["Capa", "Floral rosa"],
  ["Nome", "Ana Luísa"],
  ["Tamanho", "A5"],
  ["Miolo", "Semanal"],
  ["Arame", "Dourado"],
] as const;

export function Pain() {
  return (
    <section
      id="sem-retrabalho"
      aria-labelledby="sem-retrabalho-title"
      className="scroll-mt-16 border-y border-border/70 bg-[var(--paper)] py-16 sm:py-24"
    >
      <Without />
      <With />
    </section>
  );
}

/** Bloco 1: a dor. Texto e dores de um lado, a conversa inteira do outro. */
function Without() {
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_minmax(0,30rem)] lg:gap-16">
      <div className="flex flex-col gap-8 lg:self-center">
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
            Manda os modelos, espera a resposta, pergunta o nome, monta a capa…
            e começa de novo quando a cliente pede uma mudança. Role a conversa:
            você já viveu isso.
          </p>
        </div>
      </div>
      <PlayOnView className="compare">
        <WithoutChat />
      </PlayOnView>
    </div>
  );
}

/** Bloco 2: a virada. Link → pedido chegando com detalhes → tempo gasto, tempo ganho, benefícios. */
function With() {
  const saved = WITHOUT_MIN - WITH_MIN;
  return (
    <div className="mx-auto mt-16 max-w-6xl px-4 sm:mt-24 sm:px-6">
      <div className="paper-grain relative grid grid-cols-[minmax(0,1fr)] gap-10 overflow-hidden rounded-[2rem] border-2 border-primary/30 bg-card px-4 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-14">
        <div
          className="washi absolute -top-1 left-10 h-6 w-28 rotate-[-4deg] rounded-[2px]"
          aria-hidden="true"
        />

        {/* No celular a história vem antes dos números: texto → link e pedido → tempo e benefícios. */}
        <div className="contents lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-6 lg:py-2">
          <div className="flex flex-col gap-6">
            <p className="inline-flex items-center gap-2 font-semibold text-primary">
              <LogoMark className="h-7" />
              Com o {BRAND_NAME}
            </p>
            <h3 className="font-display text-3xl leading-[1.08] font-medium text-balance sm:text-5xl">
              E se o pedido já chegasse{" "}
              <span className="text-primary italic">
                <Scribble>pronto pra imprimir?</Scribble>
              </span>
            </h3>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              Você só manda o link da sua loja, ou deixa ele na bio do
              Instagram. A cliente escolhe entre os modelos e materiais que você
              oferece, confere a prévia, e o pedido chega no seu painel com tudo
              preenchido.
            </p>
          </div>

          {/* Tempo: o que ela gastou com a loja, na mesma escala da conversa. */}
          <div className="order-1 flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 sm:p-5 lg:order-none">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="flex items-baseline gap-2">
                <span className="font-display text-5xl leading-none font-medium whitespace-nowrap text-primary tabular-nums">
                  {fmtMinutes(WITH_MIN)}
                </span>
                <span className="text-sm text-muted-foreground">
                  pra conferir e imprimir
                </span>
              </p>
              <s className="text-sm text-muted-foreground decoration-primary decoration-2 tabular-nums">
                antes: {fmtMinutes(WITHOUT_MIN)} de conversa
              </s>
            </div>
            <TimeBar minutes={WITH_MIN} tone="good" />
            <p className="flex items-center gap-3 rounded-xl bg-[color-mix(in_oklch,var(--sage),white_55%)] p-3 text-[var(--sage-deep)]">
              <Clock className="size-6 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-display text-2xl font-medium tabular-nums">
                  {fmtMinutes(saved)}
                </span>{" "}
                <span className="font-medium">de volta em cada pedido</span>
                <span className="block text-sm opacity-80">
                  pra produzir, vender mais ou descansar.
                </span>
              </span>
            </p>
          </div>

          <ul className="order-1 grid gap-2 sm:grid-cols-2 lg:order-none">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-center gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--sage-deep)] text-white">
                  <Check
                    className="size-3.5"
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                </span>
                <span className="text-pretty">{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <PlayOnView className="flow flex flex-col gap-4 lg:col-start-2 lg:row-start-1">
          <LinkChat />
          <OrderNotification />
          <OrderCard />
        </PlayOnView>
      </div>
    </div>
  );
}

/** Contorno genérico de câmera (o lucide atual não traz ícones de marca). */
function InstagramGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Conversinha curta: a vendedora responde com o link da loja. */
function LinkChat() {
  return (
    <div
      style={{ "--i": 0 } as CSSProperties}
      className="flow-step overflow-hidden rounded-2xl border border-border bg-card shadow-[0_18px_40px_-30px_var(--ink)]"
    >
      <div className="flex items-center gap-3 bg-[var(--chat-bar)] px-4 py-2 text-white">
        <span className="grid size-7 place-items-center rounded-full bg-[var(--blush)] font-display text-sm text-[var(--rose-deep)] italic">
          A
        </span>
        <span className="text-sm font-semibold">Cliente</span>
      </div>
      <ol
        aria-label="Conversa curta: a vendedora manda o link da loja"
        className="chat-wall flex flex-col gap-2 px-3 py-3"
      >
        <Bubble from="in" time="10:02">
          Oi! Queria uma agenda 2027 😊
        </Bubble>
        <Bubble from="out" time="10:03">
          <span className="flex flex-col gap-1.5">
            <span className="flex items-center gap-2 rounded-lg bg-white/70 p-2">
              <span
                className="pain-cover size-9 shrink-0"
                data-cover="bolinhas"
              />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="text-sm font-semibold">Ateliê da Ana</span>
                <span className="truncate text-xs text-muted-foreground">
                  {BRAND_NAME.toLowerCase()}/ateliedaana
                </span>
              </span>
            </span>
            Oi! Monta do seu jeitinho por aqui 💕
          </span>
        </Bubble>
        <Bubble from="in" time="10:11">
          Pronto, já fiz o pedido! 😍
        </Bubble>
      </ol>
      <p className="flex items-center gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
        <InstagramGlyph className="size-3.5 shrink-0" />
        Ou a cliente toca no link da bio do seu Instagram.
      </p>
    </div>
  );
}

function Bubble({
  from,
  time,
  children,
}: {
  from: "in" | "out";
  time: string;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "chat-bubble flex flex-col gap-0.5 text-[0.9rem] leading-snug",
        from === "out" ? "chat-out self-end" : "chat-in self-start",
      )}
    >
      {children}
      <span className="self-end text-[0.65rem] text-muted-foreground tabular-nums">
        {time}
      </span>
    </li>
  );
}

/** Notificação no celular da vendedora. */
function OrderNotification() {
  return (
    <div
      style={{ "--i": 1 } as CSSProperties}
      className="flow-step flex items-center gap-3 rounded-2xl border border-border bg-background/95 p-3 shadow-[0_18px_40px_-24px_var(--ink)] backdrop-blur"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
        <Bell className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">Novo pedido #0142</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            10:12
          </span>
        </span>
        <span className="text-sm text-pretty text-muted-foreground">
          Ana Luísa montou uma Agenda 2027 A5. O PDF já está pronto.
        </span>
      </span>
    </div>
  );
}

/** O pedido no painel, com os detalhes que a cliente escolheu. */
function OrderCard() {
  return (
    <div
      style={{ "--i": 2 } as CSSProperties}
      className="flow-step flex flex-col gap-4 rounded-2xl border border-border bg-background p-4 shadow-[0_18px_40px_-30px_var(--ink)]"
    >
      <div className="flex gap-4">
        <span
          className="pain-cover grid h-32 w-24 shrink-0 place-items-center"
          data-cover="bolinhas"
          aria-hidden="true"
        >
          <span className="rounded-full bg-white/85 px-1.5 py-0.5 font-display text-xs text-[var(--rose-deep)] italic">
            Ana Luísa
          </span>
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="leading-tight">
            <span className="block font-semibold">Pedido #0142</span>
            <span className="text-sm text-muted-foreground">Agenda 2027</span>
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
            {ORDER.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <p className="flex items-center gap-2 rounded-xl bg-[var(--muted)] px-3 py-2 text-sm">
        <FileCheck2
          className="size-4 shrink-0 text-[var(--sage-deep)]"
          aria-hidden="true"
        />
        <span className="min-w-0 text-pretty">
          <span className="font-medium">pedido-0142.pdf</span>{" "}
          <span className="text-muted-foreground">
            · no gabarito, pronto pra imprimir
          </span>
        </span>
      </p>
      <div aria-hidden="true" className="grid grid-cols-2 gap-2">
        <span className="grid h-10 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
          Aprovar pedido
        </span>
        <span className="grid h-10 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">
          Baixar PDF
        </span>
      </div>
    </div>
  );
}
