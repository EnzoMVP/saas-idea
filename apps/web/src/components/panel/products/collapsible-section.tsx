"use client";
// Seção da página do produto que a vendedora minimiza (ex.: só especificações ou só modelos prontos).
// O estado fica no aparelho (localStorage); o conteúdo continua montado para não perder edições.
import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

const storageKey = (id: string) => `capricha:painel:produto:secao:${id}`;

function readOpen(id: string): boolean | null {
  try {
    const v = window.localStorage.getItem(storageKey(id));
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}

function writeOpen(id: string, open: boolean) {
  try {
    window.localStorage.setItem(storageKey(id), open ? "1" : "0");
  } catch {
    // aba anônima / armazenamento bloqueado: só não lembra
  }
}

export function CollapsibleSection({
  id,
  title,
  description,
  badge,
  children,
}: {
  /** Âncora (#id) e chave do estado salvo. */
  id: string;
  title: string;
  description?: string;
  /** Ex.: quantidade de modelos, ao lado do título. */
  badge?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const contentId = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const saved = readOpen(id);
    // Chegou por um link para esta seção (ou algo dentro dela): abre mesmo se estava minimizada.
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const target = hash ? document.getElementById(hash) : null;
    if (target && ref.current?.contains(target)) {
      setOpen(true);
      requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
    } else if (saved !== null) setOpen(saved);
  }, [id]);

  const toggle = () =>
    setOpen((o) => {
      writeOpen(id, !o);
      return !o;
    });

  return (
    <section
      ref={ref}
      id={id}
      className="min-w-0 scroll-mt-20"
      data-testid={`section-${id}`}
      data-open={open}
    >
      <h2>
        <button
          type="button"
          onClick={toggle}
          data-tour={`section-${id}`}
          aria-expanded={open}
          aria-controls={contentId}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-1 py-2 text-left transition-colors hover:bg-foreground/[0.03]"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight">
              {title}
              {badge}
            </span>
            {description ? (
              <span className="mt-0.5 block text-sm font-normal text-muted-foreground">
                {description}
              </span>
            ) : null}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
            {open ? "Minimizar" : "Abrir"}
            <ChevronDownIcon
              className={cn(
                "size-4 transition-transform",
                open ? "rotate-180" : "",
              )}
              aria-hidden
            />
          </span>
        </button>
      </h2>
      <div id={contentId} hidden={!open} className="mt-3">
        {children}
      </div>
    </section>
  );
}
