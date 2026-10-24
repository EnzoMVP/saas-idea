// Validação das entradas de produto/tamanho/opção (compartilhada entre telas e Server Actions).
import type { PRODUCT_KINDS as DB_PRODUCT_KINDS } from "@capaki/db/schema";
import { z } from "zod";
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

export const optionInputSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome à opção.").max(60),
  colorHex: hex.nullable().optional(),
  backCover: backCoverInputSchema.nullable().optional(),
});
export type OptionInput = z.infer<typeof optionInputSchema>;

export const groupInputSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome ao grupo.").max(60),
  kind: z.enum(["wire", "back_cover", "interior", "info"]),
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
