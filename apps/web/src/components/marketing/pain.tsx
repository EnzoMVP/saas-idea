import { Bell, Check, Clock, FileCheck2 } from "lucide-react";
import type { CSSProperties } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { LogoMark } from "./logo";
import { WithoutChat } from "./pain-chat";
import { PlayOnView } from "./play-on-view";
import { Scribble } from "./primitives";
import { fmtMinutes, TimeBar, WITH_MIN, WITHOUT_MIN } from "./time-bar";

/**
 * A dor da vendedora (logo depois do hero), em comparação lado a lado: o mesmo pedido de agenda
 * montado no WhatsApp (das 10:02 às 11:45) e com a loja. Depois, a virada: o pedido já chega
 * pronto para imprimir. Os tempos são do exemplo ilustrado (o mesmo do vídeo de divulgação).
 */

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
            e começa de novo quando a cliente pede uma mudança. Leia a conversa
            e veja o mesmo pedido chegando pronto.
          </p>
        </div>

        <PlayOnView className="compare grid gap-4 md:grid-cols-2 md:gap-6">
          <WithoutChat />
          <With />
        </PlayOnView>
      </div>

      <Turn />
    </section>
  );
}

/** O que a vendedora recebe no painel: o pedido montado pela cliente, pronto para imprimir. */
const ORDER = [
  ["Capa", "Floral rosa"],
  ["Nome", "Ana Luísa"],
  ["Tamanho", "A5"],
  ["Miolo", "Semanal"],
  ["Arame", "Dourado"],
] as const;

function With() {
  const saved = WITHOUT_MIN - WITH_MIN;
  return (
    <article
      aria-labelledby="com-title"
      className="compare-card flex min-w-0 flex-col gap-4 rounded-[1.75rem] border-2 border-primary/40 bg-card p-4 shadow-[0_24px_60px_-36px_var(--primary)] sm:p-6"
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
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-5xl leading-none font-medium whitespace-nowrap text-primary tabular-nums sm:text-6xl">
            {fmtMinutes(WITH_MIN)}
          </span>
          <span className="text-sm text-muted-foreground">
            pra conferir e mandar imprimir
          </span>
        </p>
        <TimeBar minutes={WITH_MIN} tone="good" />
      </div>

      {/* Pedido como aparece no painel da vendedora (ilustração, sem ação). */}
      <div className="order-card flex flex-col gap-4 rounded-2xl border border-border bg-background p-4 shadow-[0_18px_40px_-30px_var(--ink)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">Pedidos</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
            <Bell className="size-3" aria-hidden="true" />
            Novo pedido
          </span>
        </div>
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
              <span className="text-sm text-muted-foreground">
                Agenda 2027 · Ana Luísa
              </span>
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

      <p className="compare-saved mt-auto flex items-center gap-3 rounded-2xl bg-[color-mix(in_oklch,var(--sage),white_55%)] p-4 text-[var(--sage-deep)]">
        <Clock className="size-6 shrink-0" aria-hidden="true" />
        <span>
          <span className="font-display text-2xl font-medium tabular-nums">
            {fmtMinutes(saved)}
          </span>{" "}
          <span className="font-medium">de volta em cada pedido</span>
          <span className="block text-sm opacity-80">
            A cliente escolheu tudo e escreveu o nome certinho.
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
