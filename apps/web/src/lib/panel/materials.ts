// Materiais da vendedora (spec §6.4.1): seções, sugestões de cores e a montagem de um produto a partir deles.
// Compartilhado entre telas e Server Actions; sem dependência do banco.
import type {
  MATERIAL_KINDS as DB_MATERIAL_KINDS,
  MaterialColor,
  MaterialSize,
  MaterialWire,
  WireSpec,
} from "@capaki/db/schema";
import { type CoverType, DEFAULT_SPEC } from "@capaki/print-engine";
import { z } from "zod";
import { INTERIOR_LAYOUTS, type InteriorLayout } from "../interior-layouts";
import {
  type GroupInput,
  type OptionInput,
  type SizeInput,
  wireSpecSchema,
} from "./product-input";
import { COVER_TYPE_OPTIONS, resolveSheet } from "./size-spec";

export type { MaterialColor, MaterialSize, MaterialWire, WireSpec };

/** Mesma lista de `materials.kind` (cópia leve para não levar o schema ao navegador). */
export const MATERIAL_KINDS = [
  "size",
  "cover_type",
  "wire",
  "envelope",
  "bookmark",
  "elastic",
  "interior",
] as const satisfies typeof DB_MATERIAL_KINDS;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const COLORED_KINDS = [
  "wire",
  "envelope",
  "bookmark",
  "elastic",
] as const;
export type ColoredKind = (typeof COLORED_KINDS)[number];

export function isColoredKind(kind: MaterialKind): kind is ColoredKind {
  return (COLORED_KINDS as readonly string[]).includes(kind);
}

export interface Material {
  id: string;
  kind: MaterialKind;
  name: string;
  colors: MaterialColor[];
  size: MaterialSize | null;
  wire: MaterialWire | null;
  coverType: CoverType | null;
  /** Miolo aberto ou arte do envelope estampado (aparece no 3D). */
  imageKey: string | null;
  imageUrl: string | null;
  /** Só miolo. */
  interiorLayout: InteriorLayout | null;
  /** Só envelope: tema das capas com que combina (null = todos). */
  themeId: string | null;
}

/** Envelope estampado: tem a arte em vez de cores. */
export function isPrintedEnvelope(material: Material): boolean {
  return material.kind === "envelope" && material.imageKey !== null;
}

// ── Arame ──────────────────────────────────────────────────────────────────────

export const WIRE_STYLES: Record<
  WireSpec["style"],
  { label: string; hint: string }
> = {
  wire_o: {
    label: "Wire-o (duplo)",
    hint: "Dois fios em cada laço. O mais comum em agendas e cadernos.",
  },
  spiral: { label: "Espiral", hint: "Um fio só, contínuo, em espiral." },
};

/** Diâmetros de arame mais vendidos (polegadas → mm). */
export const COMMON_WIRE_DIAMETERS: { label: string; mm: number }[] = [
  { label: '1/4"', mm: 6.4 },
  { label: '5/16"', mm: 7.9 },
  { label: '3/8"', mm: 9.5 },
  { label: '7/16"', mm: 11.1 },
  { label: '1/2"', mm: 12.7 },
  { label: '9/16"', mm: 14.3 },
  { label: '5/8"', mm: 15.9 },
  { label: '3/4"', mm: 19.1 },
  { label: '7/8"', mm: 22.2 },
  { label: '1"', mm: 25.4 },
  { label: '1 1/4"', mm: 31.8 },
];

/** Passo padrão (furos por polegada): wire-o 3:1 até 9/16", 2:1 acima; espiral 4:1. */
export function defaultWirePitch(
  style: WireSpec["style"],
  diameterMm: number,
): WireSpec["pitchPerInch"] {
  if (style === "spiral") return 4;
  return diameterMm <= 14.3 ? 3 : 2;
}

export const DEFAULT_MATERIAL_WIRE: MaterialWire = {
  style: "wire_o",
  diameterMm: 25.4,
  pitchPerInch: 2,
  bindingZoneMm: DEFAULT_SPEC.bindingZone,
};

/** Resumo do arame, ex.: "Wire-o (duplo) · 1" (25,4 mm) · ocupa 15 mm". */
export function formatWire(wire: MaterialWire): string {
  const inch = COMMON_WIRE_DIAMETERS.find((d) => d.mm === wire.diameterMm);
  const mm = (v: number) => v.toLocaleString("pt-BR");
  const diameter = inch
    ? `${inch.label} (${mm(wire.diameterMm)} mm)`
    : `${mm(wire.diameterMm)} mm`;
  return `${WIRE_STYLES[wire.style].label} · ${diameter} · ocupa ${mm(wire.bindingZoneMm)} mm`;
}

export interface MaterialSection {
  kind: MaterialKind;
  title: string;
  description: string;
  addLabel: string;
  /** Nome sugerido ao adicionar um material com cor. */
  defaultName?: string;
  /** Exemplo mostrado no campo de nome. */
  namePlaceholder: string;
}

/** Ordem das seções na tela "Meus materiais". */
export const MATERIAL_SECTIONS: MaterialSection[] = [
  {
    kind: "size",
    title: "Meus tamanhos",
    description: "Tamanhos de capa que você faz. As medidas já vêm prontas.",
    addLabel: "Adicionar tamanho",
    namePlaceholder: "Ex.: A5",
  },
  {
    kind: "cover_type",
    title: "Meus tipos de capa",
    description:
      "Capa dura, capa mole... Define a sangria do arquivo de impressão.",
    addLabel: "Adicionar tipo de capa",
    namePlaceholder: "Ex.: Capa dura",
  },
  {
    kind: "wire",
    title: "Meus arames",
    description:
      "Cada tipo de arame com as cores que você tem. A cor aparece na prévia 3D.",
    addLabel: "Adicionar arame",
    defaultName: "Arame wire-o",
    namePlaceholder: "Ex.: Arame wire-o",
  },
  {
    kind: "envelope",
    title: "Meus envelopes canguru",
    description:
      "O bolsinho dentro da capa: liso nas cores que você tem ou estampado com a sua arte. Aparece no 3D.",
    addLabel: "Adicionar envelope",
    defaultName: "Envelope canguru",
    namePlaceholder: "Ex.: Envelope canguru",
  },
  {
    kind: "bookmark",
    title: "Meus marca-páginas",
    description: "Fitas ou marcadores, com as cores que você tem.",
    addLabel: "Adicionar marca-página",
    defaultName: "Marca-página de fita",
    namePlaceholder: "Ex.: Marca-página de fita",
  },
  {
    kind: "elastic",
    title: "Meus elásticos",
    description: "Elástico para fechar, com as cores que você tem.",
    addLabel: "Adicionar elástico",
    defaultName: "Elástico",
    namePlaceholder: "Ex.: Elástico",
  },
  {
    kind: "interior",
    title: "Meus miolos",
    description:
      "Suba a imagem do seu miolo aberto e diga a categoria (1 dia por página, semanal...). Aparece no 3D.",
    addLabel: "Adicionar miolo",
    namePlaceholder: "Ex.: Datado floral",
  },
];

export function materialSection(kind: MaterialKind): MaterialSection {
  const section = MATERIAL_SECTIONS.find((s) => s.kind === kind);
  if (!section) throw new Error(`seção desconhecida: ${kind}`);
  return section;
}

/** Nome curto de cada tipo de capa (o vocabulário da vendedora: "capa dura", "capa mole"). */
export const COVER_TYPE_NAMES: Record<CoverType, string> = {
  flexible: "Capa mole",
  hard_flush: "Capa dura rente",
  hard_wrap: "Capa dura com dobra",
};

export const COVER_TYPE_HINTS: Record<CoverType, string> = {
  flexible: COVER_TYPE_OPTIONS.flexible.hint,
  hard_flush: COVER_TYPE_OPTIONS.hard_flush.hint,
  hard_wrap: COVER_TYPE_OPTIONS.hard_wrap.hint,
};

/** Cores mais comuns de cada material: aparecem prontas para tocar e escolher. */
export const COMMON_COLORS: Record<ColoredKind, MaterialColor[]> = {
  wire: [
    { name: "Dourado", hex: "#c9a227" },
    { name: "Prata", hex: "#c0c0c0" },
    { name: "Rosê", hex: "#d8a1a4" },
    { name: "Preto", hex: "#1f1f1f" },
    { name: "Branco", hex: "#f5f5f5" },
    { name: "Champanhe", hex: "#e3cf9f" },
    { name: "Rosa", hex: "#f2a7c3" },
    { name: "Lilás", hex: "#b9a3d6" },
    { name: "Azul", hex: "#4a78c2" },
    { name: "Verde", hex: "#6fae8a" },
    { name: "Vermelho", hex: "#c8102e" },
  ],
  envelope: [
    { name: "Transparente", hex: "#e6f0f4" },
    { name: "Rosa", hex: "#f4b6c8" },
    { name: "Lilás", hex: "#c7b3e0" },
    { name: "Azul", hex: "#9cc3e6" },
    { name: "Verde menta", hex: "#a8dcc4" },
    { name: "Amarelo", hex: "#f6e08a" },
    { name: "Preto", hex: "#1f1f1f" },
    { name: "Branco", hex: "#f7f7f7" },
  ],
  bookmark: [
    { name: "Rosa", hex: "#f2a7c3" },
    { name: "Vermelho", hex: "#c8102e" },
    { name: "Azul marinho", hex: "#1f3a68" },
    { name: "Lilás", hex: "#b9a3d6" },
    { name: "Dourado", hex: "#c9a227" },
    { name: "Bege", hex: "#e8dcc4" },
    { name: "Verde", hex: "#6fae8a" },
    { name: "Preto", hex: "#1f1f1f" },
    { name: "Branco", hex: "#f7f7f7" },
  ],
  elastic: [
    { name: "Preto", hex: "#1f1f1f" },
    { name: "Branco", hex: "#f7f7f7" },
    { name: "Rosa", hex: "#f2a7c3" },
    { name: "Vermelho", hex: "#c8102e" },
    { name: "Azul", hex: "#4a78c2" },
    { name: "Lilás", hex: "#b9a3d6" },
    { name: "Dourado", hex: "#c9a227" },
    { name: "Nude", hex: "#e3c4a8" },
  ],
};

/** Miolos mais comuns: aparecem prontos para tocar e escolher. */
export const COMMON_INTERIORS = [
  "Pautado",
  "Quadriculado",
  "Liso",
  "Pontilhado",
  "Floral",
  "Minimalista",
];

// ── Validação ──────────────────────────────────────────────────────────────────

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.")
  .transform((v) => v.toLowerCase());

const name = z
  .string()
  .trim()
  .min(1, "Dê um nome.")
  .max(60, "Nome longo demais.");

const mm = z
  .number()
  .finite()
  .min(30, "Medida pequena demais.")
  .max(420, "Medida grande demais.");

export const materialColorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Dê um nome à cor.")
    .max(30, "Nome de cor longo demais."),
  hex,
});

const colorsSchema = z
  .array(materialColorSchema)
  .min(1, "Escolha pelo menos uma cor.")
  .max(30, "Até 30 cores por material.")
  .refine(
    (colors) =>
      new Set(colors.map((c) => c.name.toLowerCase())).size === colors.length,
    "Há duas cores com o mesmo nome.",
  );

export const materialInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("size"),
    name,
    size: z.object({
      presetKey: z.string().max(40).nullable(),
      trimWidth: mm,
      trimHeight: mm,
    }),
  }),
  z.object({
    kind: z.literal("cover_type"),
    name,
    coverType: z.enum(["flexible", "hard_flush", "hard_wrap"]),
  }),
  z.object({
    kind: z.literal("wire"),
    name,
    colors: colorsSchema,
    wire: wireSpecSchema.extend({
      bindingZoneMm: z
        .number()
        .finite()
        .min(3, "A área do arame precisa ter pelo menos 3 mm.")
        .max(40, "A área do arame pode ter no máximo 40 mm."),
    }),
  }),
  z
    .object({
      kind: z.literal("envelope"),
      name,
      // Liso: cores. Estampado: a arte (imageKey), sem cores.
      colors: z.array(materialColorSchema).max(30),
      imageKey: z.string().max(300).nullable(),
      themeId: z.uuid().nullable(),
    })
    .refine((v) => v.imageKey !== null || v.colors.length > 0, {
      message: "Escolha pelo menos uma cor ou envie a arte do envelope.",
    })
    .refine(
      (v) =>
        new Set(v.colors.map((c) => c.name.toLowerCase())).size ===
        v.colors.length,
      "Há duas cores com o mesmo nome.",
    ),
  z.object({
    kind: z.enum(["bookmark", "elastic"]),
    name,
    colors: colorsSchema,
  }),
  z.object({
    kind: z.literal("interior"),
    name,
    interiorLayout: z.enum(INTERIOR_LAYOUTS, {
      error: "Escolha a categoria do miolo.",
    }),
    imageKey: z.string().max(300).nullable(),
  }),
]);
export type MaterialInput = z.infer<typeof materialInputSchema>;

export const materialInputsSchema = z
  .array(materialInputSchema)
  .min(1, "Escolha pelo menos um.")
  .max(30);

// ── Produto a partir dos materiais ─────────────────────────────────────────────

export const productFromMaterialsSchema = z.object({
  sizes: z
    .array(
      z.object({
        sizeId: z.uuid(),
        coverTypeId: z.uuid(),
        priceCents: z
          .number()
          .int()
          .min(0, "Preço inválido.")
          .max(100_000_00, "Preço alto demais."),
      }),
    )
    .min(1, "Escolha pelo menos um tamanho.")
    .max(20),
  /** Material com cor → nomes das cores escolhidas (material ausente = fora do produto). */
  colored: z
    .array(
      z.object({
        materialId: z.uuid(),
        colors: z.array(z.string()).min(1).max(30),
      }),
    )
    .max(10),
  interiorIds: z.array(z.uuid()).max(30),
  /** Envelopes estampados escolhidos (cada um vira uma opção do grupo de envelope). */
  printedEnvelopeIds: z.array(z.uuid()).max(30).default([]),
});
export type ProductFromMaterials = z.input<typeof productFromMaterialsSchema>;

/** Opção montada a partir de um material: além do que a vendedora digita, leva imagem, categoria e tema. */
export type BuiltOption = OptionInput & {
  spreadImageKey?: string | null;
  patternImageKey?: string | null;
  interiorLayout?: InteriorLayout | null;
  themeId?: string | null;
};
export type BuiltGroup = GroupInput & { options: BuiltOption[] };

/** Ordem dos grupos criados a partir dos materiais (a cliente vê nesta ordem). */
const GROUP_ORDER: MaterialKind[] = [
  "wire",
  "interior",
  "envelope",
  "bookmark",
  "elastic",
];

/**
 * Monta tamanhos (gabarito completo) e grupos de opções de um produto novo a partir dos materiais
 * escolhidos. Ids que não são da loja (ou do tipo errado) viram erro.
 */
export function buildProductFromMaterials(
  materials: Material[],
  selection: ProductFromMaterials,
):
  | { ok: true; sizes: SizeInput[]; groups: BuiltGroup[] }
  | { ok: false; error: string } {
  const byId = new Map(materials.map((m) => [m.id, m]));

  // Um tipo de arame por produto: a área dele vai para o gabarito de todos os tamanhos.
  const wires = selection.colored
    .map((pick) => byId.get(pick.materialId))
    .filter((m) => m?.kind === "wire");
  if (wires.length > 1)
    return { ok: false, error: "Escolha um tipo de arame só por produto." };
  const wire = wires[0]?.wire ?? null;

  const seen = new Set<string>();
  const pairs: { size: Material; cover: Material; priceCents: number }[] = [];
  for (const pick of selection.sizes) {
    const size = byId.get(pick.sizeId);
    const cover = byId.get(pick.coverTypeId);
    if (size?.kind !== "size" || !size.size)
      return { ok: false, error: "Tamanho não encontrado." };
    if (cover?.kind !== "cover_type" || !cover.coverType)
      return { ok: false, error: "Tipo de capa não encontrado." };
    const key = `${size.id}:${cover.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ size, cover, priceCents: pick.priceCents });
  }
  const severalCovers = new Set(pairs.map((p) => p.cover.id)).size > 1;

  const sizes: SizeInput[] = [];
  for (const { size, cover, priceCents } of pairs) {
    const dims = size.size as MaterialSize;
    const label = severalCovers ? `${size.name} · ${cover.name}` : size.name;
    const fit = resolveSheet({
      ...DEFAULT_SPEC,
      trimWidth: dims.trimWidth,
      trimHeight: dims.trimHeight,
      coverType: cover.coverType as CoverType,
      bindingZone: wire?.bindingZoneMm ?? DEFAULT_SPEC.bindingZone,
    });
    if (fit.status === "too_big")
      return {
        ok: false,
        error: `O tamanho ${size.name} não cabe nem numa folha A3 com ${cover.name.toLowerCase()}.`,
      };
    sizes.push({
      label: label.slice(0, 40),
      presetKey: dims.presetKey,
      priceCents,
      spec: fit.spec,
    });
  }

  const groups: (BuiltGroup & { order: number })[] = [];
  // Envelopes (lisos e estampados) viram um grupo só: a cliente escolhe um envelope.
  const envelopeOptions: BuiltOption[] = [];
  let envelopeName: string | null = null;
  for (const pick of selection.colored) {
    const material = byId.get(pick.materialId);
    if (!material || !isColoredKind(material.kind))
      return { ok: false, error: "Material não encontrado." };
    if (material.kind === "envelope") {
      const wanted = new Set(pick.colors);
      const colors = material.colors.filter((c) => wanted.has(c.name));
      if (colors.length === 0) continue;
      envelopeName ??= material.name;
      for (const c of colors)
        envelopeOptions.push({
          name: c.name,
          colorHex: c.hex,
          themeId: material.themeId,
        });
      continue;
    }
    const wanted = new Set(pick.colors);
    const colors = material.colors.filter((c) => wanted.has(c.name));
    if (colors.length === 0) continue;
    const spec: WireSpec | null = material.wire
      ? {
          style: material.wire.style,
          diameterMm: material.wire.diameterMm,
          pitchPerInch: material.wire.pitchPerInch,
        }
      : null;
    groups.push({
      name: material.name,
      kind: material.kind,
      options: colors.map((c) => ({
        name: c.name,
        colorHex: c.hex,
        ...(material.kind === "wire" ? { wire: spec } : {}),
      })),
      order: GROUP_ORDER.indexOf(material.kind),
    });
  }

  for (const id of new Set(selection.printedEnvelopeIds ?? [])) {
    const material = byId.get(id);
    if (!material || !isPrintedEnvelope(material))
      return { ok: false, error: "Envelope não encontrado." };
    envelopeOptions.push({
      name: material.name,
      // A cor fica para as bordas do bolso no 3D; a arte vai na frente.
      colorHex: material.colors[0]?.hex ?? "#f7f7f7",
      patternImageKey: material.imageKey,
      themeId: material.themeId,
    });
  }
  if (envelopeOptions.length > 0)
    groups.push({
      name: envelopeName ?? "Envelope canguru",
      kind: "envelope",
      options: envelopeOptions,
      order: GROUP_ORDER.indexOf("envelope"),
    });

  const interiors: BuiltOption[] = [];
  for (const id of new Set(selection.interiorIds)) {
    const material = byId.get(id);
    if (material?.kind !== "interior")
      return { ok: false, error: "Miolo não encontrado." };
    interiors.push({
      name: material.name,
      spreadImageKey: material.imageKey,
      interiorLayout: material.interiorLayout,
    });
  }
  if (interiors.length > 0)
    groups.push({
      name: "Miolo",
      kind: "interior",
      options: interiors,
      order: GROUP_ORDER.indexOf("interior"),
    });

  return {
    ok: true,
    sizes,
    groups: groups
      .map((g, index) => ({ g, index }))
      .sort((a, b) => a.g.order - b.g.order || a.index - b.index)
      .map(({ g: { order: _order, ...group } }) => group),
  };
}

/** Medidas do tamanho em centímetros, ex.: "15,5 × 21,5 cm". */
export function formatSizeCm(
  size: Pick<MaterialSize, "trimWidth" | "trimHeight">,
): string {
  const cm = (mm: number) =>
    (mm / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `${cm(size.trimWidth)} × ${cm(size.trimHeight)} cm`;
}
