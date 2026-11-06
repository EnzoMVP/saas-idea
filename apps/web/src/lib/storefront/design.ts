// Montagem da capa inicial e efeitos das opções sobre a capa (puro; usado pela tela de personalização).

import type { WireSpec } from "@capaki/db/schema";
import {
  customerFileLabel,
  customerFileUploadId,
  isCustomerFileGroupKind,
  isNoOption,
  isOptionalGroupKind,
  NO_OPTION,
  noOptionLabel,
} from "@capaki/domain";
import {
  type BackCover,
  type BackgroundAdjust,
  type CoverDesign,
  DEFAULT_SPEC,
  type PrintSpec,
  pieceSize,
  type TextBox,
} from "@capaki/print-engine";
import type {
  Accessories3D,
  InsideLayer,
} from "../../components/editor/contract";
import type { CustomerFileView, OptionGroupView, OptionView } from "./types";

/** Cor do envelope da cliente no 3D (papel claro, sob a arte dela quando é imagem). */
export const CUSTOMER_ENVELOPE_COLOR = "#f4efe8";

/** Miolo/envelope da cliente escolhido no grupo `kind` (null se escolheu uma opção da vendedora). */
export function chosenCustomerFile(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
  files: Record<string, CustomerFileView> | undefined,
  kind: "interior" | "envelope",
): CustomerFileView | null {
  const g = groups.find((x) => x.kind === kind);
  const id = g ? customerFileUploadId(optionIds[g.id]) : null;
  const f = id ? files?.[id] : undefined;
  return f && f.kind === kind ? f : null;
}

/** Fundo neutro do "faça você mesmo" enquanto a cliente não envia a imagem. */
export const DIY_PLACEHOLDER_COLOR = "#f3eee8";
export const DEFAULT_WIRE_COLOR = "#c0c0c0";

/** Gabarito usado só se um produto chegar sem tamanhos (não deveria: o carregador exige um). */
export const FALLBACK_SPEC: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "flexible",
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * O layout de texto é desenhado no tamanho padrão do produto (mm). Em outro tamanho,
 * posições e larguras escalam com a peça e a fonte com a menor das escalas (nunca estica).
 */
export function adaptTextBoxes(
  boxes: readonly TextBox[],
  from: PrintSpec,
  to: PrintSpec,
): TextBox[] {
  const a = pieceSize(from);
  const b = pieceSize(to);
  const sx = b.width / a.width;
  const sy = b.height / a.height;
  if (sx === 1 && sy === 1) return boxes.map((t) => ({ ...t }));
  const sf = Math.min(sx, sy);
  return boxes.map((t) => ({
    ...t,
    x: round2(t.x * sx),
    y: round2(t.y * sy),
    width: round2(t.width * sx),
    fontSize: round2(t.fontSize * sf),
    plate: t.plate
      ? {
          ...t.plate,
          radius: round2(t.plate.radius * sf),
          padding: round2(t.plate.padding * sf),
        }
      : undefined,
  }));
}

/**
 * groupId → optionId padrão (o da vendedora; senão a primeira opção ativa). Com os temas da capa,
 * o envelope que combina com ela vem marcado.
 */
export function defaultOptionIds(
  groups: readonly OptionGroupView[],
  themeIds: readonly string[] = [],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const g of groups) {
    const themed =
      g.kind === "envelope"
        ? g.options.find((o) => o.themeId && themeIds.includes(o.themeId))
        : undefined;
    const def =
      themed ??
      g.options.find((o) => o.id === g.defaultOptionId) ??
      g.options[0];
    if (def) out[g.id] = def.id;
  }
  return out;
}

/** Envelopes que combinam com a capa primeiro (a ordem da vendedora vale dentro de cada parte). */
export function optionsInDisplayOrder(
  group: OptionGroupView,
  themeIds: readonly string[] = [],
): { option: OptionView; matchesCover: boolean }[] {
  const tagged = group.options.map((option) => ({
    option,
    matchesCover:
      group.kind === "envelope" &&
      !!option.themeId &&
      themeIds.includes(option.themeId),
  }));
  return [
    ...tagged.filter((t) => t.matchesCover),
    ...tagged.filter((t) => !t.matchesCover),
  ];
}

/** Mantém escolhas válidas ("sem" nos acessórios opcionais também) e completa as que faltam com o padrão. */
export function reconcileOptionIds(
  groups: readonly OptionGroupView[],
  chosen: Record<string, string>,
  themeIds: readonly string[] = [],
): Record<string, string> {
  const defaults = defaultOptionIds(groups, themeIds);
  const out: Record<string, string> = {};
  for (const g of groups) {
    const c = chosen[g.id];
    const valid =
      c &&
      (isNoOption(g.kind, c) ||
        (isCustomerFileGroupKind(g.kind) && customerFileUploadId(c) !== null) ||
        g.options.some((o) => o.id === c));
    const v = valid ? c : defaults[g.id];
    if (v) out[g.id] = v;
  }
  return out;
}

export function selectedOption(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
  kind: OptionGroupView["kind"],
): OptionView | null {
  const g = groups.find((x) => x.kind === kind);
  if (!g) return null;
  return g.options.find((o) => o.id === optionIds[g.id]) ?? null;
}

export function backCoverFor(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
): BackCover {
  return (
    selectedOption(groups, optionIds, "back_cover")?.backCover ?? {
      kind: "same_as_front",
    }
  );
}

export function wireColorFor(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
): string {
  return (
    selectedOption(groups, optionIds, "wire")?.colorHex ?? DEFAULT_WIRE_COLOR
  );
}

/** Tipo e diâmetro do arame escolhido (null = wire-o padrão). */
export function wireSpecFor(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
): WireSpec | null {
  return selectedOption(groups, optionIds, "wire")?.wire ?? null;
}

/** Cores do envelope canguru, marca-página e elástico escolhidos (só os que o produto tem). */
export function accessoriesFor(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
  files?: Record<string, CustomerFileView>,
): Accessories3D {
  const color = (kind: OptionGroupView["kind"]) =>
    selectedOption(groups, optionIds, kind)?.colorHex ?? null;
  // Envelope da cliente: papel claro com a imagem dela (PDF: só o papel).
  const own = chosenCustomerFile(groups, optionIds, files, "envelope");
  return {
    envelopeHex: own ? CUSTOMER_ENVELOPE_COLOR : color("envelope"),
    envelopeImageUrl: own
      ? (own.image?.url ?? null)
      : (selectedOption(groups, optionIds, "envelope")?.patternImageUrl ??
        null),
    bookmarkHex: color("bookmark"),
    elasticHex: color("elastic"),
  };
}

export function spreadImageFor(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
): string | null {
  return selectedOption(groups, optionIds, "interior")?.spreadImageUrl ?? null;
}

/** Opção que diz "não quero" (ex.: "Sem envelope", "Não", "Nenhum"). */
const NEGATIVE_OPTION = /^\s*(sem|n[ãa]o|nenhuma?)\b/i;

function chosenInfo(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
  name: RegExp,
): OptionView | null {
  const g = groups.find((x) => x.kind === "info" && name.test(x.name));
  const o = g?.options.find((x) => x.id === optionIds[g.id]);
  return o && !NEGATIVE_OPTION.test(o.name) ? o : null;
}

/**
 * Folhas que a cliente vira no 3D antes do miolo: envelope canguru (se escolhido), contracapa (se o
 * produto tem o grupo) e calendário (se escolhido). O envelope do grupo próprio (com cor) é o bolso
 * dentro da capa (`accessoriesFor`); só o envelope informativo antigo vira folha.
 */
export function insideLayersFor(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
): InsideLayer[] {
  const out: InsideLayer[] = [];
  if (
    !groups.some((g) => g.kind === "envelope") &&
    chosenInfo(groups, optionIds, /canguru|envelope/i)
  )
    out.push({ kind: "envelope" });
  if (groups.some((g) => g.kind === "back_cover" && g.options.length > 0))
    out.push({ kind: "back_cover" });
  if (chosenInfo(groups, optionIds, /calend/i)) out.push({ kind: "calendar" });
  return out;
}

/** Resumo legível das opções escolhidas (carrinho, WhatsApp). */
export function optionSummary(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
  files?: Record<string, CustomerFileView>,
): { groupName: string; optionName: string; colorHex?: string | null }[] {
  return groups.flatMap((g) => {
    const fileId = customerFileUploadId(optionIds[g.id]);
    const file = fileId ? files?.[fileId] : undefined;
    if (file && isCustomerFileGroupKind(g.kind))
      return [
        {
          groupName: g.name,
          optionName: customerFileLabel(g.kind, file.fileName),
        },
      ];
    if (
      g.options.length > 0 &&
      optionIds[g.id] === NO_OPTION &&
      isOptionalGroupKind(g.kind)
    )
      return [{ groupName: g.name, optionName: noOptionLabel(g.kind) }];
    const o = g.options.find((x) => x.id === optionIds[g.id]);
    return o
      ? [{ groupName: g.name, optionName: o.name, colorHex: o.colorHex }]
      : [];
  });
}

export interface InitialDesignInput {
  /** Modelo pronto: arte de fundo. null = "faça você mesmo". */
  art: { artId: string; pixelSize: { width: number; height: number } } | null;
  textLayout: readonly TextBox[];
  layoutSpec: PrintSpec;
  spec: PrintSpec;
  adjust?: BackgroundAdjust;
  backCover: BackCover;
}

export function buildInitialDesign(i: InitialDesignInput): CoverDesign {
  return {
    background: i.art
      ? {
          kind: "art",
          artId: i.art.artId,
          pixelSize: i.art.pixelSize,
          ...(i.adjust ? { adjust: i.adjust } : {}),
        }
      : { kind: "solid", colorHex: DIY_PLACEHOLDER_COLOR },
    textBoxes: adaptTextBoxes(i.textLayout, i.layoutSpec, i.spec),
    backCover: i.backCover,
  };
}

/**
 * Troca de tamanho: textos escalam do tamanho anterior para o novo; o enquadramento manual da
 * vendedora para o novo tamanho (modelo pronto) substitui o anterior.
 */
export function changeDesignSize(
  design: CoverDesign,
  from: PrintSpec,
  to: PrintSpec,
  adjustForNewSize?: BackgroundAdjust,
): CoverDesign {
  const bg = design.background;
  const background =
    bg.kind === "art"
      ? adjustForNewSize
        ? { ...bg, adjust: adjustForNewSize }
        : { kind: bg.kind, artId: bg.artId, pixelSize: bg.pixelSize }
      : bg;
  return {
    ...design,
    background,
    textBoxes: adaptTextBoxes(design.textBoxes, from, to),
  };
}

/** Peça largura / altura (proporção da miniatura). */
export function pieceAspect(spec: PrintSpec): number {
  const s = pieceSize(spec);
  return s.width / s.height;
}
