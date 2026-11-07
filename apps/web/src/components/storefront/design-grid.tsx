"use client";
import { ArrowRight, Loader2, Pencil, Shapes } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import type { FontOption } from "@/components/editor";
import type { DesignCardView } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";
import { ModelMockup } from "./model-mockup";

/** Fundo do card de modelo: o mini 3D fica "sobre a mesa". */
const TILE =
  "relative overflow-hidden rounded-2xl bg-[radial-gradient(120%_90%_at_50%_15%,#fff_0%,oklch(0.95_0.012_40)_70%)] ring-1 ring-foreground/5 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[0_16px_32px_-18px_rgba(0,0,0,.4)] group-focus-visible:ring-2 group-focus-visible:ring-primary group-active:scale-[0.98]";

export function DesignCard({
  card,
  href,
  aspect,
  fonts,
  className,
  sizes = "(min-width: 1024px) 20vw, (min-width: 640px) 30vw, 46vw",
}: {
  card: DesignCardView;
  href: string;
  aspect: number;
  /** Com fontes e `card.mockup`, mostra o mini 3D do modelo (capa, textos e arame). */
  fonts?: FontOption[];
  className?: string;
  sizes?: string;
}) {
  const mockup = fonts && card.mockup;
  return (
    <Link
      href={href}
      data-testid="design-card"
      className={cn(
        "group relative block min-w-0 rounded-xl outline-none",
        className,
      )}
    >
      {mockup ? (
        <div className={cn(TILE, "aspect-[4/5]")}>
          <ModelMockup
            mockup={mockup}
            fonts={fonts}
            thumbUrl={card.imageUrl}
            className="absolute inset-0 px-[10%] pt-[6%] pb-[12%]"
          />
          <span
            aria-hidden
            className="absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-full bg-background/95 text-primary shadow-md backdrop-blur transition group-hover:scale-110"
          >
            <Pencil className="size-3.5" />
          </span>
        </div>
      ) : (
        <div
          className="relative overflow-hidden rounded-[10px] bg-muted shadow-[0_1px_2px_rgba(0,0,0,.06),0_10px_24px_-12px_rgba(0,0,0,.35)] ring-1 ring-foreground/5 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[0_2px_4px_rgba(0,0,0,.06),0_16px_32px_-14px_rgba(0,0,0,.4)] group-focus-visible:ring-2 group-focus-visible:ring-primary group-active:scale-[0.98]"
          style={{ aspectRatio: aspect }}
        >
          <Image
            src={card.imageUrl}
            alt=""
            fill
            unoptimized
            loading="lazy"
            sizes={sizes}
            className="object-cover"
          />
          <span
            aria-hidden
            className="absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-full bg-background/95 text-primary shadow-md backdrop-blur transition group-hover:scale-110"
          >
            <Pencil className="size-3.5" />
          </span>
        </div>
      )}
      {/* Nome do modelo: a cliente consegue lembrar e falar dele ("quero o Ursinhos 03"). */}
      <p className="mt-2 truncate px-0.5 text-[13px] leading-tight font-semibold">
        {card.name}
      </p>
      {card.productName && (
        <p className="truncate px-0.5 text-xs text-muted-foreground">
          {card.productName}
        </p>
      )}
      <span className="sr-only">Personalizar</span>
    </Link>
  );
}

/**
 * "Explorar todas as capas da categoria": abre o "Faça você mesmo" com as capas da categoria, onde a
 * cliente escolhe a capa, o arame e tudo mais do zero.
 */
export function ExploreCoversCard({
  href,
  themeName,
  coverCount,
  thumbs,
}: {
  href: string;
  /** null = todas as capas da loja. */
  themeName: string | null;
  coverCount: number | null;
  thumbs: string[];
}) {
  return (
    <Link
      href={href}
      data-testid="explore-covers"
      className="group relative block min-w-0 rounded-xl outline-none"
    >
      <div
        className={cn(
          TILE,
          "flex aspect-[4/5] flex-col justify-between bg-[radial-gradient(120%_90%_at_50%_10%,oklch(0.97_0.03_20)_0%,oklch(0.93_0.04_25)_75%)] p-3",
        )}
      >
        <div className="relative mx-auto mt-2 h-[52%] w-[70%]" aria-hidden>
          {thumbs.slice(0, 3).map((t, i) => (
            <div
              key={t}
              className="absolute top-0 h-full w-[62%] overflow-hidden rounded-[4px] bg-muted shadow-[0_6px_14px_-6px_rgba(0,0,0,.45)] ring-1 ring-white/70 transition duration-300"
              style={{
                left: `${i * 19}%`,
                transform: `rotate(${(i - 1) * 7}deg)`,
                zIndex: i === 1 ? 2 : 1,
              }}
            >
              <Image
                src={t}
                alt=""
                fill
                unoptimized
                loading="lazy"
                sizes="20vw"
                className="object-cover"
              />
            </div>
          ))}
          {thumbs.length === 0 && (
            <Shapes className="absolute inset-0 m-auto size-10 text-primary/70" />
          )}
        </div>
        <div>
          <p className="text-[13px] leading-snug font-bold text-foreground">
            {themeName
              ? `Explorar todas as capas de ${themeName}`
              : "Explorar todas as capas"}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-primary">
            {coverCount ? `${coverCount} capas · ` : ""}monte do seu jeito
            <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
          </p>
        </div>
      </div>
    </Link>
  );
}

/** Grade de modelos com rolagem infinita (carrega a próxima página ao chegar perto do fim). */
export function DesignGrid({
  initial,
  initialNextOffset,
  aspect,
  hrefBase,
  loadMore,
  fonts,
  leading,
  emptyText = "Nenhum modelo neste tema ainda.",
}: {
  initial: DesignCardView[];
  initialNextOffset: number | null;
  aspect: number;
  /** ".../personalizar?modelo=" (cards com `href` próprio ignoram). */
  hrefBase: string;
  fonts?: FontOption[];
  /** Card antes dos modelos (ex.: "Explorar todas as capas da categoria"). */
  leading?: ReactNode;
  emptyText?: string;
  loadMore: (
    offset: number,
  ) => Promise<{ cards: DesignCardView[]; nextOffset: number | null }>;
}) {
  const [cards, setCards] = useState(initial);
  const [next, setNext] = useState(initialNextOffset);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const sentinel = useRef<HTMLDivElement>(null);
  const loading = useRef(false);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || next === null || failed) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || loading.current) return;
        loading.current = true;
        start(async () => {
          try {
            const r = await loadMore(next);
            setCards((c) => {
              const seen = new Set(c.map((x) => x.id));
              return [...c, ...r.cards.filter((x) => !seen.has(x.id))];
            });
            setNext(r.nextOffset);
          } catch {
            setFailed(true);
          } finally {
            loading.current = false;
          }
        });
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [next, failed, loadMore]);

  if (cards.length === 0 && !leading)
    return (
      <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        {emptyText}
      </p>
    );

  return (
    <>
      <div
        className="grid grid-cols-2 items-start gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5"
        data-testid="design-grid"
      >
        {leading}
        {cards.map((c) => (
          <DesignCard
            key={c.id}
            card={c}
            href={c.href ?? `${hrefBase}${c.id}`}
            aspect={c.aspect ?? aspect}
            fonts={fonts}
          />
        ))}
      </div>
      <div ref={sentinel} className="flex h-16 items-center justify-center">
        {pending && (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        )}
        {failed && (
          <button
            type="button"
            className="text-sm font-medium text-primary"
            onClick={() => setFailed(false)}
          >
            Não carregou. Tentar de novo
          </button>
        )}
      </div>
    </>
  );
}
