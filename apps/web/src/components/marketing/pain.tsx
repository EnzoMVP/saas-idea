import { Check, Clock, Link2, X } from "lucide-react";
import type { CSSProperties } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { LogoMark } from "./logo";
import { PlayOnView } from "./play-on-view";
import { Scribble } from "./primitives";

/**
 * A dor da vendedora (logo depois do hero), em comparação lado a lado: o mesmo pedido de agenda
 * montado no WhatsApp (das 10:02 às 11:45) e com a loja. Depois, a virada: o pedido já chega
 * pronto para imprimir. Os tempos são do exemplo ilustrado (o mesmo do vídeo de divulgação).
 */

// Minutos do exemplo: 10:02 → 11:45 no WhatsApp; com a loja, conferir e mandar imprimir.
const WITHOUT_MIN = 103;
const WITH_MIN = 10;

const fmt = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`
    : `${min} min`;

const CHAT = [
  { from: "in", time: "10:02", text: "Oi! Queria uma agenda 2027 😊" },
  { from: "out", time: "10:05", text: "Vou te mandar os modelos" },
  { from: "in", time: "10:47", text: "Nome: Ana Luiza" },
  { from: "in", time: "11:42", text: "Ops, é Luísa com S e acento 😅" },
] as const;

const PAINS = ["Arte refeita", "Nome errado", "Tempo perdido"];

const STEPS = [
  { icon: Link2, text: "Você manda o link da sua loja" },
  { icon: Check, text: "A cliente faz as próprias personalizações" },
  { icon: Check, text: "O pedido chega no painel com o PDF pronto" },
];

const FIXES = [
  "Arte pronta, sem refazer",
  "A cliente faz as próprias personalizações",
  "Sem horas no WhatsApp",
];

export function Pain() {
  return (
    <section
      id="sem-retrabalho"
      aria-labelledby="sem-retrabalho-title"
      className="scroll-mt-16 border-y border-border/70 bg-[var(--paper)] py-16 sm:py-24"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-4">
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
          <p className="text-lg text-pretty text-muted-foreground">
            Manda os modelos, espera a resposta, pergunta o nome, monta a capa…
            e começa de novo quando a cliente pede uma mudança. Veja o mesmo
            pedido de agenda dos dois jeitos.
          </p>
        </div>

        <PlayOnView className="compare grid gap-4 md:grid-cols-2 md:gap-6">
          <Without />
          <With />
        </PlayOnView>
      </div>

      <Turn />
    </section>
  );
}

/** Barra de tempo: proporcional ao pior caso (o WhatsApp ocupa a barra inteira). */
function TimeBar({ minutes, tone }: { minutes: number; tone: "bad" | "good" }) {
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
            "--w": `${Math.max(4, (minutes / WITHOUT_MIN) * 100)}%`,
          } as CSSProperties
        }
      />
    </div>
  );
}

function Without() {
  return (
    <article
      aria-labelledby="sem-title"
      className="compare-card flex flex-col gap-5 rounded-[1.75rem] border border-border bg-[var(--muted)] p-5 sm:p-7"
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
          10:02 → 11:45
        </span>
      </header>

      <div className="flex flex-col gap-2">
        <p className="flex items-baseline gap-2">
          <span className="font-display text-5xl leading-none font-medium whitespace-nowrap tabular-nums sm:text-6xl">
            {fmt(WITHOUT_MIN)}
          </span>
          <span className="text-sm text-muted-foreground">
            de conversa por uma agenda
          </span>
        </p>
        <TimeBar minutes={WITHOUT_MIN} tone="bad" />
      </div>

      {/* Trecho da conversa: o resto fica no "+ 19 mensagens". */}
      <ol
        aria-label="Trecho da conversa no WhatsApp"
        className="chat-wall flex flex-col gap-1.5 rounded-2xl p-3"
      >
        {CHAT.map((m, i) => (
          <li
            key={m.time}
            style={{ "--i": i } as CSSProperties}
            className={`chat-bubble flex items-end gap-2 text-sm ${
              m.from === "out" ? "chat-out self-end" : "chat-in self-start"
            }`}
          >
            <span>{m.text}</span>
            <span className="text-[0.65rem] text-muted-foreground tabular-nums">
              {m.time}
            </span>
          </li>
        ))}
        <li className="self-center rounded-full bg-foreground/8 px-3 py-0.5 text-xs text-muted-foreground">
          + 19 mensagens e a capa refeita
        </li>
      </ol>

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

function With() {
  const saved = WITHOUT_MIN - WITH_MIN;
  return (
    <article
      aria-labelledby="com-title"
      className="compare-card relative flex flex-col gap-5 rounded-[1.75rem] border-2 border-primary/40 bg-card p-5 shadow-[0_24px_60px_-36px_var(--primary)] sm:p-7"
    >
      <header className="flex items-center justify-between gap-3">
        <h3
          id="com-title"
          className="inline-flex items-center gap-2 font-semibold text-primary"
        >
          <LogoMark className="h-7" />
          Com o {BRAND_NAME}
        </h3>
        <span className="text-xs text-muted-foreground">sem conversa</span>
      </header>

      <div className="flex flex-col gap-2">
        <p className="flex items-baseline gap-2">
          <span className="font-display text-5xl leading-none font-medium whitespace-nowrap text-primary tabular-nums sm:text-6xl">
            {fmt(WITH_MIN)}
          </span>
          <span className="text-sm text-muted-foreground">
            pra conferir e mandar imprimir
          </span>
        </p>
        <TimeBar minutes={WITH_MIN} tone="good" />
      </div>

      <ol className="flex flex-col gap-2.5">
        {STEPS.map((s) => (
          <li key={s.text} className="flex items-center gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--sage-deep)] text-white">
              <s.icon className="size-3.5" strokeWidth={3} aria-hidden="true" />
            </span>
            <span className="text-pretty">{s.text}</span>
          </li>
        ))}
      </ol>

      <p className="compare-saved mt-auto flex items-center gap-3 rounded-2xl bg-[color-mix(in_oklch,var(--sage),white_55%)] p-4 text-[var(--sage-deep)]">
        <Clock className="size-6 shrink-0" aria-hidden="true" />
        <span>
          <span className="font-display text-2xl font-medium tabular-nums">
            {fmt(saved)}
          </span>{" "}
          <span className="font-medium">de volta em cada pedido</span>
          <span className="block text-sm opacity-80">
            pra produzir e vender mais
          </span>
        </span>
      </p>
    </article>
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
