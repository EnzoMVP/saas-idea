"use client";
// Novo produto montado em cima dos materiais: escolhe tamanhos × tipos de capa (com preço) e o que a cliente escolhe.
import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { FormError, touchInput } from "@/components/panel/form";
import { Swatch } from "@/components/panel/materials/color-picker";
import {
  type ProductDetailsDraft,
  ProductDetailsFields,
  suggestedProductName,
} from "@/components/panel/products/product-details-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { INTERIOR_LAYOUT_LABELS } from "@/lib/interior-layouts";
import {
  formatSizeCm,
  formatWire,
  isColoredKind,
  isPrintedEnvelope,
  type Material,
  type ProductFromMaterials,
} from "@/lib/panel/materials";
import { parseBrlToCents } from "@/lib/panel/money";
import { suggestedGroups } from "@/lib/panel/option-suggestions";
import { createProductFromMaterials } from "../actions";

const pairKey = (sizeId: string, coverId: string) => `${sizeId}:${coverId}`;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? (
        <p className="mb-4 text-sm text-muted-foreground">{description}</p>
      ) : null}
      {children}
    </section>
  );
}

function PriceRow({
  label,
  checked,
  price,
  onToggle,
  onPrice,
}: {
  label: string;
  checked: boolean;
  price: string;
  onToggle: (on: boolean) => void;
  onPrice: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onToggle(v === true)}
        className="size-5"
      />
      <label
        htmlFor={id}
        className="min-w-0 flex-1 cursor-pointer text-sm font-medium"
      >
        {label}
      </label>
      {checked ? (
        <div className="relative w-32 shrink-0">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
            R$
          </span>
          <Input
            aria-label={`Preço ${label}`}
            inputMode="decimal"
            placeholder="59,90"
            value={price}
            onChange={(e) => onPrice(e.target.value)}
            className={cn(touchInput, "pl-9")}
          />
        </div>
      ) : null}
    </div>
  );
}

function ColorChip({
  on,
  hex,
  name,
  onClick,
}: {
  on: boolean;
  hex?: string;
  name: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full border bg-background px-3 text-sm transition",
        on
          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
          : "text-muted-foreground line-through opacity-70",
      )}
    >
      {hex ? <Swatch hex={hex} /> : null}
      {name}
      {on ? <CheckIcon className="size-4 text-primary" /> : null}
    </button>
  );
}

/** Material com imagem (miolo, envelope estampado): miniatura + nome + detalhe. */
function ImageChip({
  on,
  material,
  detail,
  onClick,
}: {
  on: boolean;
  material: Material;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex w-36 flex-col overflow-hidden rounded-2xl border bg-background text-left transition",
        on ? "border-primary ring-2 ring-primary/30" : "opacity-60 grayscale",
      )}
    >
      <span className="relative block aspect-[4/3] w-full bg-muted">
        {material.imageUrl ? (
          // biome-ignore lint/performance/noImgElement: miniatura servida por /m (cache longo)
          <img
            src={material.imageUrl}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center text-xs text-muted-foreground">
            Sem imagem
          </span>
        )}
        {on ? (
          <CheckIcon className="absolute top-1.5 right-1.5 size-5 rounded-full bg-primary p-0.5 text-primary-foreground" />
        ) : null}
      </span>
      <span className="grid gap-0.5 px-2.5 py-2">
        <span className={cn("text-sm font-medium", !on && "line-through")}>
          {material.name}
        </span>
        {detail ? (
          <span className="text-xs text-muted-foreground">{detail}</span>
        ) : null}
      </span>
    </button>
  );
}

export function MaterialsProductForm({
  materials,
  nextHref,
}: {
  materials: Material[];
  /** Para onde ir depois de criar (padrão: a página do produto). */
  nextHref?: string;
}) {
  const router = useRouter();
  const sizes = materials.filter((m) => m.kind === "size");
  const covers = materials.filter((m) => m.kind === "cover_type");
  const colored = materials.filter(
    (m) => isColoredKind(m.kind) && !isPrintedEnvelope(m),
  );
  const printed = materials.filter(isPrintedEnvelope);
  const wires = colored.filter((m) => m.kind === "wire");
  const accessories = colored.filter((m) => m.kind !== "wire");
  const interiors = materials.filter((m) => m.kind === "interior");

  const [details, setDetails] = useState<ProductDetailsDraft>({
    kind: "agenda",
    name: suggestedProductName("agenda"),
    description: "",
  });
  // Combinação tamanho × capa marcada → texto do preço.
  const [prices, setPrices] = useState<Record<string, string>>(() => {
    const [size] = sizes;
    const [cover] = covers;
    return size && cover ? { [pairKey(size.id, cover.id)]: "" } : {};
  });
  // Material com cor → cores escolhidas (começa com todas; tirar todas = fica fora do produto).
  const [colorPicks, setColorPicks] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(colored.map((m) => [m.id, m.colors.map((c) => c.name)])),
  );
  const [interiorIds, setInteriorIds] = useState<string[]>(() =>
    interiors.map((m) => m.id),
  );
  const [printedIds, setPrintedIds] = useState<string[]>(() =>
    printed.map((m) => m.id),
  );
  // Um tipo de arame por produto: a área dele vai para o gabarito (PDF).
  const [wireId, setWireId] = useState<string | null>(wires[0]?.id ?? null);
  const [withExtras, setWithExtras] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Sugestões que não vêm de materiais: contracapa, calendário (e miolo/arame se não houver materiais).
  const extras = suggestedGroups(details.kind).filter(
    (g) =>
      g.kind === "back_cover" ||
      g.kind === "info" ||
      (g.kind === "interior" && interiors.length === 0) ||
      (g.kind === "wire" && wires.length === 0),
  );

  function togglePair(key: string, on: boolean) {
    setPrices((current) => {
      const next = { ...current };
      if (on) next[key] = "";
      else delete next[key];
      return next;
    });
  }

  function toggleIn<T>(list: T[], item: T): T[] {
    return list.includes(item)
      ? list.filter((x) => x !== item)
      : [...list, item];
  }

  function colorChips(material: Material) {
    const picks = colorPicks[material.id] ?? [];
    return (
      <div className="flex flex-wrap gap-2">
        {material.colors.map((color) => (
          <ColorChip
            key={color.name}
            on={picks.includes(color.name)}
            hex={color.hex}
            name={color.name}
            onClick={() =>
              setColorPicks((p) => ({
                ...p,
                [material.id]: toggleIn(picks, color.name),
              }))
            }
          />
        ))}
      </div>
    );
  }

  async function submit() {
    const picked: ProductFromMaterials["sizes"] = [];
    for (const size of sizes) {
      for (const cover of covers) {
        const text = prices[pairKey(size.id, cover.id)];
        if (text === undefined) continue;
        const priceCents = parseBrlToCents(text);
        if (priceCents === null) {
          setError(
            `Coloque o preço de ${size.name}${covers.length > 1 ? ` · ${cover.name}` : ""}. Ex.: 59,90`,
          );
          return;
        }
        picked.push({ sizeId: size.id, coverTypeId: cover.id, priceCents });
      }
    }
    if (picked.length === 0) {
      setError("Marque pelo menos um tamanho.");
      return;
    }
    setError(null);
    setPending(true);
    const result = await createProductFromMaterials({
      details: { ...details, description: details.description || null },
      selection: {
        sizes: picked,
        colored: colored
          .filter((m) => m.kind !== "wire" || m.id === wireId)
          .map((m) => ({ materialId: m.id, colors: colorPicks[m.id] ?? [] }))
          .filter((c) => c.colors.length > 0),
        interiorIds,
        printedEnvelopeIds: printedIds,
      } satisfies ProductFromMaterials,
      extraGroups: withExtras ? extras.map(({ id: _id, ...g }) => g) : [],
    });
    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    toast.success("Produto criado!");
    router.push(nextHref ?? `/painel/produtos/${result.productId}`);
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <Section title="Dados do produto">
        <ProductDetailsFields
          value={details}
          onChange={setDetails}
          showDescription
        />
      </Section>

      <Section
        title="Tamanhos e preços"
        description={
          covers.length > 1
            ? "Marque os tamanhos e tipos de capa deste produto e coloque o preço de cada um."
            : "Marque os tamanhos deste produto e coloque o preço de cada um."
        }
      >
        <ul className="grid gap-3">
          {sizes.map((size) => (
            <li key={size.id} className="rounded-2xl border p-3">
              {covers.length > 1 ? (
                <p className="mb-1 text-sm">
                  <span className="font-semibold">{size.name}</span>
                  {size.size ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · {formatSizeCm(size.size)}
                    </span>
                  ) : null}
                </p>
              ) : null}
              {covers.map((cover) => {
                const key = pairKey(size.id, cover.id);
                return (
                  <PriceRow
                    key={key}
                    label={
                      covers.length > 1
                        ? cover.name
                        : `${size.name}${size.size ? ` · ${formatSizeCm(size.size)}` : ""}`
                    }
                    checked={key in prices}
                    price={prices[key] ?? ""}
                    onToggle={(on) => togglePair(key, on)}
                    onPrice={(value) =>
                      setPrices((p) => ({ ...p, [key]: value }))
                    }
                  />
                );
              })}
            </li>
          ))}
        </ul>
        {covers.length === 1 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Tipo de capa: {covers[0]?.name}.
          </p>
        ) : null}
      </Section>

      <Section
        title="O que a cliente escolhe"
        description="Toque para tirar o que este produto não tem. Tirou todas as cores, o material fica de fora."
      >
        {colored.length === 0 &&
        interiors.length === 0 &&
        printed.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Você ainda não cadastrou arames, envelopes ou marca-páginas.{" "}
            <Link
              href="/painel/produtos/materiais"
              className="font-medium text-primary underline"
            >
              Cadastrar materiais
            </Link>
          </p>
        ) : null}
        <div className="grid gap-5">
          {wires.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-semibold">Arame</p>
              <div className="grid gap-2">
                {wires.map((wire) => {
                  const on = wire.id === wireId;
                  return (
                    <div
                      key={wire.id}
                      className={cn(
                        "rounded-2xl border p-3",
                        on && "border-primary ring-2 ring-primary/30",
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setWireId(wire.id)}
                        className="flex w-full items-start gap-3 text-left"
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                            on && "border-primary bg-primary",
                          )}
                        >
                          {on ? (
                            <span className="size-2 rounded-full bg-primary-foreground" />
                          ) : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{wire.name}</span>
                          {wire.wire ? (
                            <span className="block text-xs text-muted-foreground">
                              {formatWire(wire.wire)}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      {on ? (
                        <div className="mt-3">{colorChips(wire)}</div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {wires.length > 1 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Um tipo de arame por produto: a área dele define o arquivo de
                  impressão.
                </p>
              ) : null}
            </div>
          ) : null}
          {accessories.map((material) => (
            <div key={material.id}>
              <p className="mb-2 text-sm font-semibold">{material.name}</p>
              {colorChips(material)}
            </div>
          ))}
          {printed.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-semibold">Envelopes estampados</p>
              <div className="flex flex-wrap gap-2">
                {printed.map((envelope) => (
                  <ImageChip
                    key={envelope.id}
                    material={envelope}
                    on={printedIds.includes(envelope.id)}
                    onClick={() =>
                      setPrintedIds((ids) => toggleIn(ids, envelope.id))
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}
          {interiors.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-semibold">Miolo</p>
              <div className="flex flex-wrap gap-2">
                {interiors.map((interior) => (
                  <ImageChip
                    key={interior.id}
                    material={interior}
                    detail={
                      interior.interiorLayout
                        ? INTERIOR_LAYOUT_LABELS[interior.interiorLayout]
                        : undefined
                    }
                    on={interiorIds.includes(interior.id)}
                    onClick={() =>
                      setInteriorIds((ids) => toggleIn(ids, interior.id))
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Section>

      {extras.length > 0 ? (
        <label
          htmlFor="materials-product-extras"
          className="flex cursor-pointer items-start gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/5"
        >
          <Checkbox
            id="materials-product-extras"
            checked={withExtras}
            onCheckedChange={(v) => setWithExtras(v === true)}
            className="mt-0.5 size-5"
          />
          <span className="text-sm">
            <span className="block font-semibold">
              Criar também opções sugeridas
            </span>
            <span className="text-muted-foreground">
              {extras.map((g) => g.name).join(", ")}. Você edita tudo depois.
            </span>
          </span>
        </label>
      ) : null}

      <FormError message={error} />
      <Button
        className="h-12 rounded-xl text-base font-semibold"
        onClick={submit}
        disabled={pending}
      >
        {pending ? "Criando..." : "Criar produto"}
      </Button>
    </div>
  );
}
