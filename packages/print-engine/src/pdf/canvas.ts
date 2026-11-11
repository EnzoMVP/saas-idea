// Documento PDF (PDFKit) com páginas em mm. Único ponto de conversão mm → pt: cada página começa
// com `scale(72/25,4)`, e o PDFKit já inverte o eixo y (origem no canto superior esquerdo). Daí em
// diante tudo — imagens, caminhos, texto — é desenhado em mm, y para baixo, igual ao editor.

import { Buffer } from "node:buffer";
import PDFDocument from "pdfkit";
import type { Segment } from "../marks";
import type { Matrix } from "../rect";
import { loadFont, type PrintFont } from "../text/font";
import type { LinearGradient } from "../text/gradient";
import type { PathCommand } from "../text/path";
import type { Mm, Rect, Size } from "../types";
import { mmToPt } from "../units";
import type { OpenedImage } from "./pdfkit-augment";
import type { Bytes, UiFonts } from "./types";

const MM_TO_PT = mmToPt(1);
const UI_REGULAR = "ui-regular";
const UI_BOLD = "ui-bold";

export interface TextStyle {
  size: Mm;
  bold?: boolean;
  color?: string;
}

export interface Canvas {
  doc: PDFKit.PDFDocument;
  /** Adiciona uma página do tamanho dado (mm), já em unidades de mm. */
  addPage(size: Size): void;
  /** Imagem embutida uma única vez por documento, reaproveitada em todas as peças. */
  image(key: string): OpenedImage;
  withState(fn: () => void): void;
  transform(m: Matrix): void;
  clipRect(r: Rect): void;
  fillPath(commands: PathCommand[], color: string, opacity?: number): void;
  /** Preenche com degradê linear (coordenadas em mm, as mesmas dos comandos). */
  fillPathGradient(commands: PathCommand[], gradient: LinearGradient): void;
  fillRect(r: Rect, color: string, opacity?: number): void;
  strokeRect(r: Rect, color: string, width: Mm, dash?: Mm): void;
  strokeSegments(segments: Segment[], color: string, width: Mm): void;
  /** Texto na fonte da interface; `y` é a linha de base. Devolve a largura. */
  text(text: string, x: Mm, y: Mm, style: TextStyle): Mm;
  textWidth(text: string, style: TextStyle): Mm;
  /** Quebra em linhas que cabem em `width`. */
  wrap(text: string, width: Mm, style: TextStyle): string[];
  /** Corta com "…" para caber em `width`. */
  ellipsize(text: string, width: Mm, style: TextStyle): string;
  finish(): Promise<Uint8Array>;
}

function toBuffer(bytes: Bytes): Buffer {
  return bytes instanceof Uint8Array
    ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : Buffer.from(bytes);
}

/** Valida e normaliza cor `#rgb`/`#rrggbb` para `#rrggbb` (sRGB). */
export function normalizeHex(color: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m?.[1]) throw new Error(`print-engine: cor inválida "${color}"`);
  const hex = m[1];
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  return `#${full.toLowerCase()}`;
}

/** Número de componentes de cor de um JPEG (1 cinza, 3 RGB, 4 CMYK), lido do marcador SOF. */
export function jpegComponents(bytes: Uint8Array): number | null {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1] ?? 0;
    const length = ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0);
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) return bytes[i + 9] ?? null;
    i += 2 + length;
  }
  return null;
}

function checkImageBytes(key: string, bytes: Uint8Array): void {
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e;
  if (!isJpeg && !isPng) {
    throw new Error(`print-engine: imagem "${key}" não é JPEG nem PNG`);
  }
  if (isJpeg && jpegComponents(bytes) === 4) {
    throw new Error(
      `print-engine: imagem "${key}" está em CMYK; converta para sRGB antes`,
    );
  }
}

export interface CanvasOptions {
  title: string;
  uiFonts: UiFonts;
  images: Record<string, Bytes>;
}

export function createCanvas(options: CanvasOptions): Canvas {
  const doc = new PDFDocument({
    autoFirstPage: false,
    pdfVersion: "1.7",
    // PDF/A-2b: embute o perfil sRGB como OutputIntent e exige fontes embutidas (só usamos as nossas).
    subset: "PDF/A-2b",
    info: { Title: options.title, Creator: "Capricha", Producer: "Capricha" },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => {
      const out = Buffer.concat(chunks);
      resolve(new Uint8Array(out.buffer, out.byteOffset, out.byteLength));
    });
    doc.on("error", reject);
  });

  const regularBytes = toBuffer(options.uiFonts.regular);
  doc.registerFont(UI_REGULAR, regularBytes);
  doc.registerFont(UI_BOLD, toBuffer(options.uiFonts.bold));
  const uiFont: PrintFont = loadFont(regularBytes);
  const images = new Map<string, OpenedImage>();

  const clean = (text: string) =>
    [...text.replace(/\s+/g, " ")]
      .map((c) => (c === " " || uiFont.hasChar(c) ? c : "?"))
      .join("");
  const selectFont = (style: TextStyle) =>
    doc.font(style.bold ? UI_BOLD : UI_REGULAR).fontSize(style.size);
  const textWidth = (text: string, style: TextStyle) =>
    selectFont(style).widthOfString(clean(text));

  const tracePath = (commands: PathCommand[]) => {
    for (const c of commands) {
      if (c.op === "M") doc.moveTo(c.x, c.y);
      else if (c.op === "L") doc.lineTo(c.x, c.y);
      else if (c.op === "C")
        doc.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
      else doc.closePath();
    }
  };

  const canvas: Canvas = {
    doc,
    addPage(size) {
      doc.addPage({
        size: [mmToPt(size.width), mmToPt(size.height)],
        margin: 0,
      });
      doc.scale(MM_TO_PT);
    },
    image(key) {
      const cached = images.get(key);
      if (cached) return cached;
      const src = options.images[key];
      if (!src) throw new Error(`print-engine: imagem "${key}" não fornecida`);
      const buffer = toBuffer(src);
      checkImageBytes(key, buffer);
      const opened = doc.openImage(buffer);
      images.set(key, opened);
      return opened;
    },
    withState(fn) {
      doc.save();
      try {
        fn();
      } finally {
        doc.restore();
      }
    },
    transform(m) {
      doc.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    },
    clipRect(r) {
      doc.rect(r.x, r.y, r.width, r.height).clip();
    },
    fillPath(commands, color, opacity = 1) {
      if (commands.length === 0) return;
      canvas.withState(() => {
        tracePath(commands);
        doc.fillOpacity(opacity).fill(normalizeHex(color), "non-zero");
      });
    },
    fillPathGradient(commands, gradient) {
      if (commands.length === 0) return;
      canvas.withState(() => {
        tracePath(commands);
        const g = doc.linearGradient(
          gradient.x1,
          gradient.y1,
          gradient.x2,
          gradient.y2,
        );
        for (const s of gradient.stops)
          g.stop(s.offset, normalizeHex(s.colorHex));
        doc.fill(g, "non-zero");
      });
    },
    fillRect(r, color, opacity = 1) {
      canvas.withState(() => {
        doc
          .rect(r.x, r.y, r.width, r.height)
          .fillOpacity(opacity)
          .fill(normalizeHex(color));
      });
    },
    strokeRect(r, color, width, dash) {
      canvas.withState(() => {
        doc.lineWidth(width);
        if (dash) doc.dash(dash, { space: dash });
        doc.rect(r.x, r.y, r.width, r.height).stroke(normalizeHex(color));
      });
    },
    strokeSegments(segments, color, width) {
      if (segments.length === 0) return;
      canvas.withState(() => {
        doc.lineWidth(width).lineCap("butt");
        for (const s of segments) doc.moveTo(s.x1, s.y1).lineTo(s.x2, s.y2);
        doc.stroke(normalizeHex(color));
      });
    },
    text(text, x, y, style) {
      const t = clean(text);
      selectFont(style)
        .fillColor(normalizeHex(style.color ?? "#000000"))
        .text(t, x, y, { lineBreak: false, baseline: "alphabetic" });
      return doc.widthOfString(t);
    },
    textWidth,
    wrap(text, width, style) {
      const words = clean(text).split(" ").filter(Boolean);
      const lines: string[] = [];
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (textWidth(candidate, style) <= width || !line) {
          line = candidate;
        } else {
          lines.push(line);
          line = word;
        }
        // Palavra sozinha maior que a linha: quebra por caractere.
        while (textWidth(line, style) > width && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && textWidth(line.slice(0, cut), style) > width) cut--;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
      if (line) lines.push(line);
      return lines.length > 0 ? lines : [""];
    },
    ellipsize(text, width, style) {
      const t = clean(text);
      if (textWidth(t, style) <= width) return t;
      let end = t.length;
      while (end > 0 && textWidth(`${t.slice(0, end)}…`, style) > width) end--;
      return `${t.slice(0, end).trimEnd()}…`;
    },
    finish() {
      doc.end();
      return done;
    },
  };
  return canvas;
}
