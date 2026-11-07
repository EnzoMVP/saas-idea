"use client";

import {
  Bell,
  BookOpen,
  Camera,
  Check,
  Download,
  Link2,
  MessageCircle,
} from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { APP_URL } from "@/lib/brand";
import { cn } from "@/lib/utils";

interface TutorialStep {
  title: string;
  text: string;
  bullets: string[];
  mock: ReactNode;
}

// Domínio definitivo ainda em aberto (spec §11): mostra o endereço configurado do site.
const STORE_LINK = `${new URL(APP_URL).host}/sua-loja`;

const STEPS: TutorialStep[] = [
  {
    title: "Crie sua loja",
    text: "Com o pacote de créditos escolhido, cadastre-se com e-mail ou Google e deixe a loja com a sua cara.",
    bullets: [
      "Nome da loja e link só seu",
      "Foto de perfil e capa do perfil",
      "Seu WhatsApp para as clientes falarem com você",
    ],
    mock: <ProfileMock />,
  },
  {
    title: "Cadastre seus materiais",
    text: "Conte para o sistema o que tem na sua bancada. É a sua caixa de peças: tudo o que entra aqui você usa para montar os produtos.",
    bullets: [
      "Tamanhos de capa, com o gabarito de impressão já calculado",
      "Arames e suas cores, miolos, marcadores de página…",
      "As artes das capas, uma a uma ou várias de uma vez",
    ],
    mock: <MaterialsMock />,
  },
  {
    title: "Crie seus produtos",
    text: "O produto é o que você vende: agenda, planner, caderno. Em cada um, marque quais dos seus materiais a cliente pode escolher.",
    bullets: [
      "Tamanhos e preço de cada produto",
      "Arames, miolos e marcadores que valem para ele",
      "Só entram materiais que você cadastrou",
    ],
    mock: <ProductsMock />,
  },
  {
    title: "Monte os modelos prontos",
    text: "Dentro de cada produto, junte capa, arame e marcador e marque onde vai o nome. Além dos modelos, a cliente pode montar o dela do zero.",
    bullets: [
      "Modelos prontos com “Seu nome” e “2027” no lugar",
      "Ou a cliente monta o próprio, com os materiais desse produto",
      "Nos dois casos, ela só escolhe entre as suas opções",
    ],
    mock: <AssembleMock />,
  },
  {
    title: "Divulgue o link",
    text: "Sua loja está no ar. Mande o link e a cliente faz o pedido pelo celular, sem criar conta.",
    bullets: [
      "Bio do Instagram e status do WhatsApp",
      "Grupo e lista de transmissão das clientes",
      "Ela vê a agenda em 3D antes de pedir",
    ],
    mock: <ShareMock />,
  },
  {
    title: "Acompanhe os pedidos",
    text: "Cada pedido novo chega com aviso no celular. Você confere, aprova e imprime.",
    bullets: [
      "Aprove depois de receber o pagamento: só aí usa o crédito",
      "Baixe o PDF pronto, no gabarito certo",
      "Avise a cliente no WhatsApp a cada mudança de status",
    ],
    mock: <OrdersMock />,
  },
];

// Capa + passos. A última página nunca vira.
const PAGE_COUNT = STEPS.length + 1;
const FLIPS = PAGE_COUNT - 1;
// Rolagem por página. A rolagem só escolhe a página; a virada é uma animação com duração própria,
// para ficar fluida mesmo com a roda do mouse (que anda aos saltos).
const SCROLL_PER_FLIP_SVH = 30;
// Fração do trecho de uma página que, rolada, já vira a folha.
const FLIP_THRESHOLD = 0.3;
const FLIP_MS = 820;
const RINGS = Array.from({ length: 11 }, (_, i) => `ring-${i}`);

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

/** Passo a passo da vendedora: um caderno que vira a página conforme a tela desce. */
export function StoreTutorial() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  // Começa animado (o caso comum) para não pular de layout ao hidratar. Vira lista sem movimento
  // ou quando alguma folha não cabe na tela (celular pequeno, celular deitado).
  const [motionOk, setMotionOk] = useState(true);
  const [fits, setFits] = useState(true);
  const animated = motionOk && fits;
  const [current, setCurrent] = useState(0);
  // Largura em que o caderno não coube: só tenta de novo se a largura mudar (girar o celular,
  // redimensionar a janela). Mudança só de altura não conta: no celular, a barra de endereço some
  // e volta durante a rolagem, e tentar de novo ali fazia o caderno virar lista e voltar no meio da
  // rolagem (a página pulava). A altura do palco é em svh, que não muda com essa barra.
  const failedWidth = useRef<number | null>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotionOk(!reduce.matches);
    sync();
    reduce.addEventListener("change", sync);
    return () => reduce.removeEventListener("change", sync);
  }, []);

  // Cabe? No modo caderno, o palco fixo (título, índice e caderno) tem a altura da tela. Se o
  // conteúdo passar do palco ou o texto passar da folha, usa a lista. Notebook baixo (tela pequena
  // ou zoom de 125–150%) e celular pequeno caem aqui.
  useEffect(() => {
    if (!motionOk) return;
    if (!fits) {
      const retry = () => {
        if (window.innerWidth !== failedWidth.current) {
          failedWidth.current = null;
          setFits(true);
        }
      };
      window.addEventListener("resize", retry);
      return () => window.removeEventListener("resize", retry);
    }
    let alive = true;
    let width = window.innerWidth;
    const check = () => {
      if (!alive) return;
      const stage = stageRef.current;
      const stageOverflows = stage
        ? stage.scrollHeight > stage.clientHeight + 1 ||
          [...stage.children].some(
            (child) =>
              child.getBoundingClientRect().top <
              stage.getBoundingClientRect().top - 1,
          )
        : false;
      const faceOverflows = pageRefs.current.some((page) => {
        const face = page?.querySelector<HTMLElement>(".notebook-face");
        return face ? face.scrollHeight > face.clientHeight + 1 : false;
      });
      if (stageOverflows || faceOverflows) {
        failedWidth.current = window.innerWidth;
        setFits(false);
      }
    };
    check();
    // A fonte do título chega depois e pode mudar a altura do texto.
    document.fonts?.ready.then(check);
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      check();
    };
    window.addEventListener("resize", onResize);
    return () => {
      alive = false;
      window.removeEventListener("resize", onResize);
    };
  }, [motionOk, fits]);

  useEffect(() => {
    if (!animated) return;
    // Posição exibida em páginas viradas (fracionária durante a animação).
    let shown = 0;
    let target = 0;
    let tween: { from: number; start: number; duration: number } | null = null;
    let frame = 0;

    // --flip: 0 deitada, 0,5 em pé, 1 do outro lado da espiral. --fade apaga a folha no fim do
    // giro; --shade é a sombra que a folha de cima faz nesta enquanto levanta.
    const paint = (position: number) => {
      pageRefs.current.forEach((page, i) => {
        if (!page) return;
        const flip = i < FLIPS ? clamp01(position - i) : 0;
        const above = i > 0 ? clamp01(position - (i - 1)) : 1;
        page.style.setProperty("--flip", flip.toFixed(4));
        page.style.setProperty("--lift", Math.sin(flip * Math.PI).toFixed(4));
        page.style.setProperty(
          "--fade",
          (1 - clamp01((flip - 0.62) / 0.33)).toFixed(4),
        );
        page.style.setProperty(
          "--shade",
          (above < 1 ? Math.sin(above * Math.PI) : 0).toFixed(4),
        );
        page.style.visibility = flip >= 1 ? "hidden" : "visible";
      });
    };

    // Camada de GPU só enquanto a folha vira; parada, a folha volta a ser comum.
    const setWillChange = (on: boolean) => {
      for (const page of pageRefs.current) {
        if (page) page.style.willChange = on ? "transform" : "";
      }
    };

    const tick = (now: number) => {
      frame = 0;
      if (!tween) return;
      const t = Math.min(1, (now - tween.start) / tween.duration);
      shown = tween.from + (target - tween.from) * easeInOutCubic(t);
      paint(shown);
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        tween = null;
        setWillChange(false);
      }
    };

    // Posição e altura da seção ficam guardadas: a rolagem só lê scrollY, sem forçar layout a
    // cada evento. Medidas de novo quando a página muda de tamanho (resize, seção acima abre).
    let sectionTop = 0;
    let scrollable = 0;
    const measure = () => {
      const section = sectionRef.current;
      if (!section) return;
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      scrollable = section.offsetHeight - window.innerHeight;
    };
    measure();

    const targetFromScroll = () => {
      if (scrollable <= 0) return 0;
      const perFlip = scrollable / FLIPS;
      const scrolled = window.scrollY - sectionTop;
      const page = Math.floor(scrolled / perFlip + 1 - FLIP_THRESHOLD);
      return Math.min(FLIPS, Math.max(0, page));
    };

    const onScroll = () => {
      const next = targetFromScroll();
      if (next === target) return;
      target = next;
      setCurrent(next);
      // Salto de várias páginas (clique no índice, rolagem rápida) vira um pouco mais devagar.
      const distance = Math.abs(target - shown);
      tween = {
        from: shown,
        start: performance.now(),
        duration: FLIP_MS * Math.min(2, Math.max(0.5, Math.sqrt(distance))),
      };
      setWillChange(true);
      if (!frame) frame = requestAnimationFrame(tick);
    };

    // Ao chegar com a página já rolada (recarregar, link direto), mostra sem animar.
    target = targetFromScroll();
    shown = target;
    setCurrent(target);
    paint(shown);
    window.addEventListener("scroll", onScroll, { passive: true });
    const onResize = () => {
      measure();
      onScroll();
    };
    const resizes = new ResizeObserver(onResize);
    resizes.observe(document.body);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      setWillChange(false);
      for (const page of pageRefs.current) {
        page?.style.removeProperty("visibility");
      }
      window.removeEventListener("scroll", onScroll);
      resizes.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [animated]);

  function goTo(page: number) {
    const section = sectionRef.current;
    if (!section) return;
    if (!animated) {
      pageRefs.current[page]?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    // Meio do trecho de rolagem em que essa página fica aberta.
    const top = section.getBoundingClientRect().top + window.scrollY;
    const perFlip = (section.offsetHeight - window.innerHeight) / FLIPS;
    const offset = page === 0 ? 0 : (page - 0.5 + FLIP_THRESHOLD) * perFlip;
    window.scrollTo({ top: top + offset, behavior: "smooth" });
  }

  return (
    <section
      ref={sectionRef}
      id="como-funciona"
      aria-labelledby="como-funciona-title"
      className="relative scroll-mt-16 overflow-x-clip"
      style={
        animated
          ? { height: `calc(${FLIPS * SCROLL_PER_FLIP_SVH}svh + 100svh)` }
          : undefined
      }
    >
      <div
        ref={stageRef}
        className={cn(
          "mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-14",
          animated
            ? "sticky top-16 h-[calc(100svh-4rem)] grid-rows-[auto_minmax(0,1fr)] content-center py-4 lg:grid-rows-[minmax(0,1fr)] lg:py-8"
            : "py-16 sm:py-24",
        )}
      >
        <div className="flex flex-col gap-3 lg:gap-6">
          <h2
            id="como-funciona-title"
            className="font-display text-2xl leading-[1.1] font-medium text-balance sm:text-4xl"
          >
            Sua loja pronta em{" "}
            <span className="text-primary italic">seis passos</span>
          </h2>
          <p className="hidden max-w-md text-pretty text-muted-foreground sm:block sm:text-lg [@media(max-height:720px)]:hidden">
            {animated ? "Role a página para folhear o caderno. " : null}
            Você cadastra seus materiais uma vez, monta os modelos e depois só
            acompanha os pedidos.
          </p>
          {animated ? (
            // Celular: "Pular" na mesma linha da barra de progresso (vem antes no Tab).
            <div className="flex items-center gap-4 lg:contents">
              <a
                href="#duvidas"
                className="order-last inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:underline lg:-my-2 lg:w-fit"
              >
                Pular
                <span className="sr-only sm:not-sr-only"> o passo a passo</span>
              </a>
              <ol className="flex min-w-0 flex-1 gap-1.5 lg:flex-none lg:flex-col lg:gap-1">
                {STEPS.map((step, i) => {
                  const page = i + 1;
                  const state =
                    current === page ? "now" : current > page ? "done" : "next";
                  return (
                    <li key={step.title} className="flex-1 lg:flex-none">
                      <button
                        type="button"
                        onClick={() => goTo(page)}
                        aria-current={state === "now" ? "step" : undefined}
                        aria-label={`Passo ${page}: ${step.title}`}
                        className={cn(
                          "group flex h-11 w-full items-center gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-primary lg:h-auto lg:px-3 lg:py-2",
                          state === "now" && "lg:bg-card lg:shadow-sm",
                        )}
                      >
                        {/* Celular: barra de progresso segmentada. */}
                        <span
                          className={cn(
                            "h-1.5 w-full rounded-full transition-colors lg:hidden",
                            state === "next" ? "bg-border" : "bg-primary",
                          )}
                        />
                        <span
                          className={cn(
                            "hidden size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold transition-colors lg:grid",
                            state === "now" &&
                              "border-primary bg-primary text-primary-foreground",
                            state === "done" &&
                              "border-[var(--sage-deep)]/30 bg-[var(--sage)]/30 text-[var(--sage-deep)]",
                            state === "next" &&
                              "border-border text-muted-foreground",
                          )}
                        >
                          {state === "done" ? (
                            <Check className="size-4" aria-hidden="true" />
                          ) : (
                            page
                          )}
                        </span>
                        <span
                          className={cn(
                            "hidden text-left font-medium transition-colors lg:block",
                            state === "next"
                              ? "text-muted-foreground"
                              : "text-foreground",
                          )}
                        >
                          {/* Passo já lido: o marca-texto passa por cima do título. */}
                          <span
                            className="step-marker"
                            data-done={state === "done" || undefined}
                          >
                            {step.title}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
        </div>

        <div
          className={cn(
            "notebook relative mx-auto w-full max-w-[26rem] min-w-0",
            animated ? "h-full max-h-[34rem] min-h-0" : "flex flex-col gap-6",
          )}
          data-animated={animated || undefined}
        >
          {animated ? (
            <div className="notebook-rings" aria-hidden="true">
              {RINGS.map((ring) => (
                <span key={ring} />
              ))}
            </div>
          ) : null}
          <div
            ref={(el) => {
              pageRefs.current[0] = el;
            }}
            className="notebook-page notebook-cover"
            style={{ zIndex: PAGE_COUNT }}
          >
            <div className="notebook-face">
              <BookOpen
                className="size-10 text-[var(--blush)]"
                aria-hidden="true"
              />
              <p className="font-display text-3xl leading-tight font-medium sm:text-4xl">
                Guia da{" "}
                <span className="italic text-[var(--blush)]">vendedora</span>
              </p>
              <p className="max-w-[16rem] text-sm text-[var(--paper)]/75">
                Do cadastro ao primeiro pedido impresso.
              </p>
              {animated ? (
                <p className="mt-auto text-xs tracking-[0.18em] text-[var(--paper)]/60 uppercase">
                  Role para virar a página ↓
                </p>
              ) : null}
            </div>
            <div className="notebook-back" aria-hidden="true" />
          </div>
          {STEPS.map((step, i) => (
            <div
              key={step.title}
              ref={(el) => {
                pageRefs.current[i + 1] = el;
              }}
              className="notebook-page"
              style={{ zIndex: PAGE_COUNT - i - 1 }}
            >
              <div className="notebook-face">
                <h3 className="flex items-baseline gap-3 font-display text-xl leading-tight font-medium sm:text-2xl">
                  <span
                    aria-hidden="true"
                    className="text-3xl text-primary italic sm:text-4xl"
                  >
                    {i + 1}
                  </span>
                  <span className="sr-only">Passo {i + 1}: </span>
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
                  {step.text}
                </p>
                <div className="notebook-mock">{step.mock}</div>
                <ul className="flex flex-col gap-1.5">
                  {step.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2 text-sm leading-snug"
                    >
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-[var(--sage-deep)]"
                        aria-hidden="true"
                      />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="notebook-back" aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Mini telas ilustrativas de cada passo ---------- */

function ProfileMock() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative h-2/5 min-h-8 bg-[repeating-linear-gradient(-45deg,var(--blush)_0_8px,var(--paper)_8px_16px)]">
        <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-card/90 text-muted-foreground">
          <Camera className="size-3.5" aria-hidden="true" />
        </span>
      </div>
      <div className="flex items-end gap-3 px-3 pb-2">
        <span className="relative -mt-5 grid size-11 shrink-0 place-items-center rounded-full border-2 border-card bg-[var(--sage)] font-display text-sm font-semibold">
          AP
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">Ana Papelaria</p>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <Link2 className="size-3 shrink-0" aria-hidden="true" />
            {STORE_LINK}
          </p>
        </div>
      </div>
      <div className="mt-auto flex items-center gap-2 border-t border-border/70 px-3 py-2">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          Agendas e cadernos feitos à mão
        </p>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--sage)]/45 px-2.5 py-1 text-xs font-medium text-[var(--sage-deep)]">
          <MessageCircle className="size-3" aria-hidden="true" />
          WhatsApp
        </span>
      </div>
    </div>
  );
}

// Os mesmos materiais aparecem no passo 2 (cadastro) e no passo 3 (modelo montado com eles).
const COVER_DOTS: CSSProperties = {
  backgroundColor: "var(--blush)",
  backgroundImage:
    "radial-gradient(circle, oklch(0.56 0.155 12 / 0.45) 0 2.5px, transparent 3px)",
  backgroundSize: "11px 11px",
};
const COVERS: { key: string; style: CSSProperties }[] = [
  { key: "bolinhas", style: COVER_DOTS },
  {
    key: "listras",
    style: {
      background:
        "repeating-linear-gradient(90deg, var(--sage) 0 5px, var(--paper) 5px 10px)",
    },
  },
  {
    key: "xadrez",
    style: {
      backgroundColor: "var(--paper)",
      backgroundImage:
        "linear-gradient(90deg, oklch(0.92 0.085 92 / 0.8) 50%, transparent 50%), linear-gradient(oklch(0.92 0.085 92 / 0.8) 50%, transparent 50%)",
      backgroundSize: "10px 10px",
    },
  },
  { key: "ceu", style: { background: "var(--sky)" } },
];
const WIRES = [
  { name: "Rosa", color: "var(--primary)" },
  { name: "Dourado", color: "oklch(0.78 0.11 85)" },
  { name: "Preto", color: "var(--ink)" },
];
const RIBBON = "var(--sage-deep)";
const RIBBON_CUT = "polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)";

function MaterialRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[4.25rem] shrink-0 text-[0.65rem] font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

/** Passo 2: a bancada da vendedora, organizada por tipo de material. */
function MaterialsMock() {
  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-border bg-card px-3 py-2.5 text-xs">
      <MaterialRow label="Capas">
        {COVERS.map((c) => (
          <span
            key={c.key}
            className="h-6 w-[1.15rem] rounded-[3px] shadow-[0_1px_2px_oklch(0.3_0.05_15/0.2)]"
            style={c.style}
          />
        ))}
        <span className="font-medium text-muted-foreground">+128</span>
      </MaterialRow>
      <MaterialRow label="Tamanhos">
        {["A5", "A4"].map((size) => (
          <span
            key={size}
            className="rounded-md bg-muted px-1.5 py-0.5 font-semibold"
          >
            {size}
          </span>
        ))}
      </MaterialRow>
      <MaterialRow label="Arames">
        {WIRES.map((w) => (
          <span key={w.name} className="flex items-center gap-1">
            <span
              className="size-2.5 rounded-full"
              style={{ boxShadow: `0 0 0 2.5px ${w.color}` }}
            />
            <span className="hidden min-[400px]:inline">{w.name}</span>
          </span>
        ))}
      </MaterialRow>
      <MaterialRow label="Marcador">
        <span
          className="h-3.5 w-2"
          style={{ background: RIBBON, clipPath: RIBBON_CUT }}
        />
        <span className="font-medium">Fita de cetim</span>
      </MaterialRow>
    </div>
  );
}

/** Passo 3: os produtos da loja, cada um com os materiais que oferece. */
function ProductsMock() {
  const products = [
    { name: "Agenda 2027", sizes: "A5 · A6", models: 12, cover: COVER_DOTS },
    {
      name: "Planner",
      sizes: "A5",
      models: 6,
      cover: COVERS[1]?.style ?? COVER_DOTS,
    },
    {
      name: "Caderno",
      sizes: "A5 · A4",
      models: 9,
      cover: COVERS[2]?.style ?? COVER_DOTS,
    },
  ];
  return (
    // Uma linha por produto e as linhas dividem a altura: cabe até na folha mais baixa.
    <ul className="flex h-full flex-col gap-1 rounded-xl border border-border bg-card p-1.5 text-xs">
      {products.map((p) => (
        <li
          key={p.name}
          className="flex min-h-0 flex-1 items-center gap-2 rounded-lg bg-muted/70 px-2.5"
        >
          <span
            className="h-4 w-3 shrink-0 rounded-[2px] shadow-[0_1px_2px_oklch(0.3_0.05_15/0.2)]"
            style={p.cover}
          />
          <span className="truncate font-semibold">{p.name}</span>
          <span className="shrink-0 text-muted-foreground">{p.sizes}</span>
          <span className="ml-auto shrink-0 rounded-full bg-[var(--sage)]/45 px-2 py-px font-medium text-[var(--sage-deep)]">
            {p.models} modelos
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Passo 4: dentro do produto, as peças do passo 2 viram um modelo pronto. */
function AssembleMock() {
  const pieces = [
    {
      label: "Capa bolinhas",
      swatch: <span className="h-4 w-3 rounded-[2px]" style={COVER_DOTS} />,
    },
    {
      label: "Tamanho A5",
      swatch: (
        <span className="h-4 w-3 rounded-[2px] border border-dashed border-muted-foreground" />
      ),
    },
    {
      label: "Arame rosa",
      swatch: (
        <span
          className="size-2.5 rounded-full"
          style={{ boxShadow: "0 0 0 2.5px var(--primary)" }}
        />
      ),
    },
    {
      label: "Marcador",
      swatch: (
        <span
          className="h-3.5 w-2"
          style={{ background: RIBBON, clipPath: RIBBON_CUT }}
        />
      ),
    },
  ];
  return (
    <div className="flex h-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
      <ul className="flex flex-col gap-1.5 text-[0.7rem] leading-none font-medium">
        {pieces.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="grid w-3 place-items-center">{p.swatch}</span>
            {p.label}
          </li>
        ))}
      </ul>
      <svg
        aria-hidden="true"
        viewBox="0 0 40 20"
        className="w-8 shrink-0 text-primary"
        fill="none"
      >
        <path
          d="M2 12c10-6 22-6 34-2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M30 5l6 5-7 3"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {/* O modelo pronto: capa com espiral rosa, marcador e os textos no lugar. */}
      <div className="relative h-full shrink-0 pr-1 pb-2">
        <div
          className="relative flex aspect-[3/4] h-full flex-col items-center justify-center gap-1 rounded-l-sm rounded-r-md shadow-[0_4px_10px_-4px_oklch(0.3_0.06_15/0.45)]"
          style={COVER_DOTS}
        >
          <div className="absolute inset-y-1.5 -left-1 flex flex-col justify-between">
            {MODEL_RINGS.map((ring) => (
              <span key={ring} className="h-1 w-2 rounded-full bg-primary" />
            ))}
          </div>
          <span className="rounded-sm border border-dashed border-primary bg-card px-1.5 font-display text-[0.65rem] whitespace-nowrap italic">
            Seu nome
          </span>
          <span className="rounded-sm border border-dashed border-primary bg-card px-1 text-[0.5rem] tracking-widest">
            2027
          </span>
        </div>
        <span
          className="absolute bottom-0 left-[60%] h-4 w-2"
          style={{ background: RIBBON, clipPath: RIBBON_CUT }}
        />
      </div>
    </div>
  );
}

const MODEL_RINGS = Array.from({ length: 7 }, (_, i) => `model-ring-${i}`);
function ShareMock() {
  return (
    <div className="flex h-full flex-col justify-center gap-2 rounded-xl border border-border bg-card p-2.5">
      <p className="flex items-center gap-1.5 truncate rounded-lg bg-muted px-2.5 py-1.5 text-xs font-medium">
        <Link2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        {STORE_LINK}
      </p>
      <div className="grid grid-cols-3 gap-1.5 text-center text-xs font-medium">
        <span className="rounded-lg bg-[var(--sage)]/40 py-1.5">WhatsApp</span>
        <span className="rounded-lg bg-[var(--blush)] py-1.5">Instagram</span>
        <span className="rounded-lg bg-muted py-1.5">Copiar</span>
      </div>
    </div>
  );
}

function OrdersMock() {
  return (
    <div className="flex h-full flex-col justify-center gap-1.5 rounded-xl border border-border bg-card p-2.5 text-xs">
      <div className="flex items-center gap-2 rounded-lg bg-accent/70 px-2.5 py-1.5">
        <Bell className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="font-semibold">Pedido #1043</span>
        <span className="text-muted-foreground">novo</span>
        <span className="ml-auto rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
          Aprovar
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-lg bg-muted px-2.5 py-1.5">
        <Download className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="font-semibold">Pedido #1042</span>
        <span className="ml-auto rounded-full bg-[var(--sage)]/50 px-2 py-0.5 font-medium text-[var(--sage-deep)]">
          PDF pronto
        </span>
      </div>
    </div>
  );
}
