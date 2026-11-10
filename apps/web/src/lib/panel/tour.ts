// Tutorial guiado obrigatório do painel (spec §6.2.1): "coach marks" no primeiro acesso da vendedora.
// Regras puras (sem banco): qual etapa está valendo, o que pode ser confirmado por clique e o que pode ser pulado.
// Etapas `fact` só contam quando o dado existe no banco (`TourFacts`); etapas `ack` contam pelo clique.
import type { TourState } from "@capaki/db/schema";

export type TourStepId =
  | "welcome"
  | "storePhoto"
  | "size"
  | "coverType"
  | "wire"
  | "covers"
  | "product"
  | "design"
  | "viewStore"
  | "homeScreen"
  | "finish";

/** O que já existe na loja (consultado no banco a cada verificação). */
export interface TourFacts {
  /** Pelo menos um tamanho em "Meus materiais". */
  hasSize: boolean;
  /** Pelo menos um tipo de capa em "Meus materiais". */
  hasCoverType: boolean;
  hasWire: boolean;
  /** Pelo menos uma capa (frente) recebida: em preparo ou pronta. */
  hasCovers: boolean;
  hasProduct: boolean;
  /** Algum modelo pronto montado pela vendedora (`designs` ativo, §6.6). */
  hasDesign: boolean;
  hasAvatar: boolean;
  /** O painel já está na tela inicial do celular (`stores.home_screen_at`). */
  hasHomeScreen: boolean;
}

export type TourFactKey = keyof TourFacts;

export interface TourStepDef {
  id: TourStepId;
  /** Obrigatória: sem "pular". */
  required: boolean;
  /** `fact` = validada no banco; `ack` = confirmada por clique. */
  check: { kind: "fact"; fact: TourFactKey } | { kind: "ack" };
}

export const TOUR_STEPS: readonly TourStepDef[] = [
  { id: "welcome", required: true, check: { kind: "ack" } },
  // A cara da loja primeiro (dá para deixar para depois); o resto é o mínimo para vender.
  {
    id: "storePhoto",
    required: false,
    check: { kind: "fact", fact: "hasAvatar" },
  },
  { id: "size", required: true, check: { kind: "fact", fact: "hasSize" } },
  {
    id: "coverType",
    required: true,
    check: { kind: "fact", fact: "hasCoverType" },
  },
  { id: "wire", required: false, check: { kind: "fact", fact: "hasWire" } },
  { id: "covers", required: true, check: { kind: "fact", fact: "hasCovers" } },
  {
    id: "product",
    required: true,
    check: { kind: "fact", fact: "hasProduct" },
  },
  { id: "design", required: true, check: { kind: "fact", fact: "hasDesign" } },
  { id: "viewStore", required: false, check: { kind: "ack" } },
  // Por último (já com a foto da loja, que vira o ícone): no computador o painel pula sozinho.
  {
    id: "homeScreen",
    required: false,
    check: { kind: "fact", fact: "hasHomeScreen" },
  },
  { id: "finish", required: true, check: { kind: "ack" } },
];

export const TOUR_STEP_IDS: readonly TourStepId[] = TOUR_STEPS.map((s) => s.id);

export const EMPTY_TOUR: TourState = {
  acked: [],
  skipped: [],
  completedAt: null,
};

export const NO_TOUR_FACTS: TourFacts = {
  hasSize: false,
  hasCoverType: false,
  hasWire: false,
  hasCovers: false,
  hasProduct: false,
  hasDesign: false,
  hasAvatar: false,
  hasHomeScreen: false,
};

export function isTourStepId(value: unknown): value is TourStepId {
  return (
    typeof value === "string" &&
    (TOUR_STEP_IDS as readonly string[]).includes(value)
  );
}

export function tourStep(id: TourStepId): TourStepDef {
  const step = TOUR_STEPS.find((s) => s.id === id);
  if (!step) throw new Error(`etapa desconhecida: ${id}`);
  return step;
}

/** Tutorial em andamento? `null` = loja sem tutorial (anterior a ele). */
export function isTourActive(state: TourState | null | undefined): boolean {
  return !!state && !state.completedAt;
}

/** "Rever tutorial": passeio opcional, sem validar dados e com saída a qualquer momento. */
export function isTourReplay(state: TourState | null | undefined): boolean {
  return !!state?.replay && !state.completedAt;
}

/** Como a etapa é confirmada nesta volta: no "Rever tutorial" tudo avança pelo clique em "Próximo". */
export function tourCheckKind(
  step: TourStepDef,
  state: TourState,
): "fact" | "ack" {
  return state.replay ? "ack" : step.check.kind;
}

/** A etapa conta como feita: dado no banco (fact), clique (ack) ou pulada (só opcionais). */
export function isTourStepDone(
  step: TourStepDef,
  state: TourState,
  facts: TourFacts,
): boolean {
  if (!step.required && state.skipped.includes(step.id)) return true;
  if (state.replay) return state.acked.includes(step.id);
  if (step.check.kind === "fact") return facts[step.check.fact];
  return state.acked.includes(step.id);
}

/** Obrigatórias que ainda faltam (sem contar "finish", que é a conclusão em si). */
export function missingRequiredSteps(
  state: TourState,
  facts: TourFacts,
): TourStepId[] {
  return TOUR_STEPS.filter(
    (s) => s.required && s.id !== "finish" && !isTourStepDone(s, state, facts),
  ).map((s) => s.id);
}

/** Etapa que vale agora: a primeira não feita, na ordem. `null` quando o tutorial terminou. */
export function currentTourStep(
  state: TourState | null | undefined,
  facts: TourFacts,
): TourStepDef | null {
  if (!state || state.completedAt) return null;
  return TOUR_STEPS.find((s) => !isTourStepDone(s, state, facts)) ?? null;
}

export type TourChange =
  | { ok: true; state: TourState }
  | { ok: false; error: string };

/**
 * Confirma por clique a etapa atual. Só vale para etapas `ack` e só para a que está valendo
 * (não dá para "adiantar" o tutorial). Confirmar "finish" conclui (exige todas as obrigatórias).
 */
export function ackTourStep(
  state: TourState,
  facts: TourFacts,
  id: TourStepId,
  now: Date,
): TourChange {
  if (state.completedAt) return { ok: true, state };
  const current = currentTourStep(state, facts);
  if (current?.id !== id)
    return { ok: false, error: "Essa etapa não é a atual do tutorial." };
  if (tourCheckKind(current, state) !== "ack")
    return { ok: false, error: "Essa etapa termina quando você salvar." };
  if (id === "finish") {
    if (missingRequiredSteps(state, facts).length > 0)
      return { ok: false, error: "Ainda faltam etapas obrigatórias." };
    return {
      ok: true,
      state: {
        ...state,
        acked: [...state.acked, id],
        completedAt: now.toISOString(),
        replay: false,
      },
    };
  }
  return { ok: true, state: { ...state, acked: [...state.acked, id] } };
}

/** "Rever tutorial": recomeça do início como passeio opcional (§6.2.1). */
export function replayTour(): TourState {
  return { acked: [], skipped: [], completedAt: null, replay: true };
}

/** Sair do tutorial: só no "Rever tutorial"; o tutorial do primeiro acesso continua obrigatório. */
export function exitTour(state: TourState, now: Date): TourChange {
  if (state.completedAt) return { ok: true, state };
  if (!state.replay)
    return { ok: false, error: "Termine o tutorial para liberar o painel." };
  return {
    ok: true,
    state: { ...state, completedAt: now.toISOString(), replay: false },
  };
}

/** Pula a etapa atual, se ela for opcional. */
export function skipTourStep(
  state: TourState,
  facts: TourFacts,
  id: TourStepId,
): TourChange {
  if (state.completedAt) return { ok: true, state };
  const current = currentTourStep(state, facts);
  if (current?.id !== id)
    return { ok: false, error: "Essa etapa não é a atual do tutorial." };
  if (current.required)
    return { ok: false, error: "Esta etapa é obrigatória." };
  return { ok: true, state: { ...state, skipped: [...state.skipped, id] } };
}

/** Lê o JSON salvo, tolerando dados velhos ou malformados. */
export function parseTourState(raw: unknown): TourState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Record<keyof TourState, unknown>>;
  const ids = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => isTourStepId(x)) : [];
  return {
    acked: ids(r.acked),
    skipped: ids(r.skipped),
    completedAt: typeof r.completedAt === "string" ? r.completedAt : null,
    ...(r.replay === true ? { replay: true } : {}),
  };
}

/** O que o navegador recebe para desenhar o tutorial. */
export interface TourStatus {
  step: TourStepId;
  required: boolean;
  check: "fact" | "ack";
  /** 1-based, entre todas as etapas. */
  number: number;
  total: number;
  /** "Rever tutorial": opcional, com "Próximo" e "Sair do tutorial". */
  replay: boolean;
}

export function tourStatus(
  state: TourState | null | undefined,
  facts: TourFacts,
): TourStatus | null {
  const step = currentTourStep(state, facts);
  if (!step) return null;
  return {
    step: step.id,
    required: step.required,
    check: state ? tourCheckKind(step, state) : step.check.kind,
    number: TOUR_STEP_IDS.indexOf(step.id) + 1,
    total: TOUR_STEPS.length,
    replay: !!state?.replay,
  };
}
