import { DEFAULT_SPEC, SIZE_PRESETS } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import { centsToInput, formatBrl, parseBrlToCents } from "./money";
import {
  EMPTY_ONBOARDING,
  firstPendingStep,
  isOnboardingComplete,
  LAST_STEP,
  mergeOnboarding,
  NO_FACTS,
  ONBOARDING_STEPS,
  onboardingDoneCount,
  resolveStep,
} from "./onboarding";
import { suggestedGroups } from "./option-suggestions";
import {
  findPreset,
  printSpecSchema,
  resolveSheet,
  specFromPreset,
} from "./size-spec";
import {
  nextSlugChangeAt,
  oldSlugRedirectExpiry,
  sanitizeSlugInput,
  slugify,
  validateSlug,
} from "./slug";
import { formatWhatsapp, maskWhatsapp, normalizeWhatsapp } from "./whatsapp";

describe("whatsapp", () => {
  it("normaliza celular com e sem DDI, com máscara ou não", () => {
    expect(normalizeWhatsapp("(11) 99999-8888")).toBe("5511999998888");
    expect(normalizeWhatsapp("11999998888")).toBe("5511999998888");
    expect(normalizeWhatsapp("+55 11 99999-8888")).toBe("5511999998888");
    expect(normalizeWhatsapp("011 99999 8888")).toBe("5511999998888");
  });
  it("aceita fixo de 8 dígitos", () => {
    expect(normalizeWhatsapp("(21) 3333-4444")).toBe("552133334444");
  });
  it("recusa números inválidos", () => {
    expect(normalizeWhatsapp("")).toBeNull();
    expect(normalizeWhatsapp("9999-8888")).toBeNull();
    expect(normalizeWhatsapp("(11) 89999-8888")).toBeNull(); // celular sem 9
    expect(normalizeWhatsapp("(10) 99999-8888")).toBeNull(); // DDD inválido
    expect(normalizeWhatsapp("(11) 1333-4444")).toBeNull(); // fixo inválido
  });
  it("aplica a máscara enquanto digita", () => {
    expect(maskWhatsapp("1")).toBe("(1");
    expect(maskWhatsapp("119")).toBe("(11) 9");
    expect(maskWhatsapp("1199999")).toBe("(11) 9999-9");
    expect(maskWhatsapp("11999998888")).toBe("(11) 99999-8888");
    expect(maskWhatsapp("1133334444")).toBe("(11) 3333-4444");
    expect(maskWhatsapp("1199999888877")).toBe("(11) 99999-8888");
  });
  it("formata o número salvo", () => {
    expect(formatWhatsapp("5511999998888")).toBe("(11) 99999-8888");
  });
});

describe("slug", () => {
  it("aceita links válidos", () => {
    expect(validateSlug("ana-papelaria")).toBeNull();
    expect(validateSlug("loja123")).toBeNull();
  });
  it("aplica tamanho, caracteres e hífens", () => {
    expect(validateSlug("ab")).toBe("too_short");
    expect(validateSlug("a".repeat(41))).toBe("too_long");
    expect(validateSlug("Ana")).toBe("invalid_chars");
    expect(validateSlug("ana_papel")).toBe("invalid_chars");
    expect(validateSlug("-ana")).toBe("hyphen_edges");
    expect(validateSlug("ana-")).toBe("hyphen_edges");
    expect(validateSlug("ana--papel")).toBe("double_hyphen");
  });
  it("bloqueia reservados e palavrões", () => {
    expect(validateSlug("painel")).toBe("reserved");
    expect(validateSlug("admin")).toBe("reserved");
    // Rotas reais do app que uma loja esconderia.
    for (const route of [
      "pwa-icon",
      "recuperar-senha",
      "opengraph-image",
      "dev",
    ])
      expect(validateSlug(route)).toBe("reserved");
    // Loja de demonstração da plataforma (§4.8): existe, mas nenhuma vendedora pega o link.
    expect(validateSlug("capricha")).toBe("reserved");
    expect(validateSlug("loja-porra")).toBe("profanity");
    expect(validateSlug("p-u-t-a-ria")).toBe("profanity");
    expect(validateSlug("cu-de-loja")).toBe("profanity");
  });
  it("não bloqueia palavras inocentes com pedaços curtos", () => {
    expect(validateSlug("cuca-papelaria")).toBeNull();
    expect(validateSlug("pica-pau-papelaria")).toBe("profanity");
    expect(validateSlug("picanha-papel")).toBeNull();
  });
  it("gera sugestão a partir do nome", () => {
    expect(slugify("Ana Papelaria & Cia")).toBe("ana-papelaria-cia");
    expect(slugify("  Ateliê São João!! ")).toBe("atelie-sao-joao");
    expect(slugify("x".repeat(50))).toHaveLength(40);
  });
  it("limpa o que é digitado", () => {
    expect(sanitizeSlugInput("Ana Papelaria")).toBe("ana-papelaria");
    expect(sanitizeSlugInput("ana-")).toBe("ana-");
    expect(sanitizeSlugInput("ana--ç")).toBe("ana-c");
  });
  it("troca uma vez a cada 30 dias", () => {
    const now = new Date("2026-10-23T12:00:00Z");
    expect(nextSlugChangeAt(null, now)).toBeNull();
    expect(nextSlugChangeAt(new Date("2026-09-01T12:00:00Z"), now)).toBeNull();
    expect(
      nextSlugChangeAt(new Date("2026-10-10T12:00:00Z"), now)?.toISOString(),
    ).toBe("2026-11-09T12:00:00.000Z");
  });
  it("redireciona o link antigo por 90 dias", () => {
    expect(
      oldSlugRedirectExpiry(new Date("2026-10-23T00:00:00Z")).toISOString(),
    ).toBe("2027-01-21T00:00:00.000Z");
  });
});

describe("money", () => {
  it("lê valores em reais", () => {
    expect(parseBrlToCents("60")).toBe(6000);
    expect(parseBrlToCents("59,90")).toBe(5990);
    expect(parseBrlToCents("59,9")).toBe(5990);
    expect(parseBrlToCents("59.90")).toBe(5990);
    expect(parseBrlToCents("1.234,50")).toBe(123450);
    expect(parseBrlToCents("R$ 12,00")).toBe(1200);
  });
  it("recusa lixo", () => {
    expect(parseBrlToCents("")).toBeNull();
    expect(parseBrlToCents("abc")).toBeNull();
    expect(parseBrlToCents("12,345")).toBeNull();
    expect(parseBrlToCents("-5")).toBeNull();
  });
  it("formata", () => {
    expect(formatBrl(5990)).toBe("R$ 59,90");
    expect(centsToInput(6000)).toBe("60,00");
  });
});

describe("onboarding", () => {
  it("segue a ordem do tutorial guiado: loja, materiais, capas, produto, modelos prontos, fontes...", () => {
    expect(ONBOARDING_STEPS.map((s) => s.key)).toEqual([
      "storeDone",
      "materialsDone",
      "coversDone",
      "productDone",
      "layoutDone",
      "fontsDone",
      "testSheetDone",
      "publishedDone",
    ]);
    expect(ONBOARDING_STEPS.map((s) => s.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
  });
  it("soma o que foi salvo com o que já existe na loja", () => {
    const state = mergeOnboarding(
      { ...EMPTY_ONBOARDING, testSheetDone: true },
      { ...NO_FACTS, hasStore: true, hasMaterials: true, hasProduct: true },
    );
    expect(state.storeDone).toBe(true);
    expect(state.materialsDone).toBe(true);
    expect(state.productDone).toBe(true);
    expect(state.testSheetDone).toBe(true);
    expect(onboardingDoneCount(state)).toBe(4);
    expect(isOnboardingComplete(state)).toBe(false);
    // Falta "Capas e categorias", que vem antes do produto (como no tutorial).
    expect(firstPendingStep(state)).toBe(3);
  });
  it("progresso salvo no formato antigo (sem as etapas novas) continua valendo", () => {
    const old = {
      storeDone: true,
      productDone: true,
      optionsDone: true,
      coversDone: true,
      testSheetDone: false,
      publishedDone: false,
    };
    const state = mergeOnboarding(old, { ...NO_FACTS, hasStore: true });
    expect(state.materialsDone).toBe(false);
    expect(state.coversDone).toBe(true);
    expect(firstPendingStep(state)).toBe(2);
  });
  it("um modelo pronto criado conta como etapa feita", () => {
    const state = mergeOnboarding(null, { ...NO_FACTS, hasDesign: true });
    expect(state.layoutDone).toBe(true);
  });
  it("sem loja, sempre começa na etapa 1", () => {
    const state = mergeOnboarding(null, NO_FACTS);
    expect(resolveStep("4", state)).toBe(1);
  });
  it("com loja, respeita o passo pedido e corrige valores inválidos", () => {
    const state = mergeOnboarding(null, { ...NO_FACTS, hasStore: true });
    expect(resolveStep("8", state)).toBe(8);
    expect(resolveStep("9", state)).toBe(2);
    expect(resolveStep(undefined, state)).toBe(2);
  });
  it("completo", () => {
    const all = Object.fromEntries(
      Object.keys(EMPTY_ONBOARDING).map((k) => [k, true]),
    ) as unknown as typeof EMPTY_ONBOARDING;
    expect(isOnboardingComplete(all)).toBe(true);
    expect(firstPendingStep(all)).toBe(LAST_STEP);
  });
});

describe("size-spec", () => {
  it("A5 cabe em A4", () => {
    const a5 = findPreset("a5");
    if (!a5) throw new Error("preset");
    const spec = specFromPreset(a5, "flexible");
    expect(spec.sheet).toBe("A4");
    expect(spec.trimWidth).toBe(155);
    expect(spec.bleed).toBe(DEFAULT_SPEC.bleed);
  });
  it("universitário troca para A3 automaticamente", () => {
    const uni = findPreset("universitario");
    if (!uni) throw new Error("preset");
    expect(specFromPreset(uni, "flexible").sheet).toBe("A3");
    const result = resolveSheet({
      ...DEFAULT_SPEC,
      trimWidth: uni.trimWidth,
      trimHeight: uni.trimHeight,
      coverType: "flexible",
    });
    expect(result.status).toBe("switched");
  });
  it("tamanho gigante não cabe nem em A3", () => {
    const result = resolveSheet({
      ...DEFAULT_SPEC,
      trimWidth: 400,
      trimHeight: 400,
      coverType: "hard_wrap",
    });
    expect(result.status).toBe("too_big");
  });
  it("todo preset gera um gabarito que cabe em alguma folha", () => {
    for (const preset of SIZE_PRESETS) {
      for (const cover of ["flexible", "hard_flush", "hard_wrap"] as const) {
        const spec = specFromPreset(preset, cover);
        expect(resolveSheet(spec).status).toBe("fits");
      }
    }
  });
  it("valida o formulário", () => {
    const ok = printSpecSchema.safeParse({
      ...DEFAULT_SPEC,
      trimWidth: 155,
      trimHeight: 215,
      coverType: "hard_wrap",
    });
    expect(ok.success).toBe(true);
    const bad = printSpecSchema.safeParse({
      ...DEFAULT_SPEC,
      trimWidth: -1,
      trimHeight: 215,
      coverType: "x",
    });
    expect(bad.success).toBe(false);
  });
});

describe("option suggestions", () => {
  it("agenda ganha calendário; caderno não", () => {
    expect(suggestedGroups("agenda").map((g) => g.kind)).toEqual([
      "wire",
      "back_cover",
      "interior",
      "info",
    ]);
    expect(suggestedGroups("caderno").some((g) => g.kind === "info")).toBe(
      false,
    );
  });
  it("arame sempre tem cor", () => {
    const wire = suggestedGroups("agenda").find((g) => g.kind === "wire");
    expect(
      wire?.options.every((o) => /^#[0-9a-f]{6}$/.test(o.colorHex ?? "")),
    ).toBe(true);
  });
});
