// Pôr um material da vendedora num produto que já existe (spec §6.4.1): o material entra com TODAS as
// cores (ou como opção, no miolo e no envelope estampado) e a vendedora tira depois o que não quiser.
// Puro: as Server Actions leem o produto, chamam `planMaterialForProduct` e gravam o resultado.
import type { WireSpec } from "@capaki/db/schema";
import {
  type BuiltGroup,
  type BuiltOption,
  isPrintedEnvelope,
  type Material,
} from "./materials";
import type { GroupInput } from "./product-input";

/** Materiais que viram opção da cliente (tamanho e tipo de capa viram tamanhos, com preço). */
export const OPTION_MATERIAL_KINDS = [
  "wire",
  "envelope",
  "bookmark",
  "elastic",
  "interior",
] as const;

export function isOptionMaterial(material: Material): boolean {
  return (OPTION_MATERIAL_KINDS as readonly string[]).includes(material.kind);
}

/** Nome curto do tipo de material, como a vendedora fala. */
export const MATERIAL_KIND_LABELS: Partial<Record<Material["kind"], string>> = {
  wire: "Arame",
  envelope: "Envelope canguru",
  bookmark: "Marca-página",
  elastic: "Elástico",
  interior: "Miolo",
};

/** O que o produto já tem, só o necessário para decidir. */
export interface ProductGroupSnapshot {
  id: string;
  kind: GroupInput["kind"];
  options: { name: string; wire: WireSpec | null }[];
}

export type MaterialPlan =
  /** O produto ainda não tem esse tipo de material: grupo novo com tudo. */
  | { kind: "new"; group: BuiltGroup }
  /** Já tem o grupo: entram só as opções que faltam. */
  | { kind: "append"; groupId: string; options: BuiltOption[] }
  /** Tudo do material já está no produto. */
  | { kind: "present" }
  /** Não combina com o produto (ex.: outro tipo de arame). */
  | { kind: "blocked"; reason: string };

/** Grupo (nome, tipo e opções) que o material vira, ou null se não vira opção. */
export function materialGroup(material: Material): BuiltGroup | null {
  switch (material.kind) {
    case "wire": {
      const wire: WireSpec | null = material.wire
        ? {
            style: material.wire.style,
            diameterMm: material.wire.diameterMm,
            pitchPerInch: material.wire.pitchPerInch,
          }
        : null;
      return {
        name: material.name,
        kind: "wire",
        options: material.colors.map((c) => ({
          name: c.name,
          colorHex: c.hex,
          wire,
        })),
      };
    }
    case "envelope":
      if (isPrintedEnvelope(material))
        return {
          name: "Envelope canguru",
          kind: "envelope",
          options: [
            {
              name: material.name,
              // A cor fica para as bordas do bolso no 3D; a arte vai na frente.
              colorHex: material.colors[0]?.hex ?? "#f7f7f7",
              patternImageKey: material.imageKey,
              themeId: material.themeId,
            },
          ],
        };
      return {
        name: material.name,
        kind: "envelope",
        options: material.colors.map((c) => ({
          name: c.name,
          colorHex: c.hex,
          themeId: material.themeId,
        })),
      };
    case "bookmark":
    case "elastic":
      return {
        name: material.name,
        kind: material.kind,
        options: material.colors.map((c) => ({
          name: c.name,
          colorHex: c.hex,
        })),
      };
    case "interior":
      return {
        name: "Miolo",
        kind: "interior",
        options: [
          {
            name: material.name,
            spreadImageKey: material.imageKey,
            interiorLayout: material.interiorLayout,
          },
        ],
      };
    default:
      return null;
  }
}

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

const sameWire = (a: WireSpec, b: WireSpec) =>
  a.style === b.style &&
  Math.abs(a.diameterMm - b.diameterMm) < 0.01 &&
  a.pitchPerInch === b.pitchPerInch;

/** Como o material entra no produto (grupo novo, só o que falta, nada a fazer ou não combina). */
export function planMaterialForProduct(
  material: Material,
  groups: readonly ProductGroupSnapshot[],
): MaterialPlan {
  const built = materialGroup(material);
  if (!built)
    return { kind: "blocked", reason: "Este material não vira opção." };
  if (built.options.length === 0)
    return { kind: "blocked", reason: "O material não tem cores." };
  const existing = groups.find((g) => g.kind === built.kind);

  if (built.kind === "wire") {
    // Um tipo de arame por produto: a área dele está no gabarito de todos os tamanhos.
    if (!existing)
      return {
        kind: "blocked",
        reason:
          "Este produto não tem arame (o arame entra ao criar o produto).",
      };
    const current = existing.options.find((o) => o.wire)?.wire;
    const spec = built.options[0]?.wire;
    if (current && spec && !sameWire(current, spec))
      return { kind: "blocked", reason: "Este produto usa outro arame." };
  }

  if (!existing) return { kind: "new", group: built };
  const missing = built.options.filter(
    (o) => !existing.options.some((e) => sameName(e.name, o.name)),
  );
  if (missing.length === 0) return { kind: "present" };
  return { kind: "append", groupId: existing.id, options: missing };
}
