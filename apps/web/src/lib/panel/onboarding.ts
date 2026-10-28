// Primeiro uso guiado (spec §6.2): tutorial de ponta a ponta, etapas que podem ser puladas; progresso em
// `stores.onboarding`. A ordem segue a da plataforma: materiais → produto → capas → modelos prontos.
import type { OnboardingState } from "@capaki/db/schema";

export type OnboardingKey = Exclude<keyof OnboardingState, "optionsDone">;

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
    key: "materialsDone",
    title: "Seus materiais",
    description:
      "Tamanhos, tipos de capa, arames, cores e miolos que você tem.",
  },
  {
    number: 3,
    key: "productDone",
    title: "Seu primeiro produto",
    description: "Monte o produto marcando os materiais que ele leva.",
  },
  {
    number: 4,
    key: "coversDone",
    title: "Capas e temas",
    description: "Suba as artes de capa e organize em temas.",
  },
  {
    number: 5,
    key: "layoutDone",
    title: "Modelos prontos",
    description: "Coloque os textos que a cliente vai trocar.",
  },
  {
    number: 6,
    key: "fontsDone",
    title: "Fontes",
    description: "As mais usadas já estão prontas; adicione as suas se quiser.",
  },
  {
    number: 7,
    key: "testSheetDone",
    title: "Folha de teste",
    description: "Imprima e confira as medidas.",
  },
  {
    number: 8,
    key: "publishedDone",
    title: "Loja no ar",
    description: "Copie o link e divulgue.",
  },
];

export const LAST_STEP = ONBOARDING_STEPS.length;

export const EMPTY_ONBOARDING: OnboardingState = {
  storeDone: false,
  materialsDone: false,
  productDone: false,
  coversDone: false,
  layoutDone: false,
  fontsDone: false,
  testSheetDone: false,
  publishedDone: false,
};

/** O que já existe na loja e conta como etapa feita, mesmo sem a vendedora ter passado pelo guia. */
export interface OnboardingFacts {
  hasStore: boolean;
  /** Pelo menos um tamanho e um tipo de capa em "Meus materiais". */
  hasMaterials: boolean;
  hasProduct: boolean;
  hasCovers: boolean;
  /** Algum produto já tem textos no layout dos modelos prontos. */
  hasLayout: boolean;
}

export const NO_FACTS: OnboardingFacts = {
  hasStore: false,
  hasMaterials: false,
  hasProduct: false,
  hasCovers: false,
  hasLayout: false,
};

export function mergeOnboarding(
  saved: Partial<OnboardingState> | null | undefined,
  facts: OnboardingFacts,
): OnboardingState {
  const base = { ...EMPTY_ONBOARDING, ...(saved ?? {}) };
  return {
    ...base,
    storeDone: base.storeDone || facts.hasStore,
    materialsDone: base.materialsDone || facts.hasMaterials,
    productDone: base.productDone || facts.hasProduct,
    coversDone: base.coversDone || facts.hasCovers,
    layoutDone: base.layoutDone || facts.hasLayout,
  };
}

export function onboardingDoneCount(state: OnboardingState): number {
  return ONBOARDING_STEPS.filter((s) => state[s.key]).length;
}

export function isOnboardingComplete(state: OnboardingState): boolean {
  return onboardingDoneCount(state) === ONBOARDING_STEPS.length;
}

/** Número da primeira etapa pendente; a última quando tudo está feito. */
export function firstPendingStep(state: OnboardingState): number {
  return ONBOARDING_STEPS.find((s) => !state[s.key])?.number ?? LAST_STEP;
}

/** Lê `?passo=N` e garante 1–8. A etapa 1 é obrigatória enquanto não há loja. */
export function resolveStep(
  raw: string | string[] | undefined,
  state: OnboardingState,
): number {
  const fallback = firstPendingStep(state);
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!state.storeDone) return 1;
  if (!Number.isInteger(value) || value < 1 || value > LAST_STEP)
    return fallback;
  return value;
}
