"use client";
// Tutorial guiado do painel (spec §6.2.1): "coach marks" sem biblioteca. A tela escurece e só a parte importante
// fica clara (um recorte), com um balão ao lado que não cobre o recorte. O escuro bloqueia o resto do painel; só o
// recorte recebe toques.
// A etapa avança quando o dado existe no banco (consulta /api/painel/tour) ou pelo clique (etapas de clique).
import { cn } from "cn";
import { Loader2Icon, PartyPopperIcon, SparklesIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  ackTourStepAction,
  exitTourAction,
  skipTourStepAction,
} from "@/app/painel/tour-actions";
import { Button } from "@/components/ui/button";
import type { TourStatus } from "@/lib/panel/tour";
import { HomeScreenStep } from "./home-screen-step";
import {
  pickPhase,
  TOUR_UI,
  type TourModal,
  type TourPhase,
} from "./tour-steps";

const POLL_MS = 1500;
const POLL_SLOW_MS = 5000;
/**
 * Sem achar o alvo por este tempo (depois que a tela terminou de carregar): oferece "Ir para ..." (ou dica solta,
 * se já está na tela certa). A tela carregando (`data-page-loading`) não conta: em desenvolvimento a primeira
 * abertura de cada tela demora vários segundos.
 */
const MISSING_MS = 2500;
const PAD = 6;
const GUTTER = 16;
/** Distância entre o recorte e o balão. */
const GAP = 12;
const BALLOON_MAX = 360;
const Z = "z-[70]";
/** Escuro do tutorial (inline: não depende de classe gerada). */
const SCRIM = { backgroundColor: "rgb(28 12 18 / 0.72)" };
const SCRIM_LIGHT = { backgroundColor: "rgb(28 12 18 / 0.45)" };

type Rect = { top: number; left: number; width: number; height: number };

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), Math.max(min, max));

/**
 * Onde o balão cabe inteiro sem cobrir o recorte: abaixo, acima, à direita ou à esquerda (nesta ordem).
 * `null` = não cabe em lugar nenhum (o balão vai fixo na borda da tela oposta ao alvo).
 */
function placeBalloon(
  hole: Rect,
  vw: number,
  vh: number,
  w: number,
  h: number,
): CSSProperties | null {
  const bottom = hole.top + hole.height;
  const right = hole.left + hole.width;
  const x = clamp(hole.left + hole.width / 2 - w / 2, GUTTER, vw - GUTTER - w);
  const y = clamp(hole.top + hole.height / 2 - h / 2, GUTTER, vh - GUTTER - h);
  if (vh - bottom - GAP - GUTTER >= h)
    return { top: bottom + GAP, left: x, width: w };
  if (hole.top - GAP - GUTTER >= h)
    return { top: hole.top - GAP - h, left: x, width: w };
  if (vw - right - GAP - GUTTER >= w)
    return { top: y, left: right + GAP, width: w };
  if (hole.left - GAP - GUTTER >= w)
    return { top: y, left: hole.left - GAP - w, width: w };
  return null;
}

function isVisible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const check = (el as HTMLElement).checkVisibility;
  return typeof check === "function"
    ? check.call(el, { visibilityProperty: true, opacityProperty: true })
    : true;
}

function findTarget(ids: string[]): HTMLElement | null {
  for (const id of ids) {
    for (const el of document.querySelectorAll<HTMLElement>(
      `[data-tour="${id}"]`,
    )) {
      if (isVisible(el)) return el;
    }
  }
  return null;
}

/** Diálogo/folha aberto (do próprio painel): o tutorial sai da frente enquanto a vendedora preenche. */
function openDialog(): Element | null {
  for (const el of document.querySelectorAll(
    '[data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="alert-dialog-content"]',
  )) {
    if (isVisible(el)) return el;
  }
  return null;
}

type View =
  | { kind: "searching" }
  | { kind: "missing" }
  | { kind: "hidden" }
  | { kind: "spot"; hole: Rect; offscreen: boolean };

function sameView(a: View, b: View): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function PanelTour({
  initial,
  app,
}: {
  initial: TourStatus | null;
  /** Nome e ícone da loja na tela inicial (etapa "homeScreen"). */
  app: { storeName: string; iconUrl: string };
}) {
  const [status, setStatus] = useState(initial);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => setMounted(true), []);
  useEffect(() => setStatus(initial), [initial]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/painel/tour", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { status: TourStatus | null };
      setStatus((prev) =>
        JSON.stringify(prev) === JSON.stringify(data.status)
          ? prev
          : data.status,
      );
    } catch {
      // Rede instável: tenta de novo no próximo ciclo.
    }
  }, []);

  // Ao trocar de tela e, nas etapas validadas pelo banco, a cada poucos segundos.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname só dispara a consulta
  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);
  // Etapas de dado: consulta rápida. Etapas de clique: de vez em quando (outra aba/aparelho pode ter avançado).
  const active = status !== null;
  const interval = status?.check === "fact" ? POLL_MS : POLL_SLOW_MS;
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, interval);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [active, interval, refresh]);

  const [pending, startTransition] = useTransition();
  const change = useCallback(
    (action: "ack" | "skip" | "exit", step: string) =>
      startTransition(async () => {
        const run =
          action === "ack"
            ? ackTourStepAction
            : action === "exit"
              ? exitTourAction
              : skipTourStepAction;
        let r: Awaited<ReturnType<typeof run>>;
        try {
          r = await run(step);
        } catch {
          // Resposta perdida (rede, recarga do servidor): o banco diz onde paramos.
          await refresh();
          return;
        }
        if (!r.ok) {
          toast.error(r.error);
          void refresh();
          return;
        }
        setStatus(r.status);
        // Nunca troca de tela sozinho (nem no "Refazer tutorial"): se a etapa seguinte é em outra tela, a fase de
        // navegação destaca o item do menu e a vendedora toca nele (é assim que ela aprende onde fica).
        if (!r.status) router.refresh();
      }),
    [refresh, router],
  );

  if (!mounted || !status) return null;
  const ui = TOUR_UI[status.step];
  const progress = <Progress number={status.number} total={status.total} />;

  if (status.step === "homeScreen") {
    return createPortal(
      <HomeScreenStep
        progress={progress}
        storeName={app.storeName}
        iconUrl={app.iconUrl}
        pending={pending}
        replay={status.replay}
        onSkip={() => change("skip", status.step)}
        onNext={() => change("ack", status.step)}
        onExit={() => change("exit", status.step)}
        onAdded={() => void refresh()}
      />,
      document.body,
    );
  }

  if (ui.modal) {
    return createPortal(
      <ModalStep
        modal={ui.modal}
        progress={progress}
        finish={status.step === "finish"}
        pending={pending}
        onConfirm={() => change("ack", status.step)}
        onExit={status.replay ? () => change("exit", status.step) : undefined}
      />,
      document.body,
    );
  }

  const picked = pickPhase(ui, pathname);
  if (!picked) return null;
  return createPortal(
    <Spotlight
      key={`${status.step}-${picked.index}`}
      phase={picked.phase}
      progress={progress}
      optional={!status.required}
      validated={status.check === "fact"}
      home={ui.home}
      atHome={pathname === ui.home.href}
      pending={pending}
      replay={status.replay}
      onSkip={() => change("skip", status.step)}
      onAck={() => change("ack", status.step)}
      onExit={() => change("exit", status.step)}
    />,
    document.body,
  );
}

function Progress({ number, total }: { number: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-semibold tracking-wide text-primary uppercase">
        Passo {number} de {total}
      </span>
      <span
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary/15"
        aria-hidden
      >
        <span
          className="block h-full rounded-full bg-primary transition-all"
          style={{ width: `${(number / total) * 100}%` }}
        />
      </span>
    </div>
  );
}

function ModalStep({
  modal,
  progress,
  finish,
  pending,
  onConfirm,
  onExit,
}: {
  modal: TourModal;
  progress: React.ReactNode;
  finish: boolean;
  pending: boolean;
  onConfirm: () => void;
  /** "Rever tutorial": dá para sair a qualquer momento. */
  onExit?: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  const Icon = finish ? PartyPopperIcon : SparklesIcon;
  return (
    <div
      className={cn("fixed inset-0 flex items-center justify-center px-4", Z)}
      style={SCRIM}
      data-tour-ui
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-modal-title"
        className="w-full max-w-md rounded-3xl bg-card p-6 shadow-2xl ring-1 ring-foreground/5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
      >
        {progress}
        <span className="mt-5 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="size-6" />
        </span>
        <h2
          id="tour-modal-title"
          className="mt-3 text-2xl font-bold tracking-tight"
        >
          {modal.title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{modal.body}</p>
        {modal.items ? (
          <ol className="mt-4 grid gap-2 text-sm">
            {modal.items.map((item, i) => (
              <li key={item} className="flex items-center gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {i + 1}
                </span>
                {item}
              </li>
            ))}
          </ol>
        ) : null}
        <Button
          ref={button}
          className="mt-6 h-12 w-full rounded-xl text-base font-semibold"
          disabled={pending}
          onClick={onConfirm}
        >
          {pending ? <Loader2Icon className="animate-spin" /> : null}
          {modal.cta}
        </Button>
        {onExit && !finish ? (
          <Button
            variant="ghost"
            className="mt-2 h-11 w-full rounded-xl"
            disabled={pending}
            onClick={onExit}
          >
            Sair do tutorial
          </Button>
        ) : null}
      </section>
    </div>
  );
}

function Spotlight({
  phase,
  progress,
  optional,
  validated,
  home,
  atHome,
  pending,
  replay,
  onSkip,
  onAck,
  onExit,
}: {
  phase: TourPhase;
  progress: React.ReactNode;
  optional: boolean;
  validated: boolean;
  home: { href: string; label: string };
  atHome: boolean;
  pending: boolean;
  /** "Rever tutorial": cada etapa avança por "Próximo" e dá para sair. */
  replay: boolean;
  onSkip: () => void;
  onAck: () => void;
  onExit: () => void;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "searching" });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [collapsed, setCollapsed] = useState(false);
  const targetRef = useRef<HTMLElement | null>(null);
  // Altura real do balão (para saber se ele cabe ao lado do recorte).
  const balloonRef = useRef<HTMLElement>(null);
  const [balloonH, setBalloonH] = useState(200);
  useLayoutEffect(() => {
    const h = balloonRef.current?.offsetHeight;
    if (h && Math.abs(h - balloonH) > 1) setBalloonH(h);
  });
  const onAckRef = useRef(onAck);
  onAckRef.current = onAck;

  // Acompanha o alvo a cada quadro (rolagem, teclado do celular, conteúdo que carrega depois).
  useEffect(() => {
    if (phase.passive) return;
    let since = performance.now();
    let frame = 0;
    let last: View = { kind: "searching" };
    let revealed = false;
    const tick = () => {
      const el = findTarget(phase.targets);
      // Alvo dentro de uma seção minimizada: abre a seção (uma vez por fase) antes de apontar.
      if (!el && phase.reveal && !revealed) {
        const toggle = document.querySelector<HTMLElement>(
          `[data-tour="${phase.reveal}"][aria-expanded="false"]`,
        );
        if (toggle) {
          revealed = true;
          toggle.click();
        }
      }
      let next: View;
      const dialog = openDialog();
      const loading = !el && document.querySelector("[data-page-loading]");
      if (loading) {
        since = performance.now();
        next = { kind: "searching" };
      } else if (el && dialog && !dialog.contains(el)) {
        next = { kind: "hidden" };
      } else if (!el) {
        next =
          dialog && !dialog.closest("[data-tour-ui]")
            ? { kind: "hidden" }
            : performance.now() - since > MISSING_MS
              ? { kind: "missing" }
              : { kind: "searching" };
      } else {
        if (el !== targetRef.current) {
          targetRef.current = el;
          const r = el.getBoundingClientRect();
          // Cabe na tela: centraliza (nada cortado). Maior que a tela: começa pelo topo dele.
          const tall = r.height > window.innerHeight - GUTTER * 2;
          if (r.top < GUTTER || r.bottom > window.innerHeight - GUTTER)
            el.scrollIntoView({
              block: tall ? "start" : "center",
              behavior: "instant",
            });
        }
        const r = el.getBoundingClientRect();
        const hole = {
          top: Math.round(r.top - PAD),
          left: Math.round(r.left - PAD),
          width: Math.round(r.width + PAD * 2),
          height: Math.round(r.height + PAD * 2),
        };
        next = {
          kind: "spot",
          hole,
          offscreen: r.bottom < 0 || r.top > window.innerHeight,
        };
      }
      if (!sameView(next, last)) {
        last = next;
        setView(next);
      }
      setViewport((v) =>
        v.w === window.innerWidth && v.h === window.innerHeight
          ? v
          : { w: window.innerWidth, h: window.innerHeight },
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  // Etapas de clique: tocar no alvo confirma (o link segue normalmente, ex.: abre a loja numa aba nova).
  useEffect(() => {
    if (!phase.ackOnClick) return;
    const onClick = (e: MouseEvent) => {
      const el = targetRef.current;
      if (el && e.target instanceof Node && el.contains(e.target))
        onAckRef.current();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [phase.ackOnClick]);

  const footer =
    replay && phase.nav ? (
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          disabled={pending}
          className="-ml-2 inline-flex h-10 items-center rounded-lg px-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          data-testid="tour-exit"
        >
          Sair do tutorial
        </button>
        <span className="text-xs text-muted-foreground">
          Toque no item destacado
        </span>
      </div>
    ) : replay ? (
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          disabled={pending}
          className="-ml-2 inline-flex h-10 items-center rounded-lg px-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          data-testid="tour-exit"
        >
          Sair do tutorial
        </button>
        <Button
          className="h-10 rounded-xl px-5"
          disabled={pending}
          onClick={onAck}
          data-testid="tour-next"
        >
          {pending ? <Loader2Icon className="animate-spin" /> : null}
          Próximo
        </Button>
      </div>
    ) : (
      <div className="mt-3 flex items-center justify-between gap-2">
        {optional ? (
          <button
            type="button"
            onClick={onSkip}
            disabled={pending}
            className="-ml-2 inline-flex h-10 items-center rounded-lg px-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Deixar para depois
          </button>
        ) : (
          <span className="text-xs text-muted-foreground">
            {validated
              ? "Assim que você salvar, o tutorial continua."
              : "Etapa obrigatória"}
          </span>
        )}
        {pending ? (
          <Loader2Icon className="size-4 animate-spin text-primary" />
        ) : null}
      </div>
    );

  const card = (extra?: React.ReactNode) => (
    <>
      {progress}
      <h2 id="tour-title" className="mt-2 text-lg leading-snug font-bold">
        {phase.title}
      </h2>
      <p className="mt-1 text-sm text-foreground/80">{phase.body}</p>
      {extra}
      {footer}
    </>
  );

  // Dica solta (sem escurecer): esperando algo acontecer ou alvo que não apareceu na tela certa.
  if (phase.passive || (view.kind === "missing" && atHome)) {
    return (
      <Docked collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)}>
        {card()}
      </Docked>
    );
  }
  if (view.kind === "hidden") return null;
  if (view.kind === "searching") {
    return (
      <div
        className={cn("fixed inset-0", Z)}
        style={SCRIM_LIGHT}
        data-tour-ui
      />
    );
  }
  if (view.kind === "missing") {
    return (
      <div
        className={cn("fixed inset-0 flex items-center justify-center px-4", Z)}
        style={SCRIM}
        data-tour-ui
      >
        <section
          role="dialog"
          aria-labelledby="tour-title"
          className="w-full max-w-sm rounded-3xl bg-card p-5 shadow-2xl"
        >
          {card(
            <Button
              className="mt-4 h-12 w-full rounded-xl text-base font-semibold"
              onClick={() => router.push(home.href)}
            >
              Ir para {home.label}
            </Button>,
          )}
        </section>
      </div>
    );
  }

  const { hole } = view;
  const vw = viewport.w || window.innerWidth;
  const vh = viewport.h || window.innerHeight;
  const width = Math.min(BALLOON_MAX, vw - GUTTER * 2);
  const placed = view.offscreen
    ? null
    : placeBalloon(hole, vw, vh, width, balloonH);
  const docked = phase.docked || !placed;
  const shade = "pointer-events-auto fixed";
  const mask = (
    <>
      <div
        className={shade}
        style={{
          ...SCRIM,
          top: 0,
          left: 0,
          right: 0,
          height: Math.max(0, hole.top),
        }}
      />
      <div
        className={shade}
        style={{
          ...SCRIM,
          top: hole.top + hole.height,
          left: 0,
          right: 0,
          bottom: 0,
        }}
      />
      <div
        className={shade}
        style={{
          ...SCRIM,
          top: hole.top,
          left: 0,
          width: Math.max(0, hole.left),
          height: hole.height,
        }}
      />
      <div
        className={shade}
        style={{
          ...SCRIM,
          top: hole.top,
          left: hole.left + hole.width,
          right: 0,
          height: hole.height,
        }}
      />
    </>
  );

  if (docked) {
    return (
      <div className={cn("pointer-events-none fixed inset-0", Z)} data-tour-ui>
        {mask}
        <Docked
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
          nested
          // Fora do caminho: na borda oposta à parte importante.
          edge={
            !phase.docked && hole.top + hole.height / 2 < vh / 2
              ? "bottom"
              : "top"
          }
        >
          {card(
            view.offscreen ? (
              <Button
                variant="outline"
                className="mt-3 h-11 w-full rounded-xl"
                onClick={() =>
                  targetRef.current?.scrollIntoView({
                    block: "center",
                    behavior: "smooth",
                  })
                }
              >
                Mostrar onde tocar
              </Button>
            ) : null,
          )}
        </Docked>
      </div>
    );
  }

  return (
    <div className={cn("pointer-events-none fixed inset-0", Z)} data-tour-ui>
      {mask}
      <section
        ref={balloonRef}
        role="dialog"
        aria-labelledby="tour-title"
        aria-live="polite"
        className="pointer-events-auto fixed max-h-[60dvh] overflow-y-auto rounded-3xl bg-card p-4 shadow-2xl ring-1 ring-foreground/5"
        style={placed}
      >
        {card()}
      </section>
    </div>
  );
}

function Docked({
  children,
  collapsed,
  onToggle,
  nested = false,
  edge = "top",
}: {
  children: React.ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  nested?: boolean;
  edge?: "top" | "bottom";
}) {
  const body = (
    <section
      role="dialog"
      aria-labelledby="tour-title"
      aria-live="polite"
      className={cn(
        "pointer-events-auto fixed inset-x-0 mx-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-card p-4 shadow-2xl ring-2 ring-primary/40",
        edge === "top"
          ? "top-[max(0.5rem,env(safe-area-inset-top))]"
          : "bottom-[max(0.5rem,env(safe-area-inset-bottom))]",
        collapsed && "p-0",
      )}
    >
      {collapsed ? (
        <button
          type="button"
          onClick={onToggle}
          className="flex h-11 w-full items-center gap-2 rounded-3xl px-4 text-sm font-semibold text-primary"
        >
          <SparklesIcon className="size-4" />
          Ver a dica do tutorial
        </button>
      ) : (
        <>
          {/* A barra de progresso (1º filho) deixa espaço para o "Esconder". */}
          <div className="[&>div:first-child]:pr-20">{children}</div>
          <button
            type="button"
            onClick={onToggle}
            className="absolute top-2 right-3 h-8 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Esconder
          </button>
        </>
      )}
    </section>
  );
  if (nested) return body;
  return (
    <div className={cn("pointer-events-none fixed inset-0", Z)} data-tour-ui>
      {body}
    </div>
  );
}
