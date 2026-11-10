// Edição do design (puro, testável). Toda mudança passa por `editDesign`, que mantém as invariantes:
// caixas dentro da área segura (`clampTextBox`), no máximo MAX_TEXT_BOXES, enquadramento do fundo
// válido (`clampBackgroundAdjust`) e texto que não extrapola a caixa (digitação bloqueada no limite).

import {
  type Background,
  type BackgroundAdjust,
  type CoverDesign,
  clampBackgroundAdjust,
  clampTextBox,
  layoutTextBox,
  MAX_TEXT_BOXES,
  MIN_FONT_SIZE_MM,
  type Mm,
  type PieceGeometry,
  type PrintFont,
  rectRight,
  type TextBox,
  type TextPlate,
  textBoxHeight,
} from "@capaki/print-engine";

/** Largura mínima de uma caixa de texto. */
export const MIN_BOX_WIDTH: Mm = 12;
export const DEFAULT_FONT_SIZE: Mm = 10;
export const MAX_FONT_SIZE: Mm = 40;
export const MAX_TEXT_LENGTH = 60;

export const DEFAULT_PLATE: TextPlate = {
  enabled: true,
  colorHex: "#ffffff",
  opacity: 0.85,
  radius: 2,
  padding: 2,
};

export interface EditContext {
  /** Geometria da frente (onde ficam os textos). */
  geometry: PieceGeometry;
  fontFor: (fontId: string) => PrintFont | undefined;
}

export type TextBoxPatch = Partial<Omit<TextBox, "id">>;

export type EditAction =
  | { type: "add"; box: TextBox }
  | { type: "remove"; id: string }
  | { type: "update"; id: string; patch: TextBoxPatch }
  | { type: "move"; id: string; x: Mm; y: Mm }
  | { type: "resize"; id: string; edge: "left" | "right"; at: Mm }
  | { type: "background-adjust"; adjust: BackgroundAdjust }
  | { type: "background-set"; background: Background };

/**
 * Tamanho do texto mudado direto na capa (bolinha do canto ou pinça com dois dedos): letra e largura da
 * caixa crescem juntas pela mesma proporção, a partir do tamanho no início do gesto. A letra fica entre
 * o mínimo legível e MAX_FONT_SIZE; a largura não passa de `maxWidth` (área segura). Se o texto não couber
 * na largura, a fonte reduz sozinha no layout (spec §4.3).
 */
export function scaleTextSize(
  start: { fontSize: Mm; width: Mm },
  ratio: number,
  maxWidth: Mm,
): { fontSize: Mm; width: Mm } {
  const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const fontSize =
    Math.round(
      Math.min(
        MAX_FONT_SIZE,
        Math.max(MIN_FONT_SIZE_MM, start.fontSize * safeRatio),
      ) * 10,
    ) / 10;
  // A caixa acompanha a letra que de fato ficou (depois dos limites).
  const applied = fontSize / start.fontSize;
  const width = Math.min(
    maxWidth,
    Math.max(MIN_BOX_WIDTH, start.width * applied),
  );
  return { fontSize, width };
}

/** Mantém a caixa inteira na área segura (sem fonte carregada, só limita a largura/posição x). */
export function clampBox(box: TextBox, ctx: EditContext): TextBox {
  const font = ctx.fontFor(box.fontId);
  const height = font ? textBoxHeight(box, font) : 0;
  const width = Math.max(
    Math.min(MIN_BOX_WIDTH, ctx.geometry.safeBox.width),
    box.width,
  );
  return clampTextBox({ ...box, width }, height, ctx.geometry);
}

/** O texto extrapola a caixa mesmo no tamanho mínimo? (false sem fonte). */
export function overflows(box: TextBox, ctx: EditContext): boolean {
  const font = ctx.fontFor(box.fontId);
  return font ? layoutTextBox(box, font, ctx.geometry.safeBox).overflow : false;
}

function replaceBox(
  design: CoverDesign,
  id: string,
  fn: (box: TextBox) => TextBox,
): CoverDesign {
  let changed = false;
  const textBoxes = design.textBoxes.map((b) => {
    if (b.id !== id) return b;
    const next = fn(b);
    if (next !== b) changed = true;
    return next;
  });
  return changed ? { ...design, textBoxes } : design;
}

function backgroundBoxAdjusted(
  background: Background,
  adjust: BackgroundAdjust,
  geometry: PieceGeometry,
): Background {
  if (background.kind === "solid") return background;
  return {
    ...background,
    adjust: clampBackgroundAdjust(
      background.pixelSize,
      geometry.printBox,
      adjust,
    ),
  };
}

/**
 * Aplica uma ação. Devolve o MESMO objeto quando a ação é recusada (ex.: 6ª caixa, texto que não
 * caberia) — a interface usa isso para avisar.
 */
export function editDesign(
  design: CoverDesign,
  action: EditAction,
  ctx: EditContext,
): CoverDesign {
  switch (action.type) {
    case "add":
      if (design.textBoxes.length >= MAX_TEXT_BOXES) return design;
      if (design.textBoxes.some((b) => b.id === action.box.id)) return design;
      return {
        ...design,
        textBoxes: [...design.textBoxes, clampBox(action.box, ctx)],
      };
    case "remove":
      if (!design.textBoxes.some((b) => b.id === action.id)) return design;
      return {
        ...design,
        textBoxes: design.textBoxes.filter((b) => b.id !== action.id),
      };
    case "update":
      return replaceBox(design, action.id, (box) => {
        const patch = { ...action.patch };
        if (patch.text !== undefined)
          patch.text = patch.text
            .replace(/[\r\n]+/g, " ")
            .slice(0, MAX_TEXT_LENGTH);
        if (patch.fontSize !== undefined)
          patch.fontSize = Math.min(MAX_FONT_SIZE, Math.max(1, patch.fontSize));
        const next = clampBox({ ...box, ...patch }, ctx);
        // Digitar mais quando já não cabe nem no tamanho mínimo: recusa (spec §4.3).
        if (
          patch.text !== undefined &&
          patch.text.length > box.text.length &&
          overflows(next, ctx)
        )
          return box;
        return next;
      });
    case "move":
      return replaceBox(design, action.id, (box) => {
        const next = clampBox({ ...box, x: action.x, y: action.y }, ctx);
        return next.x === box.x && next.y === box.y ? box : next;
      });
    case "resize":
      return replaceBox(design, action.id, (box) => {
        const safe = ctx.geometry.safeBox;
        const min = Math.min(MIN_BOX_WIDTH, safe.width);
        const right = box.x + box.width;
        let next: TextBox;
        if (action.edge === "right") {
          const edge = Math.min(
            rectRight(safe),
            Math.max(box.x + min, action.at),
          );
          next = { ...box, width: edge - box.x };
        } else {
          const edge = Math.max(safe.x, Math.min(right - min, action.at));
          next = { ...box, x: edge, width: right - edge };
        }
        next = clampBox(next, ctx);
        return next.x === box.x && next.width === box.width ? box : next;
      });
    case "background-adjust":
      return {
        ...design,
        background: backgroundBoxAdjusted(
          design.background,
          action.adjust,
          ctx.geometry,
        ),
      };
    case "background-set":
      return {
        ...design,
        background:
          action.background.kind === "solid"
            ? action.background
            : backgroundBoxAdjusted(
                action.background,
                action.background.adjust ?? { zoom: 1, offsetX: 0, offsetY: 0 },
                ctx.geometry,
              ),
      };
  }
}

/** Nova caixa centralizada na área segura, abaixo das existentes quando possível. */
export function newTextBox(
  design: CoverDesign,
  ctx: EditContext,
  opts: { id: string; fontId: string; text?: string; colorHex?: string },
): TextBox {
  const safe = ctx.geometry.safeBox;
  const width = Math.max(MIN_BOX_WIDTH, safe.width * 0.8);
  const last = design.textBoxes.at(-1);
  const base: TextBox = {
    id: opts.id,
    text: opts.text ?? "Seu texto",
    fontId: opts.fontId,
    colorHex: opts.colorHex ?? last?.colorHex ?? "#3b2f2f",
    fontSize: DEFAULT_FONT_SIZE,
    x: safe.x + (safe.width - width) / 2,
    y: safe.y + safe.height * 0.45,
    width,
    align: "center",
  };
  if (last) {
    const font = ctx.fontFor(last.fontId);
    const h = font ? textBoxHeight(last, font) : last.fontSize * 1.3;
    base.y = last.y + h + 4;
  }
  return clampBox(base, ctx);
}

// ── Histórico (desfazer/refazer) ─────────────────────────────────────────────

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** Chave da última gravação: gravações seguidas com a mesma chave se juntam (ex.: digitação). */
  lastKey: string | null;
}

export const HISTORY_LIMIT = 50;

export function initHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], lastKey: null };
}

/** Registra um novo estado. Com `key` igual à anterior, substitui o presente (agrupa). */
export function pushHistory<T>(
  h: History<T>,
  next: T,
  key: string | null = null,
): History<T> {
  if (next === h.present) return h;
  if (key !== null && key === h.lastKey)
    return { ...h, present: next, future: [] };
  return {
    past: [...h.past, h.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    lastKey: key,
  };
}

export function undo<T>(h: History<T>): History<T> {
  const prev = h.past.at(-1);
  if (prev === undefined) return h;
  return {
    past: h.past.slice(0, -1),
    present: prev,
    future: [h.present, ...h.future],
    lastKey: null,
  };
}

export function redo<T>(h: History<T>): History<T> {
  const [next, ...rest] = h.future;
  if (next === undefined) return h;
  return {
    past: [...h.past, h.present],
    present: next,
    future: rest,
    lastKey: null,
  };
}
