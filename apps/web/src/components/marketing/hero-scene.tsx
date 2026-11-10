"use client";

import { estimateSavings, SAVINGS_DEFAULT_MINUTES } from "@capaki/domain";
import { FileCheck2 } from "lucide-react";
import {
  type CSSProperties,
  memo,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { formatNumber } from "./money";

// Exemplo do hero: volume típico da vendedora caseira (PRODUCT.md: 10 a 100 por mês).
const EXAMPLE_PRODUCTS_PER_MONTH = 30;
// Uma volta por cliente: ela monta outro produto da loja (modelo de capa, arame, miolo) e
// digita o nome. Cada modelo tem estampa, lugar do nome e lugar do ano próprios (CSS em
// .scene-cover[data-model]); o PDF só muda depois do envio.
const ORDERS = [
  {
    model: "bolinhas",
    name: "Mariana",
    wire: "Prata",
    wireColor: "var(--wire)",
    interior: "Semanal",
  },
  {
    model: "listras",
    name: "Beatriz",
    wire: "Dourado",
    wireColor: "oklch(0.76 0.11 85)",
    interior: "Diário",
  },
  {
    model: "xadrez",
    name: "Ana Clara",
    wire: "Rosa",
    wireColor: "oklch(0.7 0.12 10)",
    interior: "Mensal",
  },
  {
    model: "ceu",
    name: "Júlia",
    wire: "Preto",
    wireColor: "oklch(0.32 0.02 15)",
    interior: "Diário",
  },
] as const;
type Order = (typeof ORDERS)[number];
type CoverModel = Order["model"];
const FIRST = ORDERS[0];
const orderOf = (model: CoverModel): Order =>
  ORDERS.find((o) => o.model === model) ?? FIRST;
const RINGS = Array.from({ length: 9 }, (_, i) => `ring-${i}`);
const HERO_SAVINGS = estimateSavings({
  productsPerMonth: EXAMPLE_PRODUCTS_PER_MONTH,
  minutesPerProduct: SAVINGS_DEFAULT_MINUTES,
});

type Phase = "type" | "press" | "send" | "done";

interface SceneState {
  typed: string;
  printed: string;
  /** Modelo na tela do celular e modelo já impresso no PDF. */
  model: CoverModel;
  printedModel: CoverModel;
  phase: Phase;
  /** O ciclo já rodou uma vez (antes disso vale a animação de chegada). */
  looping: boolean;
  /** Quantas folhas a impressora já soltou: cada uma é uma folha nova (refaz a animação). */
  prints: number;
}

// Tempos de uma volta: apagar, digitar, tocar em enviar, a seta desenhar, o PDF chegar.
const ERASE_MS = 45;
const TYPE_MS = 110;
const BEFORE_PRESS_MS = 450;
const PRESS_MS = 260;
const SEND_MS = 750;
const SWAP_MS = 520;
const DONE_MS = 2800;

/**
 * A cliente digita, toca em "Enviar pedido" e o mesmo nome chega no PDF. Sem animação (e antes
 * de hidratar), a cena fica no estado final com o primeiro nome.
 */
function useSceneLoop(target: RefObject<HTMLElement | null>): SceneState {
  const [state, setState] = useState<SceneState>({
    typed: FIRST.name,
    printed: FIRST.name,
    model: FIRST.model,
    printedModel: FIRST.model,
    phase: "done",
    looping: false,
    prints: 0,
  });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Pausa quando a cena sai da tela ou a aba fica escondida: o ciclo espera aqui.
    let onScreen = true;
    let resume: (() => void) | null = null;
    const running = () => onScreen && document.visibilityState === "visible";
    const wake = () => {
      if (running() && resume) {
        resume();
        resume = null;
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      wake();
    });
    if (target.current) observer.observe(target.current);
    document.addEventListener("visibilitychange", wake);
    const wait = async (ms: number) => {
      await new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
      });
      if (!running())
        await new Promise<void>((resolve) => {
          resume = resolve;
        });
    };
    const set = (patch: Partial<SceneState>) => {
      if (alive) setState((s) => ({ ...s, ...patch }));
    };

    (async () => {
      let typed: string = FIRST.name;
      let index = 0;
      let prints = 0;
      await wait(DONE_MS);
      while (alive) {
        index = (index + 1) % ORDERS.length;
        const order = ORDERS[index] ?? FIRST;
        const next = order.name;
        set({ phase: "type", looping: true });
        while (typed.length > 0 && alive) {
          typed = typed.slice(0, -1);
          set({ typed });
          await wait(ERASE_MS);
        }
        // Com o campo vazio, ela troca de modelo e escreve o novo nome.
        set({ model: order.model });
        await wait(SWAP_MS);
        for (let n = 1; n <= next.length && alive; n++) {
          typed = next.slice(0, n);
          set({ typed });
          await wait(TYPE_MS);
        }
        await wait(BEFORE_PRESS_MS);
        set({ phase: "press" });
        await wait(PRESS_MS);
        set({ phase: "send" });
        await wait(SEND_MS);
        prints += 1;
        set({
          phase: "done",
          printed: next,
          printedModel: order.model,
          prints,
        });
        await wait(DONE_MS);
      }
    })();

    return () => {
      alive = false;
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [target]);

  return state;
}

/**
 * Capa de agenda com espiral: a mesma no celular e impressa no PDF. Memo: enquanto a cliente
 * digita, só a capa do celular muda; a do PDF não refaz.
 */
const AgendaCover = memo(function AgendaCover({
  name,
  model,
}: {
  name: string;
  model: CoverModel;
}) {
  return (
    <div
      className="scene-cover"
      data-model={model}
      style={{ "--ring": orderOf(model).wireColor } as CSSProperties}
    >
      {/* A chave refaz a arte ao trocar de modelo, para a troca aparecer. */}
      <div key={model} className="scene-cover-art">
        <div className="scene-plate">
          <span className="scene-plate-name font-display">{name || " "}</span>
          <span className="scene-plate-year">2027</span>
        </div>
      </div>
      <div className="scene-cover-rings">
        {RINGS.map((ring) => (
          <span key={ring} />
        ))}
      </div>
    </div>
  );
});

// Marcas de corte nos quatro cantos da capa impressa.
const CROP_CORNERS = ["tl", "tr", "bl", "br"] as const;

/**
 * Folha que sai da impressora: a capa do PDF (sem o arame, que não é impresso) com marcas de
 * corte e a régua de conferência. Memo pelo mesmo motivo da capa: digitar não refaz a folha.
 */
const Printout = memo(function Printout({
  name,
  model,
}: {
  name: string;
  model: CoverModel;
}) {
  return (
    <div className="scene-printout">
      <div className="scene-printout-art">
        {CROP_CORNERS.map((corner) => (
          <span key={corner} className="scene-crop" data-corner={corner} />
        ))}
        <AgendaCover name={name} model={model} />
      </div>
      <span className="scene-printout-ruler" />
    </div>
  );
});

/** Impressora da vendedora: imprime a capa assim que o PDF chega. */
function Printer({
  name,
  model,
  prints,
}: {
  name: string;
  model: CoverModel;
  prints: number;
}) {
  return (
    <div className="scene-printer">
      <svg
        aria-hidden="true"
        className="scene-printer-body"
        viewBox="0 0 200 76"
        fill="none"
      >
        <defs>
          <linearGradient id="scene-printer-shell" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="pr-shell-top" />
            <stop offset="1" className="pr-shell-bottom" />
          </linearGradient>
        </defs>
        {/* Sombra no chão e pés. */}
        <ellipse cx="100" cy="72" rx="92" ry="3.2" className="pr-floor" />
        <rect x="16" y="64" width="16" height="5" rx="2" className="pr-foot" />
        <rect x="168" y="64" width="16" height="5" rx="2" className="pr-foot" />
        {/* Bandeja de entrada com papel em branco atrás. */}
        <path d="M44 17 52 3h96l8 14Z" className="pr-tray" />
        <rect x="60" y="0" width="80" height="16" rx="1" className="pr-blank" />
        <rect x="64" y="3" width="72" height="13" rx="1" className="pr-blank" />
        {/* Corpo e tampa. */}
        <rect
          x="4"
          y="14"
          width="192"
          height="52"
          rx="12"
          fill="url(#scene-printer-shell)"
        />
        <path
          d="M4 33V26a12 12 0 0 1 12-12h168a12 12 0 0 1 12 12v7Z"
          className="pr-lid"
        />
        <path d="M8 33h184" className="pr-seam" />
        <path d="M20 17.5h160" className="pr-shine" />
        {/* Painel: visor com a barra de progresso, dois botões e a luz. */}
        <rect
          x="120"
          y="18.5"
          width="38"
          height="11"
          rx="2.5"
          className="pr-screen"
        />
        <rect
          x="124"
          y="22.8"
          width="30"
          height="2.4"
          rx="1.2"
          className="pr-track"
        />
        <rect
          x="124"
          y="22.8"
          width="30"
          height="2.4"
          rx="1.2"
          className="pr-progress"
        />
        <circle cx="167" cy="24" r="3.4" className="pr-button" />
        <circle cx="177" cy="24" r="3.4" className="pr-button" />
        <circle cx="188" cy="24" r="2.2" className="pr-led" />
        {/* Ventilação e etiqueta do tamanho do papel. */}
        <path d="M16 40h22M16 44.5h22M16 49h22" className="pr-vent" />
        <rect
          x="166"
          y="39"
          width="18"
          height="9"
          rx="2"
          className="pr-badge"
        />
        <text x="175" y="45.6" textAnchor="middle" className="pr-badge-text">
          A4
        </text>
        {/* Saída do papel e a aba da frente. */}
        <rect x="34" y="52" width="132" height="6" rx="3" className="pr-slot" />
        <path d="M38 58.6h124" className="pr-slot-lip" />
      </svg>
      <div className="scene-printer-out">
        <Printout key={prints} name={name} model={model} />
      </div>
    </div>
  );
}

/**
 * Hero: antes → depois numa cena só. A cliente digita o nome no celular, envia, e o mesmo nome
 * sai no PDF pronto, e a impressora da vendedora imprime a capa.
 */
export function HeroScene() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const { typed, printed, model, printedModel, phase, looping, prints } =
    useSceneLoop(sceneRef);
  const { hoursSaved } = HERO_SAVINGS;

  return (
    <figure className="mx-auto w-full max-w-[30rem]">
      <figcaption className="sr-only">
        Pelo link da loja, a cliente escolhe o modelo de capa, o arame e o
        miolo, escreve o nome e envia. A vendedora recebe o PDF pronto para
        imprimir, com tudo o que ela escolheu. Com {EXAMPLE_PRODUCTS_PER_MONTH}{" "}
        produtos por mês, ela ganha {formatNumber(hoursSaved)} horas.
      </figcaption>
      <div
        ref={sceneRef}
        className="scene"
        data-phase={phase}
        data-looping={looping || undefined}
        aria-hidden="true"
      >
        {/* Folha do PDF: o que a vendedora recebe. */}
        <div className="scene-sheet">
          <span className="washi scene-sheet-tape" />
          <div className="scene-sheet-head">
            <FileCheck2 className="scene-sheet-icon" />
            pedido-1043.pdf
          </div>
          <div className="scene-sheet-print">
            <AgendaCover name={printed} model={printedModel} />
            <div className="scene-sheet-back">
              <span className="font-display">Ana Papelaria</span>
            </div>
          </div>
          <div className="scene-sheet-foot">
            <span>A5 · {orderOf(printedModel).interior}</span>
            <span className="scene-stamp">
              Pronto<span className="scene-stamp-more"> para imprimir</span>
            </span>
          </div>
        </div>

        {/* Seta feita à mão: tracejada em repouso, desenha quando o pedido sai. */}
        <svg
          aria-hidden="true"
          className="scene-arrow"
          viewBox="0 0 100 90"
          fill="none"
        >
          <path className="scene-arrow-rest" d="M47 74C53 72 50 52 52 41" />
          <path
            className="scene-arrow-ink"
            d="M47 74C53 72 50 52 52 41"
            pathLength={1}
          />
          <path className="scene-arrow-head" d="M49.9 43.1L52 41l1.2 2.7" />
        </svg>

        {/* Celular da cliente. */}
        <div className="scene-phone">
          <div className="scene-screen">
            <span className="scene-island" />
            <div className="scene-store">
              <span className="scene-avatar font-display">AP</span>
              <span>Ana Papelaria</span>
            </div>
            <p className="scene-product">Agenda 2027 · R$ 64,90</p>
            <AgendaCover name={typed} model={model} />
            {/* Opções escolhidas: o produto é mais que a capa. */}
            <div className="scene-options">
              <span>
                <i style={{ background: orderOf(model).wireColor }} />
                Arame {orderOf(model).wire.toLowerCase()}
              </span>
              <span>Miolo {orderOf(model).interior.toLowerCase()}</span>
            </div>
            <span className="scene-label">Nome na capa</span>
            <span className="scene-field">
              {typed}
              <span className="scene-caret" />
            </span>
            <span className="scene-send">Enviar pedido</span>
          </div>
        </div>

        {/* Impressora: a capa do PDF sai impressa. */}
        <Printer name={printed} model={printedModel} prints={prints} />
      </div>
      <p className="mt-3 text-center text-sm text-pretty text-muted-foreground">
        {SAVINGS_DEFAULT_MINUTES} min de arte por produto viram zero: o pedido
        chega pronto, você confere e imprime.
      </p>
    </figure>
  );
}
