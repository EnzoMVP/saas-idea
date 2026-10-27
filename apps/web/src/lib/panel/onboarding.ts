// Primeiro uso guiado (spec §6.2): 6 etapas que podem ser puladas; progresso em `stores.onboarding`.
import type { OnboardingState } from "@capaki/db/schema";

export type OnboardingKey = keyof OnboardingState;

export interface OnboardingStep {
  number: number;
  key: OnboardingKey;
  title: string;
  description: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    number: 1,
    key: "storeDone",
    title: "Sua loja",
    description: "Nome, link, foto, banner e WhatsApp.",
  },
  {
    number: 2,
    key: "productDone",
    title: "Primeiro produto",
    description: "Escolha um tamanho pronto e coloque o preço.",
  },
  {
    number: 3,
    key: "optionsDone",
    title: "Opções do produto",
    description: "Cor do arame, contracapa, miolo...",
  },
  {
    number: 4,
    key: "coversDone",
    title: "Suas capas",
    description: "Suba as artes e organize em temas.",
  },
  {
    number: 5,
    key: "testSheetDone",
    title: "Folha de teste",
    description: "Imprima e confira as medidas.",
  },
  {
    number: 6,
    key: "publishedDone",
    title: "Loja no ar",
    description: "Copie o link e divulgue.",
  },
];

export const EMPTY_ONBOARDING: OnboardingState = {
  storeDone: false,
  productDone: false,
  optionsDone: false,
  coversDone: false,
  testSheetDone: false,
  publishedDone: false,
};

/** O que já existe na loja e conta como etapa feita, mesmo sem a vendedora ter passado pelo guia. */
export interface OnboardingFacts {
  hasStore: boolean;
  hasProduct: boolean;
  hasOptions: boolean;
  hasCovers: boolean;
}

export function mergeOnboarding(
  saved: OnboardingState | null | undefined,
  facts: OnboardingFacts,
): OnboardingState {
  const base = { ...EMPTY_ONBOARDING, ...(saved ?? {}) };
  return {
    ...base,
    storeDone: base.storeDone || facts.hasStore,
    productDone: base.productDone || facts.hasProduct,
    optionsDone: base.optionsDone || facts.hasOptions,
    coversDone: base.coversDone || facts.hasCovers,
  };
}

export function onboardingDoneCount(state: OnboardingState): number {
  return ONBOARDING_STEPS.filter((s) => state[s.key]).length;
}

export function isOnboardingComplete(state: OnboardingState): boolean {
  return onboardingDoneCount(state) === ONBOARDING_STEPS.length;
}

/** Número (1–6) da primeira etapa pendente; 6 quando tudo está feito. */
export function firstPendingStep(state: OnboardingState): number {
  return ONBOARDING_STEPS.find((s) => !state[s.key])?.number ?? 6;
}

/** Lê `?passo=N` e garante 1–6. A etapa 1 é obrigatória enquanto não há loja. */
export function resolveStep(
  raw: string | string[] | undefined,
  state: OnboardingState,
): number {
  const fallback = firstPendingStep(state);
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!state.storeDone) return 1;
  if (!Number.isInteger(value) || value < 1 || value > 6) return fallback;
  return value;
}
