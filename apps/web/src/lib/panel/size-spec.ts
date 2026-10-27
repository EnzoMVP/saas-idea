// Montagem e validação do gabarito (PrintSpec) de um tamanho de produto (spec §3.1, §3.5).
import {
  type CoverType,
  checkSheetFit,
  DEFAULT_SPEC,
  type PrintSpec,
  SIZE_PRESETS,
  type SizePreset,
} from "@capaki/print-engine";
import { z } from "zod";

export const COVER_TYPES: readonly CoverType[] = [
  "flexible",
  "hard_flush",
  "hard_wrap",
];

/** Rótulo curto + explicação para a vendedora escolher o tipo de capa. */
export const COVER_TYPE_OPTIONS: Record<
  CoverType,
  { label: string; hint: string }
> = {
  flexible: {
    label: "Capa flexível",
    hint: "Papel mais grosso, sem papelão. Sangria de 3 mm.",
  },
  hard_flush: {
    label: "Capa dura com adesivo rente",
    hint: "Adesivo colado no papelão, cortado no tamanho. Sangria de 3 mm.",
  },
  hard_wrap: {
    label: "Capa dura com dobra",
    hint: "A impressão dobra em volta do papelão. Dobra de 15 mm.",
  },
};

export function findPreset(key: string | null | undefined): SizePreset | null {
  return SIZE_PRESETS.find((p) => p.key === key) ?? null;
}

/** Gabarito padrão a partir de um preset, já na folha certa (A4 ou A3). */
export function specFromPreset(
  preset: SizePreset,
  coverType: CoverType,
): PrintSpec {
  return resolveSheet({
    ...DEFAULT_SPEC,
    trimWidth: preset.trimWidth,
    trimHeight: preset.trimHeight,
    coverType,
  }).spec;
}

export type SheetFitResult =
  /** Cabe na folha escolhida. */
  | { status: "fits"; spec: PrintSpec }
  /** Não cabia em A4; trocamos para A3 automaticamente. */
  | { status: "switched"; spec: PrintSpec; from: "A4"; to: "A3" }
  /** Não cabe nem em A3: o gabarito precisa mudar. */
  | { status: "too_big"; spec: PrintSpec };

/** Aplica a regra "peça + marcas não cabe → exige A3" (spec §3.5). */
export function resolveSheet(spec: PrintSpec): SheetFitResult {
  const fit = checkSheetFit(spec);
  if (fit.fits) return { status: "fits", spec };
  if (fit.suggestedSheet === "A3" && spec.sheet === "A4") {
    return {
      status: "switched",
      spec: { ...spec, sheet: "A3" },
      from: "A4",
      to: "A3",
    };
  }
  return { status: "too_big", spec };
}

export function sheetFitMessage(result: SheetFitResult): string {
  switch (result.status) {
    case "fits":
      return `Cabe na folha ${result.spec.sheet} com as marcas de corte.`;
    case "switched":
      return "Este tamanho com sangria e marcas de corte não cabe numa folha A4. Mudamos para A3 — imprima em A3.";
    case "too_big":
      return "Este tamanho não cabe nem numa folha A3. Diminua as medidas ou a sangria/dobra.";
  }
}

const mm = (min: number, max: number) => z.number().finite().min(min).max(max);

/** Validação do gabarito vindo do formulário (valores em mm). */
export const printSpecSchema = z.object({
  trimWidth: mm(30, 420),
  trimHeight: mm(30, 420),
  coverType: z.enum(["flexible", "hard_flush", "hard_wrap"]),
  bleed: mm(0, 10),
  wrap: mm(0, 30),
  safetyMargin: mm(0, 30),
  bindingSide: z.enum(["left", "top"]),
  bindingZone: mm(0, 40),
  sheet: z.enum(["A4", "A3"]),
  printerMargin: mm(0, 15),
  blockThickness: mm(1, 80),
}) satisfies z.ZodType<PrintSpec>;

/** Campos avançados (mostrados recolhidos), na ordem da tela. */
export const ADVANCED_FIELDS = [
  {
    key: "bleed",
    label: "Sangria",
    hint: "Para capa flexível e capa dura rente.",
  },
  { key: "wrap", label: "Dobra", hint: "Para capa dura com dobra." },
  {
    key: "safetyMargin",
    label: "Margem de segurança",
    hint: "Recuo do texto em relação ao corte.",
  },
  {
    key: "bindingZone",
    label: "Área do arame",
    hint: "Faixa sem texto do lado da encadernação.",
  },
  {
    key: "printerMargin",
    label: "Margem da impressora",
    hint: "Borda que a impressora não imprime.",
  },
  {
    key: "blockThickness",
    label: "Espessura do miolo",
    hint: "Só para a prévia 3D.",
  },
] as const satisfies readonly {
  key: keyof PrintSpec;
  label: string;
  hint: string;
}[];
