"use client";
import { Loader2, Pencil } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import type { DesignCardView } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

export function DesignCard({
  card,
  href,
  aspect,
  className,
  sizes = "(min-width: 1024px) 20vw, (min-width: 640px) 30vw, 46vw",
}: {
  card: DesignCardView;
  href: string;
  aspect: number;
  className?: string;
  sizes?: string;
}) {
  return (
    <Link
      href={href}
      data-testid="design-card"
      className={cn(
        "group relative block overflow-hidden rounded-xl bg-muted shadow-[0_6px_16px_-8px_rgba(0,0,0,.3)] ring-1 ring-foreground/5 transition active:scale-[0.98]",
        className,
      )}
      style={{ aspectRatio: aspect }}
    >
      <Image
        src={card.imageUrl}
        alt={card.name}
        fill
        unoptimized
        loading="lazy"
        sizes={sizes}
        className="object-cover transition duration-300 group-hover:scale-[1.03]"
      />
      <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-background/95 px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur">
        <Pencil className="size-3" />
        Personalizar
      </span>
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
}: {
  initial: DesignCardView[];
  initialNextOffset: number | null;
  aspect: number;
  /** ".../personalizar?modelo=" */
  hrefBase: string;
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

  if (cards.length === 0)
    return (
      <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        Nenhum modelo neste tema ainda.
      </p>
    );

  return (
    <>
      <div
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        data-testid="design-grid"
      >
        {cards.map((c) => (
          <DesignCard
            key={c.id}
            card={c}
            href={`${hrefBase}${c.id}`}
            aspect={aspect}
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
