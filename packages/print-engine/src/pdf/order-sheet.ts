// Página 1 do PDF: "Ficha do pedido". Continua em mais páginas A4 se os itens não couberem.

import { backCoverLabel, COVER_TYPE_LABELS, formatMm } from "../labels";
import { SHEET_SIZES } from "../presets";
import type { Mm } from "../types";
import type { Canvas, TextStyle } from "./canvas";
import { drawPiece } from "./piece";
import type { PreparedItem, PreparedPiece } from "./prepare";
import type { OrderInfo } from "./types";

const PAGE = SHEET_SIZES.A4;
const MARGIN: Mm = 15;
const CONTENT_WIDTH: Mm = PAGE.width - 2 * MARGIN;
const BOTTOM: Mm = PAGE.height - MARGIN - 8;
const THUMB_WIDTH: Mm = 30;
const THUMB_GAP: Mm = 4;
const DETAILS_X: Mm = MARGIN + 2 * THUMB_WIDTH + THUMB_GAP + 8;
const LABEL_WIDTH: Mm = 30;
const VALUE_X: Mm = DETAILS_X + LABEL_WIDTH;
const VALUE_WIDTH: Mm = PAGE.width - MARGIN - VALUE_X;

const GRAY = "#555555";
const WARN = "#b45309";
const LINE = "#cccccc";

const labelStyle: TextStyle = { size: 2.8, bold: true, color: GRAY };
const valueStyle: TextStyle = { size: 3.2, color: "#000000" };
const warnStyle: TextStyle = { size: 3.2, bold: true, color: WARN };
const LINE_HEIGHT: Mm = 4.6;

/** "R$ 1.234,56" */
export function formatBrl(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(cents / 100)
    .replace(/\s/g, " ");
}

/** "23/10/2026 14:30" no fuso de São Paulo. */
export function formatDateTime(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  })
    .format(date)
    .replace(",", "");
}

interface Row {
  label: string;
  lines: string[];
}

function itemRows(canvas: Canvas, item: PreparedItem): Row[] {
  const { input, spec } = item;
  const wrap = (text: string) => canvas.wrap(text, VALUE_WIDTH, valueStyle);
  const sheetCount = item.sheets.length;
  const rows: Row[] = [
    {
      label: "Tamanho",
      lines: wrap(
        `${input.sizeLabel} · corte ${formatMm(spec.trimWidth)} × ${formatMm(spec.trimHeight)} mm`,
      ),
    },
    { label: "Tipo de capa", lines: wrap(COVER_TYPE_LABELS[spec.coverType]) },
    { label: "Quantidade", lines: wrap(String(input.quantity)) },
    ...input.options.map((o) => ({ label: o.label, lines: wrap(o.value) })),
    {
      label: "Contracapa",
      lines: wrap(backCoverLabel(input.design.backCover)),
    },
  ];
  const texts = item.front.texts.filter((t) => t.box.text.trim());
  if (texts.length > 0) {
    rows.push({
      label: "Textos",
      lines: texts.flatMap((t) =>
        wrap(
          `“${t.box.text}” · ${t.fontName} · ${t.box.colorHex.toUpperCase()}`,
        ),
      ),
    });
  }
  rows.push({
    label: "Impressão",
    lines: wrap(
      `${sheetCount} ${sheetCount === 1 ? "folha" : "folhas"} ${spec.sheet}`,
    ),
  });
  return rows;
}

function thumbHeight(piece: PreparedPiece): Mm {
  const { printBox } = piece.geometry;
  return (THUMB_WIDTH * printBox.height) / printBox.width;
}

function drawThumb(
  canvas: Canvas,
  piece: PreparedPiece,
  x: Mm,
  y: Mm,
  caption: string,
): void {
  const { printBox, trimBox } = piece.geometry;
  const s = THUMB_WIDTH / printBox.width;
  canvas.withState(() => {
    canvas.transform({ a: s, b: 0, c: 0, d: s, e: x, f: y });
    drawPiece(canvas, piece);
    canvas.strokeRect(trimBox, "#ffffff", 0.5 / s / 2, 1 / s);
    canvas.strokeRect(printBox, "#999999", 0.2 / s);
  });
  const style: TextStyle = { size: 2.6, color: GRAY };
  const w = canvas.textWidth(caption, style);
  canvas.text(
    caption,
    x + (THUMB_WIDTH - w) / 2,
    y + thumbHeight(piece) + 3.5,
    style,
  );
}

function drawWarningIcon(canvas: Canvas, x: Mm, baseline: Mm): void {
  const size = 3;
  const top = baseline - size + 0.3;
  canvas.fillPath(
    [
      { op: "M", x: x + size / 2, y: top },
      { op: "L", x: x + size, y: top + size * 0.9 },
      { op: "L", x, y: top + size * 0.9 },
      { op: "Z" },
    ],
    WARN,
  );
  canvas.fillRect(
    { x: x + size / 2 - 0.15, y: top + 0.9, width: 0.3, height: 1.1 },
    "#ffffff",
  );
  canvas.fillRect(
    { x: x + size / 2 - 0.15, y: top + 2.25, width: 0.3, height: 0.3 },
    "#ffffff",
  );
}

/** Desenha a ficha do pedido; devolve o número de páginas usadas. */
export function drawOrderSheet(
  canvas: Canvas,
  order: OrderInfo,
  items: PreparedItem[],
): number {
  let pages = 0;
  let y = 0;

  const newPage = (continuation: boolean) => {
    canvas.addPage(PAGE);
    pages++;
    y = MARGIN;
    const title = continuation
      ? "Ficha do pedido (continuação)"
      : "Ficha do pedido";
    canvas.text(title, MARGIN, y + 6, { size: 7, bold: true });
    const num = `#${order.number}`;
    const numStyle: TextStyle = { size: 7, bold: true };
    canvas.text(
      num,
      PAGE.width - MARGIN - canvas.textWidth(num, numStyle),
      y + 6,
      numStyle,
    );
    y += 9;
    if (order.storeName) {
      canvas.text(order.storeName, MARGIN, y + 3, { size: 3.4, color: GRAY });
      y += 5;
    }
    const footer =
      "Imprima as folhas de impressão em tamanho real (100%), sem “Ajustar à página”.";
    canvas.text(footer, MARGIN, PAGE.height - MARGIN, {
      size: 2.6,
      color: GRAY,
    });
  };

  const divider = () => {
    canvas.strokeSegments(
      [{ x1: MARGIN, y1: y, x2: MARGIN + CONTENT_WIDTH, y2: y }],
      LINE,
      0.3,
    );
  };

  newPage(false);

  // Dados do pedido em duas colunas.
  const totalSheets = items.reduce((n, i) => n + i.sheets.length, 0);
  const info: [string, string][] = [
    ["Data", formatDateTime(order.createdAt)],
    ["Cliente", order.customerName],
    ["WhatsApp", order.customerWhatsapp],
    ["Total", formatBrl(order.totalCents)],
    ["Itens", String(items.length)],
    ["Folhas de impressão", String(totalSheets)],
  ];
  const colWidth = CONTENT_WIDTH / 2;
  info.forEach(([label, value], i) => {
    const x = MARGIN + (i % 2) * colWidth;
    const rowY = y + Math.floor(i / 2) * 10;
    canvas.text(label, x, rowY + 3, labelStyle);
    canvas.text(
      canvas.ellipsize(value, colWidth - 4, { size: 4 }),
      x,
      rowY + 8,
      {
        size: 4,
      },
    );
  });
  y += Math.ceil(info.length / 2) * 10 + 3;
  divider();
  y += 6;

  items.forEach((item, index) => {
    const rows = itemRows(canvas, item);
    const detailsHeight = rows.reduce(
      (h, r) => h + r.lines.length * LINE_HEIGHT + 1,
      0,
    );
    const thumbsHeight =
      Math.max(thumbHeight(item.front), thumbHeight(item.back)) + 5;
    const warnLines = item.warnings.map((w) =>
      canvas.wrap(w, CONTENT_WIDTH - 6, warnStyle),
    );
    const warnHeight =
      warnLines.reduce((h, l) => h + l.length * LINE_HEIGHT, 0) +
      (warnLines.length ? 2 : 0);
    const blockHeight =
      8 + Math.max(detailsHeight, thumbsHeight) + warnHeight + 4;
    if (y + blockHeight > BOTTOM && y > MARGIN + 20) newPage(true);

    const title = `Item ${index + 1} de ${items.length} · ${item.input.productName}`;
    canvas.text(
      canvas.ellipsize(title, CONTENT_WIDTH, { size: 4.6, bold: true }),
      MARGIN,
      y + 4,
      {
        size: 4.6,
        bold: true,
      },
    );
    y += 8;
    const top = y;
    drawThumb(canvas, item.front, MARGIN, top, "Frente");
    drawThumb(
      canvas,
      item.back,
      MARGIN + THUMB_WIDTH + THUMB_GAP,
      top,
      "Verso",
    );
    let ry = top;
    for (const row of rows) {
      canvas.text(
        canvas.ellipsize(row.label, LABEL_WIDTH - 2, labelStyle),
        DETAILS_X,
        ry + 3.2,
        labelStyle,
      );
      for (const line of row.lines) {
        canvas.text(line, VALUE_X, ry + 3.2, valueStyle);
        ry += LINE_HEIGHT;
      }
      ry += 1;
    }
    y = top + Math.max(detailsHeight, thumbsHeight) + 2;
    for (const lines of warnLines) {
      lines.forEach((line, i) => {
        if (i === 0) drawWarningIcon(canvas, MARGIN, y + 3.2);
        canvas.text(line, MARGIN + 5, y + 3.2, warnStyle);
        y += LINE_HEIGHT;
      });
    }
    y += warnLines.length ? 2 : 0;
    divider();
    y += 6;
  });
  return pages;
}
