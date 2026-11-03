// Linhas-guia de centralização + imã (mm). SPEC: capa dura 155×215, dobra 15, margem 5, arame à esquerda (15).
// trimBox = {15, 15, 155, 215}; safeBox (frente) = {30, 20, 135, 205}.
import { type PrintSpec, pieceGeometry } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  alignedLines,
  SNAP_TOLERANCE_PX,
  type SnapLine,
  snapLines,
  snapToCenter,
} from "./guides";
import { SPEC } from "./test-fixtures";

const front = pieceGeometry(SPEC, "front");
const lines = snapLines(front);
const safe = front.safeBox;
const at = (axis: "x" | "y", kind: SnapLine["kind"]) =>
  lines.find((l) => l.axis === axis && l.kind === kind)?.at;

describe("snapLines", () => {
  it("centro da capa (corte) e da área segura deslocada pelo arame", () => {
    expect(at("x", "cover")).toBe(92.5);
    expect(at("y", "cover")).toBe(122.5);
    expect(at("x", "safe")).toBe(97.5);
  });

  it("não duplica a linha quando o centro da área segura coincide com o da capa", () => {
    // Vertical: margem 5 em cima e embaixo → mesmo centro; só fica a linha da capa.
    expect(lines.filter((l) => l.axis === "y")).toHaveLength(1);
    expect(lines).toHaveLength(3);
  });

  it("sem faixa de arame maior que a margem: só as duas linhas da capa", () => {
    const spec: PrintSpec = { ...SPEC, bindingZone: 5 };
    const l = snapLines(pieceGeometry(spec, "front"));
    expect(l.map((x) => [x.axis, x.at, x.kind])).toEqual([
      ["x", 92.5, "cover"],
      ["y", 122.5, "cover"],
    ]);
  });

  it("contracapa: arame espelhado, centro seguro à esquerda do centro da capa", () => {
    const back = snapLines(pieceGeometry(SPEC, "back"));
    expect(back.find((l) => l.axis === "x" && l.kind === "safe")?.at).toBe(
      87.5,
    );
  });

  it("arame em cima: o centro seguro desloca na vertical", () => {
    const spec: PrintSpec = { ...SPEC, bindingSide: "top" };
    const l = snapLines(pieceGeometry(spec, "front"));
    expect(l.find((x) => x.axis === "y" && x.kind === "safe")?.at).toBe(127.5);
    expect(l.filter((x) => x.axis === "x")).toHaveLength(1);
  });

  it("linhas atravessam a capa inteira (corte)", () => {
    const v = lines.find((l) => l.axis === "x");
    const h = lines.find((l) => l.axis === "y");
    expect([v?.from, v?.to]).toEqual([15, 230]);
    expect([h?.from, h?.to]).toEqual([15, 170]);
  });
});

describe("snapToCenter", () => {
  const w = 40;
  const h = 10;
  // Caixa cujo centro está em (cx, cy).
  const centered = (cx: number, cy: number) => ({
    x: cx - w / 2,
    y: cy - h / 2,
    width: w,
    height: h,
  });

  it("encosta no centro da capa dentro da tolerância (nos dois eixos)", () => {
    const r = snapToCenter(centered(91.6, 123.3), lines, 1, safe);
    expect(r.x).toBeCloseTo(92.5 - w / 2, 10);
    expect(r.y).toBeCloseTo(122.5 - h / 2, 10);
    expect(r.lines.map((l) => `${l.axis}:${l.kind}`).sort()).toEqual([
      "x:cover",
      "y:cover",
    ]);
  });

  it("fora da tolerância não mexe e não mostra guia", () => {
    const r = snapToCenter(centered(60, 60), lines, 1, safe);
    expect(r.x).toBe(40);
    expect(r.y).toBe(55);
    expect(r.lines).toEqual([]);
  });

  it("exatamente na borda da tolerância ainda encosta", () => {
    const r = snapToCenter(centered(91.5, 60), lines, 1, safe);
    expect(r.x).toBeCloseTo(72.5, 10);
    expect(r.lines.map((l) => l.kind)).toEqual(["cover"]);
  });

  it("escolhe a linha mais próxima quando duas estão na tolerância", () => {
    // Centro em 95.5: capa a 3 mm, segura a 2 mm.
    const r = snapToCenter(centered(95.5, 60), lines, 3, safe);
    expect(r.x + w / 2).toBeCloseTo(97.5, 10);
    expect(r.lines.map((l) => l.kind)).toEqual(["safe"]);
    const r2 = snapToCenter(centered(94.4, 60), lines, 3, safe);
    expect(r2.x + w / 2).toBeCloseTo(92.5, 10);
    expect(r2.lines.map((l) => l.kind)).toEqual(["cover"]);
  });

  it("só um eixo encosta quando o outro está longe", () => {
    const r = snapToCenter(centered(140, 122), lines, 1, safe);
    expect(r.x).toBe(120);
    expect(r.y).toBeCloseTo(117.5, 10);
    expect(r.lines.map((l) => l.axis)).toEqual(["y"]);
  });

  it("a área segura vence o imã: caixa larga não sai dela e a guia some", () => {
    // Caixa de 130 mm cabe na área segura (135) só entre x 30 e 35; centro da capa (92.5) pediria x 27.5.
    const big = { x: 27, y: 50, width: 130, height: h };
    const r = snapToCenter(big, lines, 2, safe);
    expect(r.x).toBe(30);
    expect(r.lines.filter((l) => l.kind === "cover" && l.axis === "x")).toEqual(
      [],
    );
  });

  it("presa na área segura mesmo sem imã", () => {
    const r = snapToCenter(
      { x: 0, y: 500, width: w, height: h },
      lines,
      1,
      safe,
    );
    expect(r.x).toBe(30);
    expect(r.y).toBe(215);
    expect(r.lines).toEqual([]);
  });

  it("tolerância zero: só alinha quando já está exatamente no centro", () => {
    expect(snapToCenter(centered(92.6, 60), lines, 0, safe).lines).toEqual([]);
    expect(
      snapToCenter(centered(92.5, 60), lines, 0, safe).lines.map((l) => l.kind),
    ).toEqual(["cover"]);
  });

  it("tolerância em px vira mm pela escala do editor", () => {
    const scale = 2; // px por mm
    const tol = SNAP_TOLERANCE_PX / scale; // 3 mm
    expect(
      snapToCenter(centered(89.6, 60), lines, tol, safe).lines,
    ).toHaveLength(1);
    expect(
      snapToCenter(centered(89.4, 60), lines, tol, safe).lines,
    ).toHaveLength(0);
  });
});

describe("alignedLines", () => {
  it("detecta alinhamento com folga numérica", () => {
    const r = { x: 72.5 + 0.004, y: 117.5, width: 40, height: 10 };
    expect(alignedLines(r, lines)).toHaveLength(2);
    expect(alignedLines({ ...r, x: 73 }, lines)).toHaveLength(1);
  });
});
