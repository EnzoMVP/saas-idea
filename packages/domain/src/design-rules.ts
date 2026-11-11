// O que a cliente pode mudar num modelo pronto (§4.2, §6.4, §6.6). Regra do PRODUTO: todos os modelos
// prontos do produto herdam. Por modelo, a vendedora só restringe (deixa mais textos fixos), nunca libera.

/**
 * Textos do modelo pronto:
 * - "free": troca, move, adiciona e apaga textos, muda fonte, cor, tamanho e tarja;
 * - "words": só troca as palavras das caixas da vendedora (sem mover, sem fonte/cor/tamanho, sem caixa nova).
 */
export const READY_TEXT_MODES = ["free", "words"] as const;
export type ReadyTextMode = (typeof READY_TEXT_MODES)[number];

export interface DesignRules {
  texts: ReadyTextMode;
  /** A cliente ajusta o enquadramento (zoom e posição) da capa. */
  coverAdjust: boolean;
  /** Grupos de opções que ficam no padrão da vendedora (a cliente vê, mas não troca). */
  fixedGroupIds: string[];
}

/** Padrão = o modelo pronto como ponto de partida totalmente personalizável. */
export const DEFAULT_DESIGN_RULES: DesignRules = {
  texts: "free",
  coverAdjust: true,
  fixedGroupIds: [],
};

/** Lê o jsonb do banco (ou entrada do formulário) com tolerância: campo inválido vira o padrão. */
export function normalizeDesignRules(raw: unknown): DesignRules {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const texts = READY_TEXT_MODES.includes(r.texts as ReadyTextMode)
    ? (r.texts as ReadyTextMode)
    : DEFAULT_DESIGN_RULES.texts;
  const coverAdjust =
    typeof r.coverAdjust === "boolean"
      ? r.coverAdjust
      : DEFAULT_DESIGN_RULES.coverAdjust;
  const fixedGroupIds = Array.isArray(r.fixedGroupIds)
    ? [
        ...new Set(
          r.fixedGroupIds.filter(
            (id): id is string => typeof id === "string" && id.length > 0,
          ),
        ),
      ]
    : [];
  return { texts, coverAdjust, fixedGroupIds };
}

/** Só o que a regra precisa de uma caixa de texto (estrutural: o domínio não depende do motor). */
export interface RuleTextBox {
  id: string;
  text: string;
  fontId: string;
  colorHex: string;
  /** Degradê (`{ toHex, direction }`); ausente = cor sólida. */
  gradient?: { toHex: string; direction: string };
  fontSize: number;
  x: number;
  y: number;
  width: number;
  align: string;
  plate?: unknown;
  /** Texto fixo: a cliente não troca nem mexe nesta caixa. */
  locked?: boolean;
}

/**
 * Caixas fixas de um modelo: as marcadas no layout do modelo e as que o layout do produto marca
 * (mesmo id). Um modelo nunca destrava o que o produto travou.
 */
export function lockedTextIds(
  designLayout: readonly Pick<RuleTextBox, "id" | "locked">[],
  productLayout: readonly Pick<RuleTextBox, "id" | "locked">[],
): Set<string> {
  const fromProduct = new Set(
    productLayout.filter((b) => b.locked).map((b) => b.id),
  );
  return new Set(
    designLayout
      .filter((b) => b.locked || fromProduct.has(b.id))
      .map((b) => b.id),
  );
}

/**
 * Opção que um grupo fixo usa: a que a vendedora escolheu para o modelo (`modelChoice`), senão o padrão
 * do produto (estrela), senão a primeira opção.
 */
export function fixedOptionId(
  group: {
    defaultOptionId: string | null;
    options: readonly { id: string }[];
  },
  modelChoice?: string,
): string | undefined {
  return (
    group.options.find((o) => o.id === modelChoice)?.id ??
    group.options.find((o) => o.id === group.defaultOptionId)?.id ??
    group.options[0]?.id
  );
}

/** Diferença numérica aceita (mm): troca de tamanho na tela escala e arredonda em passos. */
export const LAYOUT_TOLERANCE_MM = 0.5;

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= LAYOUT_TOLERANCE_MM;
}

function samePlate(a: unknown, b: unknown): boolean {
  const pa = a as Record<string, unknown> | undefined;
  const pb = b as Record<string, unknown> | undefined;
  const on = (p: Record<string, unknown> | undefined) => !!p && !!p.enabled;
  if (!on(pa) && !on(pb)) return true;
  if (!pa || !pb) return false;
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    const x = pa[k];
    const y = pb[k];
    if (typeof x === "number" && typeof y === "number") {
      if (!near(x, y)) return false;
    } else if (x !== y) return false;
  }
  return true;
}

function sameGradient(
  a: RuleTextBox["gradient"],
  b: RuleTextBox["gradient"],
): boolean {
  if (!a || !b) return !a && !b;
  return (
    a.toHex.toLowerCase() === b.toHex.toLowerCase() &&
    a.direction === b.direction
  );
}

/** Mesma aparência (fonte, cor ou degradê, tamanho, largura, alinhamento, tarja). */
function sameStyle(a: RuleTextBox, b: RuleTextBox): boolean {
  return (
    a.fontId === b.fontId &&
    a.colorHex.toLowerCase() === b.colorHex.toLowerCase() &&
    sameGradient(a.gradient, b.gradient) &&
    near(a.fontSize, b.fontSize) &&
    near(a.width, b.width) &&
    a.align === b.align &&
    samePlate(a.plate, b.plate)
  );
}

/**
 * Confere os textos que a cliente mandou num modelo pronto contra o layout do modelo (já no tamanho
 * escolhido). Devolve a mensagem do problema, ou null se está dentro das regras.
 *
 * - Caixa fixa: tem que continuar lá, com o mesmo texto e a mesma aparência (a posição pode ter sido
 *   empurrada pelo editor para dentro da área segura).
 * - "words": as mesmas caixas, só o texto muda.
 * - "free": caixas não fixas à vontade.
 */
export function checkReadyTexts(
  rules: Pick<DesignRules, "texts">,
  expected: readonly RuleTextBox[],
  actual: readonly RuleTextBox[],
  locked: ReadonlySet<string>,
): string | null {
  const byId = new Map(actual.map((b) => [b.id, b]));
  for (const e of expected) {
    if (!locked.has(e.id)) continue;
    const a = byId.get(e.id);
    if (!a || a.text !== e.text || !sameStyle(a, e))
      return "Um texto fixo do modelo foi alterado. Recarregue a página e tente de novo.";
  }
  if (rules.texts === "words") {
    const expectedIds = new Set(expected.map((b) => b.id));
    if (
      actual.length !== expected.length ||
      actual.some((b) => !expectedIds.has(b.id))
    )
      return "Neste modelo dá para trocar só as palavras dos textos. Recarregue a página e tente de novo.";
    const exp = new Map(expected.map((b) => [b.id, b]));
    for (const a of actual) {
      const e = exp.get(a.id);
      if (e && !sameStyle(a, e))
        return "Neste modelo dá para trocar só as palavras dos textos. Recarregue a página e tente de novo.";
    }
  }
  return null;
}
