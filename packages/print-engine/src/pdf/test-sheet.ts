// Folha de teste (calibração): réguas de 100 mm nos dois eixos + caixas do gabarito + instruções.
// Ver docs/ESPECIFICACAO.md §3.6.

import { pieceGeometry, pieceSize } from "../geometry";
import { checkSheetFit, footprintMargin, printableArea } from "../imposition";
import { COVER_TYPE_LABELS, formatMm } from "../labels";
import { cropMarkSegments } from "../marks";
import { SHEET_SIZES } from "../presets";
import { rectBottom, rectRight } from "../rect";
import type { Mm, PrintSpec, Rect, SheetSize } from "../types";
import type { Canvas, TextStyle } from "./canvas";
import { drawRuler } from "./piece";

export const TEST_RULER_LENGTH: Mm = 100;
/** Espessura do bloco de cada régua (traços + números). */
const RULER_BAND: Mm = 9;
/** Comprimento do bloco da régua (régua + "mm"). */
const RULER_BLOCK: Mm = TEST_RULER_LENGTH + 12;

export const TEST_SHEET_INSTRUCTIONS = [
  "Imprima em tamanho real (100%). Desligue 'Ajustar à página'.",
  "Meça a régua: deve ter exatamente 100 mm.",
];

export interface TestSheetLayout {
  sheet: SheetSize;
  /** Canto superior esquerdo da printBox na folha. */
  pieceOrigin: { x: Mm; y: Mm };
  /** Bloco da régua horizontal (origem da régua = x + 2). */
  horizontalRuler: Rect;
  /** Bloco da régua vertical (origem = y + 2); pode ficar dentro da área segura (só contornos). */
  verticalRuler: Rect | null;
  /** Onde vão título, instruções e legenda (dentro da área segura). */
  textRect: Rect;
}

/**
 * Posiciona a folha de teste: peça encostada embaixo à direita da área imprimível, régua
 * horizontal no topo e vertical na faixa livre à esquerda (ou dentro da área segura, que na folha
 * de teste está vazia). Usa A3 só quando o próprio gabarito exige.
 */
export function testSheetLayout(spec: PrintSpec): TestSheetLayout {
  const sheet = checkSheetFit(spec).suggestedSheet ?? spec.sheet;
  const area = printableArea(sheet, spec.printerMargin);
  const m = footprintMargin();
  const size = pieceSize(spec);
  const pieceOrigin = {
    x: rectRight(area) - m - size.width,
    y: rectBottom(area) - m - size.height,
  };
  const g = pieceGeometry(spec, "front");
  const safe: Rect = {
    ...g.safeBox,
    x: g.safeBox.x + pieceOrigin.x,
    y: g.safeBox.y + pieceOrigin.y,
  };
  const horizontalRuler: Rect = {
    x: area.x,
    y: area.y,
    width: RULER_BLOCK,
    height: RULER_BAND,
  };
  const leftStrip = pieceOrigin.x - m - area.x;
  let verticalRuler: Rect | null = null;
  let textRect: Rect = safe;
  if (leftStrip >= RULER_BAND + 1) {
    verticalRuler = {
      x: area.x,
      y: rectBottom(horizontalRuler) + 2,
      width: RULER_BAND,
      height: TEST_RULER_LENGTH + 4,
    };
  } else if (safe.height >= TEST_RULER_LENGTH + 4) {
    verticalRuler = {
      x: safe.x,
      y: safe.y,
      width: RULER_BAND,
      height: TEST_RULER_LENGTH + 4,
    };
    textRect = {
      ...safe,
      x: safe.x + RULER_BAND + 3,
      width: safe.width - RULER_BAND - 3,
    };
  }
  return { sheet, pieceOrigin, horizontalRuler, verticalRuler, textRect };
}

function legendSwatch(
  canvas: Canvas,
  x: Mm,
  y: Mm,
  kind: "print" | "trim" | "safe" | "binding",
): void {
  const r: Rect = { x, y: y - 2.4, width: 5, height: 2.8 };
  if (kind === "binding") canvas.fillRect(r, "#9ca3af", 0.35);
  else if (kind === "print") canvas.strokeRect(r, "#6b7280", 0.25);
  else if (kind === "trim") canvas.strokeRect(r, "#000000", 0.35);
  else canvas.strokeRect(r, "#2563eb", 0.3, 0.8);
}

/** Desenha a folha de teste numa página nova. */
export function drawTestSheet(canvas: Canvas, spec: PrintSpec): void {
  const layout = testSheetLayout(spec);
  canvas.addPage(SHEET_SIZES[layout.sheet]);

  const h = layout.horizontalRuler;
  canvas.withState(() => {
    canvas.transform({ a: 1, b: 0, c: 0, d: 1, e: h.x + 2, f: h.y + 1 });
    drawRuler(canvas, {
      length: TEST_RULER_LENGTH,
      fontSize: 2.2,
      unit: "mm",
    });
  });
  const v = layout.verticalRuler;
  if (v) {
    canvas.withState(() => {
      // Girada 90° no sentido horário: valores crescem para baixo, traços para a esquerda.
      canvas.transform({
        a: 0,
        b: 1,
        c: -1,
        d: 0,
        e: v.x + v.width - 1,
        f: v.y + 2,
      });
      drawRuler(canvas, { length: TEST_RULER_LENGTH, fontSize: 2.2 });
    });
  }

  // Caixas do gabarito (frente).
  const g = pieceGeometry(spec, "front");
  const o = layout.pieceOrigin;
  canvas.withState(() => {
    canvas.transform({ a: 1, b: 0, c: 0, d: 1, e: o.x, f: o.y });
    canvas.fillRect(g.bindingBox, "#9ca3af", 0.35);
    canvas.strokeRect(g.printBox, "#6b7280", 0.25);
    canvas.strokeRect(g.trimBox, "#000000", 0.35);
    canvas.strokeRect(g.safeBox, "#2563eb", 0.3, 0.8);
    canvas.strokeSegments(cropMarkSegments(g), "#000000", 0.1);
  });

  // Título, instruções e legenda.
  const t = layout.textRect;
  const width = t.width - 6;
  const x = t.x + 3;
  const limit = rectBottom(t) - 3;
  let y = t.y + 8;
  const title: TextStyle = { size: 5, bold: true };
  for (const line of canvas.wrap("Folha de teste", width, title)) {
    canvas.text(line, x, y, title);
    y += 6.5;
  }
  const body: TextStyle = { size: 3.2 };
  const info = `${formatMm(spec.trimWidth)} × ${formatMm(spec.trimHeight)} mm · ${COVER_TYPE_LABELS[spec.coverType]} · folha ${layout.sheet}`;
  for (const text of [info, ...TEST_SHEET_INSTRUCTIONS]) {
    for (const line of canvas.wrap(text, width, body)) {
      if (y > limit) return;
      canvas.text(line, x, y, body);
      y += 4.6;
    }
    y += 1.5;
  }
  const excessLabel =
    spec.coverType === "hard_wrap"
      ? `área impressa (dobra ${formatMm(spec.wrap)} mm)`
      : `área impressa (sangria ${formatMm(spec.bleed)} mm)`;
  const legend: [Parameters<typeof legendSwatch>[3], string][] = [
    ["print", excessLabel],
    ["trim", "linha de corte"],
    ["safe", "área segura para texto"],
    ["binding", "área do arame"],
  ];
  const small: TextStyle = { size: 2.8, color: "#374151" };
  y += 2;
  for (const [kind, label] of legend) {
    if (y > limit) return;
    legendSwatch(canvas, x, y, kind);
    canvas.text(canvas.ellipsize(label, width - 7, small), x + 7, y, small);
    y += 4.5;
  }
}
