import {
  MAX_TEXT_BOXES,
  MIN_FONT_SIZE_MM,
  pieceGeometry,
  rectBottom,
  rectRight,
  textBoxHeight,
} from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  type EditContext,
  editDesign,
  initHistory,
  MAX_FONT_SIZE,
  MIN_BOX_WIDTH,
  newTextBox,
  pushHistory,
  redo,
  scaleTextSize,
  undo,
} from "./state";
import { box, design, FONTS, fontFor, SPEC } from "./test-fixtures";

const geometry = pieceGeometry(SPEC, "front");
const ctx: EditContext = { geometry, fontFor };
const safe = geometry.safeBox;

function expectInsideSafe(d: ReturnType<typeof design>) {
  for (const b of d.textBoxes) {
    const font = FONTS[b.fontId];
    if (!font) throw new Error("fonte de teste");
    const h = textBoxHeight(b, font);
    expect(b.x).toBeGreaterThanOrEqual(safe.x - 1e-9);
    expect(b.y).toBeGreaterThanOrEqual(safe.y - 1e-9);
    expect(b.x + b.width).toBeLessThanOrEqual(rectRight(safe) + 1e-9);
    expect(b.y + h).toBeLessThanOrEqual(rectBottom(safe) + 1e-9);
  }
}

describe("editDesign", () => {
  it("adiciona caixas até o máximo e recusa a próxima", () => {
    let d = design([]);
    for (let i = 0; i < MAX_TEXT_BOXES; i++) {
      const next = editDesign(
        d,
        {
          type: "add",
          box: newTextBox(d, ctx, { id: `b${i}`, fontId: "platform:noto" }),
        },
        ctx,
      );
      expect(next).not.toBe(d);
      d = next;
    }
    expect(d.textBoxes).toHaveLength(MAX_TEXT_BOXES);
    const refused = editDesign(
      d,
      { type: "add", box: box({ id: "extra" }) },
      ctx,
    );
    expect(refused).toBe(d);
    expectInsideSafe(d);
  });

  it("recusa id repetido e remove por id", () => {
    const d = design();
    expect(editDesign(d, { type: "add", box: box() }, ctx)).toBe(d);
    const removed = editDesign(d, { type: "remove", id: "nome" }, ctx);
    expect(removed.textBoxes).toHaveLength(0);
    expect(editDesign(removed, { type: "remove", id: "nome" }, ctx)).toBe(
      removed,
    );
  });

  it("mover prende a caixa na área segura (inclui área do arame)", () => {
    const d = design();
    const left = editDesign(d, { type: "move", id: "nome", x: 0, y: 0 }, ctx);
    expect(left.textBoxes[0]?.x).toBeCloseTo(safe.x);
    expect(left.textBoxes[0]?.y).toBeCloseTo(safe.y);
    // A área do arame (esquerda) recua mais que a margem.
    expect(safe.x).toBeCloseTo(SPEC.wrap + SPEC.bindingZone);
    const far = editDesign(
      d,
      { type: "move", id: "nome", x: 999, y: 999 },
      ctx,
    );
    expectInsideSafe(far);
  });

  it("aumentar a fonte reposiciona para caber", () => {
    const d = design([box({ y: 200 })]);
    const next = editDesign(
      d,
      { type: "update", id: "nome", patch: { fontSize: 30 } },
      ctx,
    );
    expect(next.textBoxes[0]?.fontSize).toBe(30);
    expectInsideSafe(next);
  });

  it("redimensiona pela direita e pela esquerda respeitando mínimo e limites", () => {
    const d = design();
    const wide = editDesign(
      d,
      { type: "resize", id: "nome", edge: "right", at: 999 },
      ctx,
    );
    expect(rectRight({ ...safe })).toBeCloseTo(
      (wide.textBoxes[0]?.x ?? 0) + (wide.textBoxes[0]?.width ?? 0),
    );
    const narrow = editDesign(
      d,
      { type: "resize", id: "nome", edge: "left", at: 999 },
      ctx,
    );
    expect(narrow.textBoxes[0]?.width).toBeCloseTo(MIN_BOX_WIDTH);
    const leftmost = editDesign(
      d,
      { type: "resize", id: "nome", edge: "left", at: -50 },
      ctx,
    );
    expect(leftmost.textBoxes[0]?.x).toBeCloseTo(safe.x);
    expect(
      (leftmost.textBoxes[0]?.x ?? 0) + (leftmost.textBoxes[0]?.width ?? 0),
    ).toBeCloseTo(140);
    expectInsideSafe(leftmost);
  });

  it("bloqueia digitação quando o texto não cabe nem no tamanho mínimo", () => {
    const d = design([box({ width: MIN_BOX_WIDTH, text: "Ana" })]);
    let current = d;
    let accepted = "Ana";
    for (const ch of " Clara Beatriz da Silva Albuquerque") {
      const next = editDesign(
        current,
        {
          type: "update",
          id: "nome",
          patch: { text: current.textBoxes[0]?.text + ch },
        },
        ctx,
      );
      if (next !== current) accepted += ch;
      current = next;
    }
    expect(accepted.length).toBeLessThan("Ana Clara Beatriz da Silva".length);
    // Apagar é sempre permitido.
    const shorter = editDesign(
      current,
      { type: "update", id: "nome", patch: { text: "A" } },
      ctx,
    );
    expect(shorter.textBoxes[0]?.text).toBe("A");
  });

  it("remove quebras de linha e limita o tamanho do texto", () => {
    const next = editDesign(
      design(),
      { type: "update", id: "nome", patch: { text: "Ana\nClara" } },
      ctx,
    );
    expect(next.textBoxes[0]?.text).toBe("Ana Clara");
  });

  it("ajuste do fundo é limitado para nunca deixar área sem imagem", () => {
    const next = editDesign(
      design(),
      {
        type: "background-adjust",
        adjust: { zoom: 0.5, offsetX: 500, offsetY: -500 },
      },
      ctx,
    );
    const bg = next.background;
    if (bg.kind !== "art") throw new Error("esperava arte");
    expect(bg.adjust?.zoom).toBe(1);
    // cover-fit com proporção diferente: só sobra folga num eixo.
    expect(Math.abs(bg.adjust?.offsetX ?? 0)).toBeLessThan(10);
    expect(Math.abs(bg.adjust?.offsetY ?? 0)).toBeLessThan(10);
  });

  it("trocar o fundo por upload normaliza o enquadramento", () => {
    const next = editDesign(
      design(),
      {
        type: "background-set",
        background: {
          kind: "upload",
          uploadId: "up-1",
          pixelSize: { width: 1000, height: 1000 },
        },
      },
      ctx,
    );
    expect(next.background).toMatchObject({
      kind: "upload",
      adjust: { zoom: 1, offsetX: 0, offsetY: 0 },
    });
  });
});

describe("histórico", () => {
  it("desfaz, refaz e agrupa por chave", () => {
    let h = initHistory("a");
    h = pushHistory(h, "ab", "typing");
    h = pushHistory(h, "abc", "typing");
    h = pushHistory(h, "abc!", null);
    expect(h.past).toEqual(["a", "abc"]);
    h = undo(h);
    expect(h.present).toBe("abc");
    h = undo(h);
    expect(h.present).toBe("a");
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe("abc");
    h = pushHistory(h, "x");
    expect(h.future).toEqual([]);
  });
});

describe("scaleTextSize", () => {
  const start = { fontSize: 10, width: 40 };

  it("letra e caixa crescem e diminuem pela mesma proporção", () => {
    expect(scaleTextSize(start, 1.5, 200)).toEqual({ fontSize: 15, width: 60 });
    expect(scaleTextSize(start, 0.5, 200)).toEqual({ fontSize: 5, width: 20 });
  });

  it("arredonda a letra a 0,1 mm", () => {
    expect(scaleTextSize(start, 1.234, 200).fontSize).toBe(12.3);
  });

  it("não passa do máximo nem do mínimo legível, e a caixa para junto", () => {
    expect(scaleTextSize(start, 10, 1000)).toEqual({
      fontSize: MAX_FONT_SIZE,
      width: 40 * (MAX_FONT_SIZE / 10),
    });
    const small = scaleTextSize({ fontSize: 10, width: 80 }, 0.01, 200);
    expect(small.fontSize).toBe(MIN_FONT_SIZE_MM);
    expect(small.width).toBeCloseTo(80 * (MIN_FONT_SIZE_MM / 10));
  });

  it("a caixa não passa da área segura, mas a letra continua crescendo", () => {
    expect(scaleTextSize(start, 2, 50)).toEqual({ fontSize: 20, width: 50 });
  });

  it("a caixa não fica mais estreita que o mínimo", () => {
    expect(scaleTextSize({ fontSize: 10, width: 14 }, 0.5, 200).width).toBe(
      MIN_BOX_WIDTH,
    );
  });

  it("proporção inválida não muda nada", () => {
    expect(scaleTextSize(start, Number.NaN, 200)).toEqual(start);
    expect(scaleTextSize(start, 0, 200)).toEqual(start);
  });
});
