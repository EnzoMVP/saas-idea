import type { PrintSpec, SheetSize, Size } from "./types";

export const SHEET_SIZES: Record<SheetSize, Size> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
};

export const DEFAULT_SPEC: Omit<
  PrintSpec,
  "trimWidth" | "trimHeight" | "coverType"
> = {
  bleed: 3,
  wrap: 15,
  safetyMargin: 5,
  bindingSide: "left",
  bindingZone: 15,
  sheet: "A4",
  printerMargin: 3,
  blockThickness: 15,
};

export interface SizePreset {
  key: string;
  label: string;
  trimWidth: number;
  trimHeight: number;
  /** false = valor sugerido, ainda não validado com fornecedores. */
  confirmed: boolean;
}

export const SIZE_PRESETS: SizePreset[] = [
  { key: "a5", label: "A5", trimWidth: 155, trimHeight: 215, confirmed: true },
  { key: "a6", label: "A6", trimWidth: 112, trimHeight: 153, confirmed: false },
  {
    key: "colegial",
    label: "Colegial",
    trimWidth: 177,
    trimHeight: 245,
    confirmed: false,
  },
  {
    key: "universitario",
    label: "Universitário",
    trimWidth: 207,
    trimHeight: 280,
    confirmed: false,
  },
  { key: "a4", label: "A4", trimWidth: 217, trimHeight: 302, confirmed: false },
];
