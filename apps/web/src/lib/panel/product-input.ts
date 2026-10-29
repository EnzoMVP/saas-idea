// Validação das entradas de produto/tamanho/opção (compartilhada entre telas e Server Actions).
import type {
  COLOR_GROUP_KINDS as DB_COLOR_GROUP_KINDS,
  OPTION_GROUP_KINDS as DB_GROUP_KINDS,
  PRODUCT_KINDS as DB_PRODUCT_KINDS,
  WireSpec,
} from "@capaki/db/schema";
import { z } from "zod";
import { INTERIOR_LAYOUTS } from "../interior-layouts";
import { printSpecSchema } from "./size-spec";

/** Mesma lista de `products.kind` (cópia leve para não levar o schema ao navegador). */
export const PRODUCT_KINDS = [
  "agenda",
  "caderno",
  "planner",
  "outro",
] as const satisfies typeof DB_PRODUCT_KINDS;
export type ProductKind = (typeof PRODUCT_KINDS)[number];

export const MAX_PRICE_CENTS = 100_000_00;

export const productKindSchema = z.enum(PRODUCT_KINDS);

export const PRODUCT_KIND_LABELS: Record<ProductKind, string> = {
  agenda: "Agenda",
  caderno: "Caderno",
  planner: "Planner",
  outro: "Outro",
};

export const productDetailsSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao produto.").max(80),
  kind: productKindSchema,
  description: z
    .string()
    .trim()
    .max(500, "Descrição longa demais (máximo 500 letras).")
    .nullable()
    .optional(),
});
export type ProductDetailsInput = z.infer<typeof productDetailsSchema>;

export const sizeInputSchema = z.object({
  label: z.string().trim().min(1, "Dê um nome ao tamanho.").max(40),
  presetKey: z.string().max(40).nullable(),
  priceCents: z
    .number()
    .int()
    .min(0, "Preço inválido.")
    .max(MAX_PRICE_CENTS, "Preço alto demais."),
  spec: printSpecSchema,
});
export type SizeInput = z.infer<typeof sizeInputSchema>;

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.")
  .transform((v) => v.toLowerCase());

export const backCoverInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("same_as_front") }),
  z.object({ kind: z.literal("solid"), colorHex: hex }),
  z.object({ kind: z.literal("art"), artId: z.uuid() }),
]);
export type BackCoverInput = z.infer<typeof backCoverInputSchema>;

/** Mesma lista de `option_groups.kind` (cópia leve para o navegador). */
export const GROUP_KINDS = [
  "wire",
  "back_cover",
  "interior",
  "envelope",
  "bookmark",
  "elastic",
  "info",
] as const satisfies typeof DB_GROUP_KINDS;
export type GroupKind = (typeof GROUP_KINDS)[number];

/** Grupos cujos itens têm cor (hex) usada no 3D. */
export const COLOR_GROUP_KINDS = [
  "wire",
  "envelope",
  "bookmark",
  "elastic",
] as const satisfies typeof DB_COLOR_GROUP_KINDS;

export function hasColor(kind: GroupKind): boolean {
  return (COLOR_GROUP_KINDS as readonly string[]).includes(kind);
}

export const wireSpecSchema = z.object({
  style: z.enum(["wire_o", "spiral"]),
  diameterMm: z
    .number()
    .finite()
    .min(4, "Diâmetro pequeno demais.")
    .max(60, "Diâmetro grande demais."),
  pitchPerInch: z.union([z.literal(2), z.literal(3), z.literal(4)]),
}) satisfies z.ZodType<WireSpec>;

export const optionInputSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome à opção.").max(60),
  colorHex: hex.nullable().optional(),
  wire: wireSpecSchema.nullable().optional(),
  backCover: backCoverInputSchema.nullable().optional(),
  /** Miolo: categoria (1 dia por página...). */
  interiorLayout: z.enum(INTERIOR_LAYOUTS).nullable().optional(),
  /** Envelope: tema das capas com que combina (null = todos). */
  themeId: z.uuid().nullable().optional(),
});
export type OptionInput = z.infer<typeof optionInputSchema>;

export const groupInputSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome ao grupo.").max(60),
  kind: z.enum(GROUP_KINDS),
});
export type GroupInput = z.infer<typeof groupInputSchema>;

export const suggestedGroupsSchema = z
  .array(
    groupInputSchema.extend({
      options: z.array(optionInputSchema).min(1).max(30),
    }),
  )
  .max(10);

/** Primeira mensagem de erro do zod, para mostrar na tela. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Confira os dados.";
}
