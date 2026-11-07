// Montagem da capa inicial e efeitos das opções sobre a capa (puro; usado pela tela de personalização).

import type { WireSpec } from "@capaki/db/schema";
import {
  checkReadyTexts,
  type DesignRules,
  fixedOptionId,
  isNoOption,
  isOptionalGroupKind,
  NO_OPTION,
  noOptionLabel,
} from "@capaki/domain";
import {
  adaptTextBoxes,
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
import type { OptionGroupView, OptionView } from "./types";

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

/** Escala do layout de texto entre tamanhos: mesma conta da loja e do servidor (@capaki/print-engine). */
export { adaptTextBoxes };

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
      c && (isNoOption(g.kind, c) || g.options.some((o) => o.id === c));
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
): Accessories3D {
  const color = (kind: OptionGroupView["kind"]) =>
    selectedOption(groups, optionIds, kind)?.colorHex ?? null;
  return {
    envelopeHex: color("envelope"),
    envelopeImageUrl:
      selectedOption(groups, optionIds, "envelope")?.patternImageUrl ?? null,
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
): { groupName: string; optionName: string; colorHex?: string | null }[] {
  return groups.flatMap((g) => {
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

/** O que a tela do modelo pronto precisa para seguir as regras herdadas do produto (§6.6). */
export interface ReadyRulesInput {
  rules: DesignRules;
  lockedTextIds: readonly string[];
  /** Layout do modelo, no tamanho em que foi desenhado (`layoutSpec`). */
  textLayout: readonly TextBox[];
  adjustBySize: Record<string, BackgroundAdjust>;
  /** Opções escolhidas pela vendedora para o modelo. */
  optionDefaults?: Record<string, string>;
}

/** Grupos fixos pelas regras do produto: a escolha do modelo, senão o padrão do produto (o mesmo que o servidor grava). */
export function applyFixedOptions(
  groups: readonly OptionGroupView[],
  optionIds: Record<string, string>,
  fixedGroupIds: readonly string[],
  /** Opções que a vendedora escolheu para o modelo (valem antes do padrão do produto). */
  modelDefaults: Record<string, string> = {},
): Record<string, string> {
  if (fixedGroupIds.length === 0) return optionIds;
  const out = { ...optionIds };
  for (const g of groups) {
    if (!fixedGroupIds.includes(g.id)) continue;
    const id = fixedOptionId(g, modelDefaults[g.id]);
    if (id) out[g.id] = id;
  }
  return out;
}

/**
 * Opções com que a cliente abre um modelo pronto: as que a vendedora escolheu para o modelo (arame...),
 * completadas pelo padrão do produto, e os grupos fixos pelas regras herdadas (§6.6) travados.
 * A loja e o 3D do painel usam esta mesma regra.
 */
export function readyDesignOptionIds(
  groups: readonly OptionGroupView[],
  ready: {
    optionDefaults: Record<string, string>;
    themeIds: readonly string[];
    fixedGroupIds: readonly string[];
  },
): Record<string, string> {
  return applyFixedOptions(
    groups,
    reconcileOptionIds(groups, ready.optionDefaults, ready.themeIds),
    ready.fixedGroupIds,
    ready.optionDefaults,
  );
}

/**
 * Modelo pronto: aplica as regras herdadas sobre um estado vindo de fora (rascunho, item do carrinho,
 * regras que a vendedora mudou depois). Opções fixas e enquadramento travado são corrigidos; textos
 * fora da regra devolvem null (a tela recomeça do modelo).
 */
export function enforceReadyRules(
  ready: ReadyRulesInput,
  groups: readonly OptionGroupView[],
  state: { optionIds: Record<string, string>; design: CoverDesign },
  sizeId: string,
  spec: PrintSpec,
  layoutSpec: PrintSpec,
): { optionIds: Record<string, string>; design: CoverDesign } | null {
  const expected = adaptTextBoxes(ready.textLayout, layoutSpec, spec);
  if (
    checkReadyTexts(
      ready.rules,
      expected,
      state.design.textBoxes,
      new Set(ready.lockedTextIds),
    ) !== null
  )
    return null;
  const optionIds = applyFixedOptions(
    groups,
    state.optionIds,
    ready.rules.fixedGroupIds,
    ready.optionDefaults,
  );
  let design = state.design;
  const bg = design.background;
  if (!ready.rules.coverAdjust && bg.kind === "art") {
    const adjust = ready.adjustBySize[sizeId];
    design = {
      ...design,
      background: {
        kind: "art",
        artId: bg.artId,
        pixelSize: bg.pixelSize,
        ...(adjust ? { adjust } : {}),
      },
    };
  }
  if (optionIds !== state.optionIds)
    design = { ...design, backCover: backCoverFor(groups, optionIds) };
  return { optionIds, design };
}
