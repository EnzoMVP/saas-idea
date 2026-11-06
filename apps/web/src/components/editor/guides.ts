// Guias de impressão desenhadas sobre a peça (mm): excesso (sangria/dobra), linha de corte, margem de
// segurança e área do arame. Puro — usado pelo editor (Konva) e pela prévia 2D (canvas).
// Também as linhas-guia de centralização (estilo Canva) com "imã" ao arrastar uma caixa de texto: só existem
// durante o arraste, no editor; nunca entram na prévia 2D, no 3D nem no PDF.

import {
  bindingEdge,
  clampRectInto,
  type Mm,
  type PieceGeometry,
  type PrintSpec,
  type Rect,
  rectBottom,
  rectRight,
} from "@capaki/print-engine";

export interface GuideShapes {
  /** Faixas entre a printBox e o corte (topo, base, esquerda, direita). */
  excessBands: Rect[];
  excessLabel: "sangria" | "dobra";
  trim: Rect;
  safe: Rect;
  binding: Rect;
  /** O rótulo da área do arame é escrito na vertical quando o arame é lateral. */
  bindingVertical: boolean;
}

export const GUIDE_COLORS = {
  excess: "rgba(255,255,255,0.55)",
  binding: "rgba(71,85,105,0.28)",
  trim: "rgba(15,23,42,0.75)",
  safe: "rgba(225,29,72,0.7)",
  label: "rgba(15,23,42,0.8)",
};

/**
 * Guias da cliente (loja): sem linhas de corte nem área segura — só as áreas restritas escurecidas,
 * com nomes que a cliente entende ("Perímetro do arame", "Esta parte vai para trás da agenda").
 * As marcas técnicas ficam no painel da vendedora.
 */
export const CUSTOMER_GUIDE_COLORS = {
  excess: "rgba(15,23,42,0.38)",
  binding: "rgba(15,23,42,0.3)",
  edge: "rgba(255,255,255,0.85)",
};

export function guideShapes(
  spec: PrintSpec,
  geometry: PieceGeometry,
): GuideShapes {
  const { printBox: p, trimBox: t } = geometry;
  const excessBands: Rect[] = [
    { x: p.x, y: p.y, width: p.width, height: t.y - p.y },
    {
      x: p.x,
      y: rectBottom(t),
      width: p.width,
      height: rectBottom(p) - rectBottom(t),
    },
    { x: p.x, y: t.y, width: t.x - p.x, height: t.height },
    {
      x: rectRight(t),
      y: t.y,
      width: rectRight(p) - rectRight(t),
      height: t.height,
    },
  ];
  return {
    excessBands,
    excessLabel: spec.coverType === "hard_wrap" ? "dobra" : "sangria",
    trim: t,
    safe: geometry.safeBox,
    binding: geometry.bindingBox,
    bindingVertical: bindingEdge(spec, geometry.side) !== "top",
  };
}

/** Nomes das áreas restritas para a cliente (loja). */
export function customerGuideLabels(
  spec: Pick<PrintSpec, "coverType">,
  ofThe: string,
): { binding: string; excess: string } {
  return {
    binding: "Perímetro do arame",
    excess:
      spec.coverType === "hard_wrap"
        ? `Esta parte vai para trás ${ofThe}`
        : "Esta parte é cortada",
  };
}

// ---------------------------------------------------------------------------------------------------------
// Linhas-guia de centralização + imã

/** Cor das linhas-guia de centralização (magenta, distinta das guias de impressão). */
export const SNAP_GUIDE_COLOR = "#d946ef";

/** Tolerância do imã em px de tela (convertida para mm pela escala do editor). */
export const SNAP_TOLERANCE_PX = 6;

/**
 * Eixo de centralização: `axis: "x"` é uma linha vertical em x = `at` (centro horizontal);
 * `axis: "y"` é uma linha horizontal em y = `at` (centro vertical). `from`/`to` é a extensão da linha.
 */
export interface SnapLine {
  axis: "x" | "y";
  at: Mm;
  from: Mm;
  to: Mm;
  /** Centro da capa (linha de corte) ou da área segura. */
  kind: "cover" | "safe";
}

/** Abaixo disso duas linhas são a mesma (evita guia duplicada quando a área segura é centrada). */
const SAME_LINE: Mm = 0.05;

/**
 * Centros da capa (trimBox) e da área segura (safeBox). Quando a área segura é deslocada pelo arame,
 * o centro dela vira uma segunda linha; se coincide com o centro da capa, fica só a da capa.
 */
export function snapLines(geometry: PieceGeometry): SnapLine[] {
  const t = geometry.trimBox;
  const s = geometry.safeBox;
  const lines: SnapLine[] = [];
  const add = (line: SnapLine) => {
    if (
      !lines.some(
        (l) => l.axis === line.axis && Math.abs(l.at - line.at) < SAME_LINE,
      )
    )
      lines.push(line);
  };
  for (const [r, kind] of [
    [t, "cover"],
    [s, "safe"],
  ] as const) {
    add({
      axis: "x",
      at: r.x + r.width / 2,
      from: t.y,
      to: rectBottom(t),
      kind,
    });
    add({
      axis: "y",
      at: r.y + r.height / 2,
      from: t.x,
      to: rectRight(t),
      kind,
    });
  }
  return lines;
}

export interface SnapResult {
  /** Posição final da caixa (canto superior esquerdo), já presa em `bounds`. */
  x: Mm;
  y: Mm;
  /** Linhas com as quais o centro da caixa está alinhado (para desenhar). */
  lines: SnapLine[];
}

/**
 * Imã de centralização: se o centro da caixa `rect` está a até `tolerance` mm de uma linha, encosta nela
 * (em cada eixo, a mais próxima). Depois prende a caixa em `bounds` (área segura); se a trava mover a
 * caixa para fora da linha, a guia não aparece.
 */
export function snapToCenter(
  rect: Rect,
  lines: readonly SnapLine[],
  tolerance: Mm,
  bounds: Rect,
): SnapResult {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const nearest = (axis: "x" | "y", c: Mm) => {
    let best: SnapLine | undefined;
    for (const l of lines) {
      if (l.axis !== axis) continue;
      const d = Math.abs(l.at - c);
      if (d <= tolerance && (!best || d < Math.abs(best.at - c))) best = l;
    }
    return best;
  };
  const sx = nearest("x", cx);
  const sy = nearest("y", cy);
  const snapped = clampRectInto(
    {
      ...rect,
      x: sx ? sx.at - rect.width / 2 : rect.x,
      y: sy ? sy.at - rect.height / 2 : rect.y,
    },
    bounds,
  );
  return {
    x: snapped.x,
    y: snapped.y,
    lines: alignedLines(snapped, lines),
  };
}

/** Linhas com as quais o centro de `rect` está alinhado (dentro de `epsilon` mm). */
export function alignedLines(
  rect: Rect,
  lines: readonly SnapLine[],
  epsilon: Mm = 0.01,
): SnapLine[] {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  return lines.filter(
    (l) => Math.abs(l.at - (l.axis === "x" ? cx : cy)) <= epsilon,
  );
}
