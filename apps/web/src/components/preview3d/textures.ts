"use client";
// Texturas do caderno 3D, todas geradas em canvas: capa/contracapa (da prévia 2D, área de corte, com
// os furos do wire-o), página dupla (imagem do miolo ou pautada genérica) e bordas das folhas.

import type { CoverDesign, PieceSide, PrintSpec } from "@capaki/print-engine";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type {
  FontOption,
  ImageRef,
  InsideLayer,
} from "@/components/editor/contract";
import { loadImage } from "@/components/editor/images";
import { renderCoverImage } from "@/components/editor/render";
import type { BookDims } from "./book-geometry";

function newCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function makeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Furos do wire-o (só no 3D, nunca no PDF): retângulos escuros junto à borda da lombada. */
function drawHoles(
  ctx: CanvasRenderingContext2D,
  dims: BookDims,
  pxPerMm: number,
  edge: "left" | "right",
) {
  ctx.save();
  ctx.fillStyle = "rgba(20,20,24,0.78)";
  const w = 3.2 * pxPerMm;
  const h = 2.6 * pxPerMm;
  const cx =
    edge === "left"
      ? dims.holeInset * pxPerMm
      : (dims.P - dims.holeInset) * pxPerMm;
  for (const y of dims.loops) {
    const cy = (dims.L / 2 - y) * pxPerMm;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Converte a imagem da peça (vertical, como impressa) para o referencial local do livro: com arame no topo
 * o livro local é girado −90° em z, então a imagem entra girada +90°.
 */
function toLocal(
  piece: HTMLCanvasElement,
  spec: PrintSpec,
  dims: BookDims,
  pxPerMm: number,
  mount: PieceSide,
  out: HTMLCanvasElement,
): HTMLCanvasElement {
  out.width = Math.round(dims.P * pxPerMm);
  out.height = Math.round(dims.L * pxPerMm);
  const ctx = out.getContext("2d");
  if (!ctx) return out;
  ctx.save();
  if (spec.bindingSide === "top") {
    // Frente: imagem girada 90° anti-horário. Contracapa (vista por trás, face −z): horário.
    if (mount === "front") {
      ctx.translate(0, out.height);
      ctx.rotate(-Math.PI / 2);
    } else {
      ctx.translate(out.width, 0);
      ctx.rotate(Math.PI / 2);
    }
  }
  ctx.drawImage(piece, 0, 0);
  ctx.restore();
  // Frente: lombada à esquerda da textura. Contracapa (face −z, u=0 em +x): a lombada fica à direita,
  // exatamente como a peça impressa vista por fora.
  drawHoles(ctx, dims, pxPerMm, mount === "front" ? "left" : "right");
  return out;
}

/** Textura da frente/contracapa, atualizada ao vivo (com atraso para não travar a digitação). */
export function useCoverTexture(input: {
  spec: PrintSpec;
  design: CoverDesign;
  fonts: FontOption[];
  images: Record<string, ImageRef>;
  side: PieceSide;
  dims: BookDims;
  maxPx: number;
  onUpdate: () => void;
  delayMs?: number;
  /** Montagem no livro (padrão: a própria peça). "front" = vista como folha, lombada à esquerda. */
  mount?: PieceSide;
  /** false: não renderiza (a peça não aparece). */
  enabled?: boolean;
}): THREE.CanvasTexture | null {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  const pieceCanvas = useRef<HTMLCanvasElement | null>(null);
  const localCanvas = useRef<HTMLCanvasElement | null>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const { spec, design, fonts, images, side, dims, maxPx, onUpdate } = input;
  const delay = input.delayMs ?? 250;
  const mount = input.mount ?? side;
  const enabled = input.enabled ?? true;
  const first = useRef(true);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const run = async () => {
      const pxPerMm = maxPx / Math.max(dims.P, dims.L);
      pieceCanvas.current ??= document.createElement("canvas");
      const piece = await renderCoverImage({
        spec,
        design,
        fonts,
        images,
        side,
        pxPerMm,
        crop: "trim",
        canvas: pieceCanvas.current,
      });
      if (cancelled) return;
      const prev = textureRef.current;
      const sameSize =
        prev &&
        localCanvas.current &&
        localCanvas.current.width === Math.round(dims.P * pxPerMm) &&
        localCanvas.current.height === Math.round(dims.L * pxPerMm);
      if (!sameSize) localCanvas.current = document.createElement("canvas");
      const local = toLocal(
        piece,
        spec,
        dims,
        pxPerMm,
        mount,
        localCanvas.current ?? newCanvas(1, 1),
      );
      if (prev && sameSize) {
        prev.needsUpdate = true;
      } else {
        prev?.dispose();
        const t = makeTexture(local);
        textureRef.current = t;
        setTexture(t);
      }
      onUpdate();
    };
    const wait = first.current ? 0 : delay;
    first.current = false;
    const timer = window.setTimeout(() => {
      run().catch(() => {});
    }, wait);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    spec,
    design,
    fonts,
    images,
    side,
    mount,
    enabled,
    dims,
    maxPx,
    delay,
    onUpdate,
  ]);

  useEffect(
    () => () => {
      textureRef.current?.dispose();
      textureRef.current = null;
    },
    [],
  );
  return texture;
}

/** Página dupla pautada genérica (quando a vendedora não subiu a imagem do miolo). */
function linedSpread(dims: BookDims, px: number): HTMLCanvasElement {
  const pxPerMm = px / (2 * dims.P);
  const c = newCanvas(2 * dims.P * pxPerMm, dims.L * pxPerMm);
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, c.width, c.height);
  for (const page of [0, 1]) {
    const x0 = page * dims.P * pxPerMm;
    const inner = page === 0 ? dims.P - 14 : 14; // margem junto ao arame
    ctx.strokeStyle = "rgba(91,141,190,0.7)";
    ctx.lineWidth = Math.max(1.5, 0.3 * pxPerMm);
    for (let y = 26; y < dims.L - 10; y += 7) {
      ctx.beginPath();
      ctx.moveTo(x0 + 10 * pxPerMm, y * pxPerMm);
      ctx.lineTo(x0 + (dims.P - 10) * pxPerMm, y * pxPerMm);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(225,90,110,0.5)";
    ctx.beginPath();
    ctx.moveTo(x0 + inner * pxPerMm, 12 * pxPerMm);
    ctx.lineTo(x0 + inner * pxPerMm, (dims.L - 8) * pxPerMm);
    ctx.stroke();
  }
  // sombra suave no meio (lombada)
  const mid = dims.P * pxPerMm;
  const g = ctx.createLinearGradient(
    mid - 12 * pxPerMm,
    0,
    mid + 12 * pxPerMm,
    0,
  );
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.5, "rgba(0,0,0,0.12)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(mid - 12 * pxPerMm, 0, 24 * pxPerMm, c.height);
  return c;
}

/**
 * Metades esquerda/direita da página dupla. Com arame no topo, as páginas ficam uma acima da outra;
 * o canvas é girado como a capa.
 */
export function useSpreadTextures(
  url: string | null | undefined,
  dims: BookDims,
  topBinding: boolean,
  maxPx: number,
  onUpdate: () => void,
): { left: THREE.CanvasTexture; right: THREE.CanvasTexture } | null {
  const [pair, setPair] = useState<{
    left: THREE.CanvasTexture;
    right: THREE.CanvasTexture;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let made: { left: THREE.CanvasTexture; right: THREE.CanvasTexture } | null =
      null;
    const build = (spread: CanvasImageSource, w: number, h: number) => {
      // Imagem em pé (uma página só): a mesma página dos dois lados.
      const single = w < h * 1.1;
      const half = (side: 0 | 1) => {
        const pxPerMm = maxPx / Math.max(dims.P, dims.L);
        const page = newCanvas(dims.P * pxPerMm, dims.L * pxPerMm);
        const ctx = page.getContext("2d");
        if (!ctx) return page;
        // Página vertical: metade da imagem dupla.
        const src = newCanvas(dims.P * pxPerMm, dims.L * pxPerMm);
        const sctx = src.getContext("2d");
        sctx?.drawImage(
          spread,
          single ? 0 : (side * w) / 2,
          0,
          single ? w : w / 2,
          h,
          0,
          0,
          src.width,
          src.height,
        );
        ctx.save();
        if (topBinding) {
          ctx.translate(0, page.height);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(src, 0, 0, page.height, page.width);
        } else ctx.drawImage(src, 0, 0);
        ctx.restore();
        return page;
      };
      made = { left: makeTexture(half(0)), right: makeTexture(half(1)) };
      setPair(made);
      onUpdate();
    };
    const generic = () => {
      const c = linedSpread(
        topBinding ? { ...dims, P: dims.L, L: dims.P } : dims,
        maxPx * 2,
      );
      build(c, c.width, c.height);
    };
    if (url)
      loadImage(url)
        .then((img) => {
          if (!cancelled) build(img, img.naturalWidth, img.naturalHeight);
        })
        .catch(() => !cancelled && generic());
    else generic();
    return () => {
      cancelled = true;
      made?.left.dispose();
      made?.right.dispose();
    };
  }, [url, dims, topBinding, maxPx, onUpdate]);
  return pair;
}

/** Bordas das folhas do miolo (listras finas). */
export function pageEdgeTexture(vertical: boolean): THREE.CanvasTexture {
  const c = newCanvas(vertical ? 128 : 8, vertical ? 8 : 128);
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f7f3ea";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(120,110,95,0.35)";
    for (let i = 0; i < 128; i += 3) {
      if (vertical) ctx.fillRect(i, 0, 1, c.height);
      else ctx.fillRect(0, i, c.width, 1);
    }
  }
  const t = makeTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * Folha em pé (largura × altura como impressa) desenhada por `draw` e levada ao referencial local do
 * livro (com arame no topo, girada como a capa), com os furos do arame.
 */
function pageCanvas(
  dims: BookDims,
  topBinding: boolean,
  maxPx: number,
  draw: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    k: number,
  ) => void,
): HTMLCanvasElement {
  const k = maxPx / Math.max(dims.P, dims.L);
  const wMm = topBinding ? dims.L : dims.P;
  const hMm = topBinding ? dims.P : dims.L;
  const src = newCanvas(wMm * k, hMm * k);
  const sctx = src.getContext("2d");
  if (sctx) draw(sctx, wMm, hMm, k);
  const page = newCanvas(dims.P * k, dims.L * k);
  const ctx = page.getContext("2d");
  if (!ctx) return page;
  ctx.save();
  if (topBinding) {
    ctx.translate(0, page.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  drawHoles(ctx, dims, k, "left");
  return page;
}

/** Envelope canguru: folha kraft com o bolso na metade de baixo. */
function drawEnvelope(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  k: number,
) {
  ctx.fillStyle = "#d9c3a0";
  ctx.fillRect(0, 0, w * k, h * k);
  const top = h * 0.5;
  // Sombra que o bolso faz na folha.
  ctx.fillStyle = "rgba(60,40,20,0.18)";
  ctx.beginPath();
  ctx.moveTo(0, (top - 2) * k);
  ctx.quadraticCurveTo((w / 2) * k, (top + 14) * k, w * k, (top - 2) * k);
  ctx.lineTo(w * k, h * k);
  ctx.lineTo(0, h * k);
  ctx.fill();
  // Bolso, com a boca em curva.
  ctx.fillStyle = "#cbb088";
  ctx.beginPath();
  ctx.moveTo(0, top * k);
  ctx.quadraticCurveTo((w / 2) * k, (top + 16) * k, w * k, top * k);
  ctx.lineTo(w * k, h * k);
  ctx.lineTo(0, h * k);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = Math.max(1, 0.5 * k);
  ctx.setLineDash([2.2 * k, 1.6 * k]);
  ctx.beginPath();
  ctx.moveTo(4 * k, (top + 3) * k);
  ctx.quadraticCurveTo((w / 2) * k, (top + 19) * k, (w - 4) * k, (top + 3) * k);
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * Calendário do ano, estilizado e sem texto (o texto do 3D/editor nunca usa o motor do navegador):
 * faixa do ano, 12 meses em 3 × 4, cada um com a faixa do nome e os dias na posição real da semana.
 */
function drawCalendar(year: number) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number, k: number) => {
    ctx.fillStyle = "#fffdf8";
    ctx.fillRect(0, 0, w * k, h * k);
    const left = 14; // margem junto ao arame
    const right = 8;
    const mid = (left + w - right) / 2;
    ctx.fillStyle = "#3b3530";
    ctx.fillRect((mid - 14) * k, 12 * k, 28 * k, 5 * k);
    ctx.fillStyle = "#cdbfb2";
    ctx.fillRect((mid - 20) * k, 21 * k, 40 * k, 1.6 * k);
    const gridTop = 30;
    const cols = 3;
    const rows = 4;
    const cw = (w - left - right) / cols;
    const ch = (h - gridTop - 8) / rows;
    for (let m = 0; m < 12; m++) {
      const x0 = left + (m % cols) * cw;
      const y0 = gridTop + Math.floor(m / cols) * ch;
      ctx.fillStyle = "#b5546a";
      ctx.fillRect((x0 + 2) * k, (y0 + 1) * k, cw * 0.45 * k, 2.2 * k);
      const first = new Date(year, m, 1).getDay();
      const days = new Date(year, m + 1, 0).getDate();
      const dw = (cw - 4) / 7;
      const dh = (ch - 7) / 6;
      const r = Math.min(dw, dh) * 0.28;
      for (let d = 1; d <= days; d++) {
        const cell = first + d - 1;
        ctx.fillStyle = cell % 7 === 0 ? "#d48a9b" : "#8f857b";
        ctx.beginPath();
        ctx.arc(
          (x0 + 2 + (cell % 7) * dw + dw / 2) * k,
          (y0 + 6 + Math.floor(cell / 7) * dh + dh / 2) * k,
          r * k,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  };
}

/** Agenda vendida a partir de setembro já é a do ano seguinte. */
function calendarYear(now: Date): number {
  return now.getFullYear() + (now.getMonth() >= 8 ? 1 : 0);
}

/** Frente das folhas especiais desenhadas no 3D (envelope canguru e calendário). */
export function layerTexture(
  kind: Exclude<InsideLayer["kind"], "back_cover">,
  dims: BookDims,
  topBinding: boolean,
  maxPx: number,
): THREE.CanvasTexture {
  const draw =
    kind === "envelope" ? drawEnvelope : drawCalendar(calendarYear(new Date()));
  return makeTexture(pageCanvas(dims, topBinding, maxPx, draw));
}

/**
 * Arte do envelope estampado (frente do bolso). Com arame em cima o livro inteiro gira -90°, então a
 * textura gira junto ao contrário para a arte continuar de pé.
 */
export function useEnvelopeTexture(
  url: string | null | undefined,
  topBinding: boolean,
  onUpdate: () => void,
): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) {
      setTexture(null);
      return;
    }
    let cancelled = false;
    let made: THREE.Texture | null = null;
    loadImage(url)
      .then((img) => {
        if (cancelled) return;
        made = new THREE.Texture(img);
        made.colorSpace = THREE.SRGBColorSpace;
        made.anisotropy = 4;
        made.center.set(0.5, 0.5);
        made.rotation = topBinding ? Math.PI / 2 : 0;
        made.needsUpdate = true;
        setTexture(made);
        onUpdate();
      })
      .catch(() => !cancelled && setTexture(null));
    return () => {
      cancelled = true;
      made?.dispose();
    };
  }, [url, topBinding, onUpdate]);
  return texture;
}
