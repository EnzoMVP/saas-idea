// Categorias de miolo (como as páginas são organizadas). Mesma lista de `INTERIOR_LAYOUTS` do banco,
// copiada aqui para não levar o schema ao navegador. Usada no painel e na loja.
import type { INTERIOR_LAYOUTS as DB_INTERIOR_LAYOUTS } from "@capaki/db/schema";

export const INTERIOR_LAYOUTS = [
  "one_day",
  "two_days",
  "weekly",
  "monthly",
  "undated",
] as const satisfies typeof DB_INTERIOR_LAYOUTS;
export type InteriorLayout = (typeof INTERIOR_LAYOUTS)[number];

export const INTERIOR_LAYOUT_LABELS: Record<InteriorLayout, string> = {
  one_day: "1 dia por página",
  two_days: "2 dias por página",
  weekly: "Semanal",
  monthly: "Mensal",
  undated: "Sem datas",
};

export const INTERIOR_LAYOUT_HINTS: Record<InteriorLayout, string> = {
  one_day: "Uma página para cada dia.",
  two_days: "Dois dias dividindo cada página.",
  weekly: "A semana inteira em duas páginas.",
  monthly: "Um mês por página dupla.",
  undated: "Pautado, quadriculado, pontilhado, liso...",
};
