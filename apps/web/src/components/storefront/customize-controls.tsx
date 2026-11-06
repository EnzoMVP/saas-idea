"use client";
import {
  isNoOption,
  isOptionalGroupKind,
  NO_OPTION,
  noOptionLabel,
} from "@capaki/domain";
import { Ban, Check, Minus, Plus } from "lucide-react";
import Image from "next/image";
// Controles da tela de personalização: tamanho, grupos de opções e quantidade.
import { INTERIOR_LAYOUT_LABELS } from "@/lib/interior-layouts";
import { hasColor } from "@/lib/panel/product-input";
import { MAX_QUANTITY } from "@/lib/storefront/cart";
import { optionsInDisplayOrder } from "@/lib/storefront/design";
import { formatBRL } from "@/lib/storefront/format";
import type {
  OptionGroupView,
  OptionView,
  SizeView,
} from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="py-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {aside && (
          <span className="text-sm text-muted-foreground">{aside}</span>
        )}
      </div>
      {children}
    </section>
  );
}

export function SizePicker({
  sizes,
  value,
  onChange,
}: {
  sizes: SizeView[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset
      aria-label="Tamanho"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
    >
      {sizes.map((s) => {
        const active = s.id === value;
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(s.id)}
            className={cn(
              "relative flex min-h-16 flex-col items-start justify-center rounded-xl bg-background px-3.5 py-2.5 text-left ring-1 transition active:scale-[0.98]",
              active
                ? "ring-2 ring-primary"
                : "ring-foreground/10 hover:ring-foreground/25",
            )}
          >
            <span className="text-[15px] font-semibold">{s.label}</span>
            <span className="text-sm text-muted-foreground">
              {formatBRL(s.priceCents)} · {Math.round(s.spec.trimWidth / 10)}×
              {Math.round(s.spec.trimHeight / 10)} cm
            </span>
            {active && (
              <Check
                className="absolute top-2 right-2 size-4 text-primary"
                strokeWidth={3}
              />
            )}
          </button>
        );
      })}
    </fieldset>
  );
}

/**
 * Miniatura da contracapa: foto da opção, a arte estampada, a cor lisa ou (igual à capa) a capa atual.
 * `imageUrl` resolve a arte pelo id (artId da opção ou fundo da capa).
 */
function BackCoverSwatch({
  o,
  imageUrl,
  frontUrl,
}: {
  o: OptionView;
  imageUrl: (id: string) => string | undefined;
  frontUrl: string | undefined;
}) {
  const b = o.backCover;
  const src =
    o.photoUrl ??
    (b?.kind === "art"
      ? imageUrl(b.artId)
      : b?.kind === "same_as_front"
        ? frontUrl
        : undefined);
  if (src)
    return (
      <Image
        src={src}
        alt=""
        fill
        unoptimized
        sizes="80px"
        className="object-cover"
      />
    );
  if (b?.kind === "solid")
    return (
      <span className="absolute inset-0" style={{ background: b.colorHex }} />
    );
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-accent to-muted text-[10px] font-medium text-muted-foreground">
      {b?.kind === "same_as_front" ? "= capa" : ""}
    </span>
  );
}

/** Grupo fixo no modelo pronto (regra do produto): a cliente vê o que vai, sem trocar. */
export function FixedOptionRow({
  group,
  value,
}: {
  group: OptionGroupView;
  value: string | undefined;
}) {
  const o = group.options.find((x) => x.id === value);
  return (
    <Section title={group.name} aside={o?.name}>
      <p
        className="flex items-center gap-2 text-sm text-muted-foreground"
        data-testid="fixed-option"
      >
        {o?.colorHex ? (
          <span
            className="size-5 shrink-0 rounded-full ring-1 ring-foreground/10"
            style={{ background: o.colorHex }}
            aria-hidden
          />
        ) : null}
        Neste modelo a loja já escolheu esta opção.
      </p>
    </Section>
  );
}

export function OptionGroupPicker({
  group,
  value,
  onChange,
  themeIds,
  imageUrl,
  frontUrl,
}: {
  group: OptionGroupView;
  value: string | undefined;
  onChange: (optionId: string) => void;
  /** Temas da capa escolhida: o envelope que combina aparece primeiro. */
  themeIds?: readonly string[];
  /** Imagens por id (artes da contracapa e fundo enviado), para as miniaturas. */
  imageUrl?: (id: string) => string | undefined;
  /** Imagem da capa atual (miniatura de "Igual à capa"). */
  frontUrl?: string;
}) {
  const selected = group.options.find((o) => o.id === value);
  // Envelope, marca-página e elástico: a cliente pode tirar (§4.2).
  const noneLabel = isOptionalGroupKind(group.kind)
    ? noOptionLabel(group.kind)
    : null;
  const noneActive = isNoOption(group.kind, value);
  const withPictures =
    group.options.some(
      (o) =>
        o.photoUrl ||
        (group.kind === "envelope" && o.patternImageUrl) ||
        (group.kind === "interior" && o.spreadImageUrl),
    ) || group.kind === "back_cover";
  return (
    <Section
      title={group.name}
      aside={selected?.name ?? (noneActive ? noneLabel : undefined)}
    >
      <fieldset
        aria-label={group.name}
        className="flex flex-wrap items-start gap-2"
      >
        {optionsInDisplayOrder(group, themeIds).map(
          ({ option: o, matchesCover }) => {
            const active = o.id === value;
            // Miolo e envelope estampado: a imagem que a vendedora subiu (é a mesma do 3D).
            const picture =
              o.photoUrl ??
              (group.kind === "interior" ? o.spreadImageUrl : null) ??
              (group.kind === "envelope" ? o.patternImageUrl : null);
            if (hasColor(group.kind) && !picture)
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange(o.id)}
                  className="flex w-14 flex-col items-center gap-1.5 text-center active:scale-95"
                >
                  <span
                    className={cn(
                      "flex size-12 items-center justify-center rounded-full transition",
                      active
                        ? "ring-2 ring-primary ring-offset-2"
                        : "ring-1 ring-foreground/10",
                    )}
                  >
                    <span
                      className="size-9 rounded-full shadow-[inset_0_-3px_6px_rgba(0,0,0,.2),inset_0_2px_4px_rgba(255,255,255,.5)]"
                      style={{ background: o.colorHex ?? "#c0c0c0" }}
                    />
                  </span>
                  <span
                    className={cn(
                      "line-clamp-2 text-xs leading-tight",
                      active ? "font-semibold" : "text-muted-foreground",
                    )}
                  >
                    {o.name}
                  </span>
                </button>
              );
            if (group.kind === "back_cover" || picture)
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange(o.id)}
                  className="flex w-20 flex-col items-center gap-1.5 text-center active:scale-95"
                >
                  <span
                    className={cn(
                      "relative block h-24 w-18 overflow-hidden rounded-lg transition",
                      group.kind === "interior" && !o.photoUrl && "w-28",
                      active
                        ? "ring-2 ring-primary ring-offset-2"
                        : "ring-1 ring-foreground/10",
                    )}
                  >
                    {group.kind === "back_cover" ? (
                      <BackCoverSwatch
                        o={o}
                        imageUrl={imageUrl ?? (() => undefined)}
                        frontUrl={frontUrl}
                      />
                    ) : (
                      picture && (
                        <Image
                          src={picture}
                          alt=""
                          fill
                          unoptimized
                          sizes="112px"
                          className="object-cover"
                        />
                      )
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-xs leading-tight",
                      active && "font-semibold",
                    )}
                  >
                    {o.name}
                  </span>
                  {o.interiorLayout ? (
                    <span className="text-[11px] leading-tight text-muted-foreground">
                      {INTERIOR_LAYOUT_LABELS[o.interiorLayout]}
                    </span>
                  ) : null}
                  {matchesCover ? (
                    <span className="rounded-full bg-primary/10 px-1.5 text-[10px] font-semibold leading-4 text-primary">
                      Combina com a capa
                    </span>
                  ) : null}
                </button>
              );
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(o.id)}
                className={cn(
                  "min-h-11 rounded-full px-4 text-sm font-medium transition active:scale-95",
                  active
                    ? "bg-foreground text-background"
                    : "bg-background ring-1 ring-foreground/10 hover:bg-muted",
                )}
              >
                {o.name}
                {o.interiorLayout ? (
                  <span className="ml-1 font-normal opacity-70">
                    · {INTERIOR_LAYOUT_LABELS[o.interiorLayout]}
                  </span>
                ) : null}
              </button>
            );
          },
        )}
        {noneLabel ? (
          <NoneChip
            label={noneLabel}
            active={noneActive}
            tile={withPictures}
            onClick={() => onChange(NO_OPTION)}
          />
        ) : null}
      </fieldset>
    </Section>
  );
}

/** Escolha "sem" (ex.: "Sem elástico"): no formato dos itens do grupo (bolinha/chip ou cartão com foto). */
function NoneChip({
  label,
  active,
  tile,
  onClick,
}: {
  label: string;
  active: boolean;
  tile: boolean;
  onClick: () => void;
}) {
  if (tile)
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={onClick}
        className="flex w-20 flex-col items-center gap-1.5 text-center active:scale-95"
      >
        <span
          className={cn(
            "flex h-24 w-18 items-center justify-center rounded-lg border border-dashed border-foreground/25 text-muted-foreground transition",
            active && "border-transparent ring-2 ring-primary ring-offset-2",
          )}
        >
          <Ban className="size-6" strokeWidth={1.75} />
        </span>
        <span
          className={cn("text-xs leading-tight", active && "font-semibold")}
        >
          {label}
        </span>
      </button>
    );
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition active:scale-95",
        active
          ? "bg-foreground text-background"
          : "bg-background text-muted-foreground ring-1 ring-foreground/10 hover:bg-muted",
      )}
    >
      <Ban className="size-4" strokeWidth={2} />
      {label}
    </button>
  );
}

export function QuantityStepper({
  value,
  onChange,
  size = "md",
}: {
  value: number;
  onChange: (n: number) => void;
  size?: "md" | "sm";
}) {
  const btn = size === "md" ? "size-11" : "size-9";
  return (
    <div className="inline-flex items-center rounded-full bg-background ring-1 ring-foreground/10">
      <button
        type="button"
        aria-label="Diminuir quantidade"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={cn(
          btn,
          "flex items-center justify-center rounded-full transition hover:bg-muted active:scale-90 disabled:opacity-30",
        )}
      >
        <Minus className="size-4" />
      </button>
      <input
        aria-label="Quantidade"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value.replace(/\D/g, ""), 10);
          onChange(Number.isNaN(n) ? 1 : n);
        }}
        className="w-10 bg-transparent text-center text-[15px] font-semibold tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label="Aumentar quantidade"
        disabled={value >= MAX_QUANTITY}
        onClick={() => onChange(value + 1)}
        className={cn(
          btn,
          "flex items-center justify-center rounded-full transition hover:bg-muted active:scale-90 disabled:opacity-30",
        )}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
