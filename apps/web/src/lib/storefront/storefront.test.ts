import { NO_OPTION } from "@capaki/domain";
import {
  DEFAULT_SPEC,
  type PrintSpec,
  type TextBox,
} from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import type { CartItem } from "../orders/contract";
import {
  addEntry,
  cartTotals,
  clampQuantity,
  emptyCart,
  parseCart,
  removeEntry,
  replaceEntry,
  sameConfiguration,
  setQuantity,
  toSubmitItems,
} from "./cart";
import { friendlySubmitError, validateCheckout } from "./checkout";
import {
  accessoriesFor,
  adaptTextBoxes,
  applyFixedOptions,
  backCoverFor,
  buildInitialDesign,
  changeDesignSize,
  DIY_PLACEHOLDER_COLOR,
  defaultOptionIds,
  enforceReadyRules,
  insideLayersFor,
  optionSummary,
  optionsInDisplayOrder,
  readyDesignOptionIds,
  reconcileOptionIds,
  wireColorFor,
} from "./design";
import { formatBRL } from "./format";
import {
  CUSTOMER_STATUS_LABELS,
  customerCanCancel,
  timelineFor,
} from "./order-status";
import type { CartEntry, OptionGroupView } from "./types";

const A5: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "flexible",
};
// printBox A5 flexível = 161 × 221; o dobro = 322 × 442 → trim 316 × 436
const A5x2: PrintSpec = { ...A5, trimWidth: 316, trimHeight: 436 };

function item(over: Partial<CartItem> = {}): CartItem {
  return {
    localId: "a",
    productId: "p1",
    productSizeId: "s1",
    mode: "ready_design",
    designId: "d1",
    design: {
      background: { kind: "solid", colorHex: "#fff" },
      textBoxes: [],
      backCover: { kind: "same_as_front" },
    },
    optionIds: { g1: "o1", g2: "o2" },
    quantity: 1,
    ...over,
  };
}

function entry(over: Partial<CartItem> = {}, price = 6000): CartEntry {
  return {
    item: item(over),
    display: {
      productName: "Agenda",
      sizeLabel: "A5",
      unitPriceCents: price,
      spec: A5,
      images: {},
      options: [],
    },
    addedAt: 0,
  };
}

describe("formatBRL", () => {
  it("formata centavos", () => {
    expect(formatBRL(6000)).toBe("R$ 60,00");
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
    expect(formatBRL(0)).toBe("R$ 0,00");
  });
});

describe("carrinho", () => {
  it("clampQuantity", () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(-3)).toBe(1);
    expect(clampQuantity(2.4)).toBe(2);
    expect(clampQuantity(5000)).toBe(999);
    expect(clampQuantity(Number.NaN)).toBe(1);
  });

  it("configuração idêntica (ordem de chaves diferente) é a mesma", () => {
    expect(
      sameConfiguration(
        item({ optionIds: { g1: "o1", g2: "o2" } }),
        item({ localId: "b", quantity: 9, optionIds: { g2: "o2", g1: "o1" } }),
      ),
    ).toBe(true);
    expect(
      sameConfiguration(item(), item({ optionIds: { g1: "o9", g2: "o2" } })),
    ).toBe(false);
    expect(sameConfiguration(item(), item({ productSizeId: "s2" }))).toBe(
      false,
    );
  });

  it("adicionar igual soma a quantidade (1 crédito, não 2)", () => {
    let s = addEntry(emptyCart(), entry({ quantity: 2 }));
    s = addEntry(s, entry({ localId: "b", quantity: 3 }));
    expect(s.entries).toHaveLength(1);
    expect(s.entries[0]?.item.quantity).toBe(5);
    s = addEntry(s, entry({ localId: "c", productSizeId: "s2" }, 4500));
    expect(s.entries).toHaveLength(2);
  });

  it("totais = preço × quantidade, ignorando indisponíveis", () => {
    let s = addEntry(emptyCart(), entry({ quantity: 2 }));
    s = addEntry(s, entry({ localId: "b", productSizeId: "s2" }, 4500));
    expect(cartTotals(s.entries)).toEqual({
      items: 2,
      units: 3,
      totalCents: 16500,
    });
    const unavailable = {
      ...s,
      entries: s.entries.map((e, i) =>
        i === 1 ? { ...e, display: { ...e.display, unavailable: true } } : e,
      ),
    };
    expect(cartTotals(unavailable.entries)).toEqual({
      items: 1,
      units: 2,
      totalCents: 12000,
    });
    expect(toSubmitItems(unavailable.entries)).toHaveLength(1);
  });

  it("quantidade e remoção", () => {
    let s = addEntry(emptyCart(), entry());
    s = setQuantity(s, "a", 7);
    expect(s.entries[0]?.item.quantity).toBe(7);
    s = removeEntry(s, "a");
    expect(s.entries).toHaveLength(0);
  });

  it("editar mantém a posição e o id", () => {
    let s = addEntry(emptyCart(), entry());
    s = addEntry(s, entry({ localId: "b", productSizeId: "s2" }));
    s = replaceEntry(s, "a", entry({ localId: "x", optionIds: { g1: "o3" } }));
    expect(s.entries.map((e) => e.item.localId)).toEqual(["a", "b"]);
    expect(s.entries[0]?.item.optionIds).toEqual({ g1: "o3" });
  });

  it("editar para uma configuração igual a outra junta os itens", () => {
    let s = addEntry(emptyCart(), entry({ quantity: 2 }));
    s = addEntry(s, entry({ localId: "b", productSizeId: "s2" }));
    s = replaceEntry(
      s,
      "b",
      entry({ localId: "b", productSizeId: "s1", quantity: 1 }),
    );
    expect(s.entries).toHaveLength(1);
    expect(s.entries[0]?.item.quantity).toBe(3);
  });

  it("parseCart descarta lixo", () => {
    expect(parseCart(null)).toEqual(emptyCart());
    expect(parseCart("{")).toEqual(emptyCart());
    expect(parseCart(JSON.stringify({ version: 2, entries: [] }))).toEqual(
      emptyCart(),
    );
    const good = entry();
    const parsed = parseCart(
      JSON.stringify({ version: 1, entries: [good, { item: {} }, 3] }),
    );
    expect(parsed.entries).toEqual([good]);
  });
});

const box: TextBox = {
  id: "nome",
  text: "Seu nome",
  fontId: "platform:poppins",
  colorHex: "#000",
  fontSize: 10,
  x: 20,
  y: 100,
  width: 100,
  align: "center",
  plate: { enabled: true, colorHex: "#fff", opacity: 1, radius: 2, padding: 1 },
};

describe("capa", () => {
  it("adaptTextBoxes escala pela peça (printBox) e a fonte pela menor escala", () => {
    const [b] = adaptTextBoxes([box], A5, A5x2);
    expect(b).toMatchObject({ x: 40, y: 200, width: 200, fontSize: 20 });
    expect(b?.plate).toMatchObject({ radius: 4, padding: 2 });
    const wide: PrintSpec = { ...A5, trimWidth: 316 };
    const [w] = adaptTextBoxes([box], A5, wide);
    expect(w).toMatchObject({ x: 40, y: 100, width: 200, fontSize: 10 });
  });

  it("adaptTextBoxes no mesmo tamanho devolve cópia igual", () => {
    const out = adaptTextBoxes([box], A5, A5);
    expect(out).toEqual([box]);
    expect(out[0]).not.toBe(box);
  });

  it("buildInitialDesign: modelo pronto e faça você mesmo", () => {
    const ready = buildInitialDesign({
      art: { artId: "art1", pixelSize: { width: 2000, height: 2800 } },
      textLayout: [box],
      layoutSpec: A5,
      spec: A5x2,
      adjust: { zoom: 1.2, offsetX: 1, offsetY: 0 },
      backCover: { kind: "solid", colorHex: "#eee" },
    });
    expect(ready.background).toEqual({
      kind: "art",
      artId: "art1",
      pixelSize: { width: 2000, height: 2800 },
      adjust: { zoom: 1.2, offsetX: 1, offsetY: 0 },
    });
    expect(ready.textBoxes[0]?.fontSize).toBe(20);
    expect(ready.backCover).toEqual({ kind: "solid", colorHex: "#eee" });

    const diy = buildInitialDesign({
      art: null,
      textLayout: [],
      layoutSpec: A5,
      spec: A5,
      backCover: { kind: "same_as_front" },
    });
    expect(diy.background).toEqual({
      kind: "solid",
      colorHex: DIY_PLACEHOLDER_COLOR,
    });
  });

  it("changeDesignSize troca o enquadramento da arte e escala textos", () => {
    const d = buildInitialDesign({
      art: { artId: "a", pixelSize: { width: 10, height: 10 } },
      textLayout: [box],
      layoutSpec: A5,
      spec: A5,
      adjust: { zoom: 2, offsetX: 3, offsetY: 3 },
      backCover: { kind: "same_as_front" },
    });
    const noAdjust = changeDesignSize(d, A5, A5x2);
    expect(noAdjust.background).toEqual({
      kind: "art",
      artId: "a",
      pixelSize: { width: 10, height: 10 },
    });
    expect(noAdjust.textBoxes[0]?.x).toBe(40);
    const withAdjust = changeDesignSize(d, A5, A5x2, {
      zoom: 1.5,
      offsetX: 0,
      offsetY: 0,
    });
    expect(withAdjust.background).toMatchObject({ adjust: { zoom: 1.5 } });
  });
});

const groups: OptionGroupView[] = [
  {
    id: "gw",
    name: "Cor do arame",
    kind: "wire",
    defaultOptionId: "w2",
    options: [
      {
        id: "w1",
        name: "Dourado",
        colorHex: "#c9a227",
        wire: null,
        photoUrl: null,
        backCover: null,
        spreadImageUrl: null,
        interiorLayout: null,
        patternImageUrl: null,
        themeId: null,
      },
      {
        id: "w2",
        name: "Rosa",
        colorHex: "#e8a0b4",
        wire: null,
        photoUrl: null,
        backCover: null,
        spreadImageUrl: null,
        interiorLayout: null,
        patternImageUrl: null,
        themeId: null,
      },
    ],
  },
  {
    id: "gb",
    name: "Contracapa",
    kind: "back_cover",
    defaultOptionId: null,
    options: [
      {
        id: "b1",
        name: "Bege",
        colorHex: null,
        wire: null,
        photoUrl: null,
        backCover: { kind: "solid", colorHex: "#efe6d8" },
        spreadImageUrl: null,
        interiorLayout: null,
        patternImageUrl: null,
        themeId: null,
      },
    ],
  },
  { id: "ge", name: "Vazio", kind: "info", defaultOptionId: null, options: [] },
];

describe("opções", () => {
  it("padrões: o da vendedora, senão a primeira; grupo vazio fica de fora", () => {
    expect(defaultOptionIds(groups)).toEqual({ gw: "w2", gb: "b1" });
  });

  it("reconcileOptionIds mantém válidas e corrige inválidas", () => {
    expect(
      reconcileOptionIds(groups, { gw: "w1", gb: "zzz", extra: "x" }),
    ).toEqual({
      gw: "w1",
      gb: "b1",
    });
  });

  it("efeitos: arame, contracapa e resumo", () => {
    const ids = { gw: "w1", gb: "b1" };
    expect(wireColorFor(groups, ids)).toBe("#c9a227");
    expect(backCoverFor(groups, ids)).toEqual({
      kind: "solid",
      colorHex: "#efe6d8",
    });
    expect(backCoverFor([], {})).toEqual({ kind: "same_as_front" });
    expect(optionSummary(groups, ids)).toEqual([
      { groupName: "Cor do arame", optionName: "Dourado", colorHex: "#c9a227" },
      { groupName: "Contracapa", optionName: "Bege", colorHex: null },
    ]);
  });
});

describe("envelope do tema da capa", () => {
  const opt = (id: string, themeId: string | null) => ({
    id,
    name: id,
    colorHex: "#f4b6c8",
    wire: null,
    photoUrl: null,
    backCover: null,
    spreadImageUrl: null,
    interiorLayout: null,
    patternImageUrl: themeId ? `/m/${id}.webp` : null,
    themeId,
  });
  const envelope: OptionGroupView = {
    id: "ge",
    name: "Envelope canguru",
    kind: "envelope",
    defaultOptionId: "liso",
    options: [
      opt("liso", null),
      opt("flores", "t-flores"),
      opt("urso", "t-urso"),
    ],
  };

  it("com capa de um tema, o envelope desse tema vem marcado", () => {
    expect(defaultOptionIds([envelope], ["t-urso"])).toEqual({ ge: "urso" });
    expect(defaultOptionIds([envelope], ["t-outro"])).toEqual({ ge: "liso" });
    expect(defaultOptionIds([envelope])).toEqual({ ge: "liso" });
  });

  it("os do tema aparecem primeiro, marcados como combinando", () => {
    expect(
      optionsInDisplayOrder(envelope, ["t-urso"]).map((t) => [
        t.option.id,
        t.matchesCover,
      ]),
    ).toEqual([
      ["urso", true],
      ["liso", false],
      ["flores", false],
    ]);
  });

  it("'sem' nos acessórios: sai do 3D, aparece como 'Sem ...' e sobrevive à reconciliação", () => {
    const elastic: OptionGroupView = {
      ...envelope,
      id: "gx",
      name: "Elástico",
      kind: "elastic",
      defaultOptionId: "preto",
      options: [opt("preto", null)],
    };
    const ids = { ge: NO_OPTION, gx: NO_OPTION };
    expect(accessoriesFor([envelope, elastic], ids)).toEqual({
      envelopeHex: null,
      envelopeImageUrl: null,
      bookmarkHex: null,
      elasticHex: null,
    });
    expect(optionSummary([envelope, elastic], ids)).toEqual([
      { groupName: "Envelope canguru", optionName: "Sem envelope canguru" },
      { groupName: "Elástico", optionName: "Sem elástico" },
    ]);
    // A capa de um tema não traz o envelope de volta.
    expect(reconcileOptionIds([envelope, elastic], ids, ["t-urso"])).toEqual(
      ids,
    );
  });

  it("'sem' só vale nos acessórios; nos obrigatórios volta o padrão", () => {
    expect(
      reconcileOptionIds(groups, { gw: NO_OPTION, gb: NO_OPTION }),
    ).toEqual({ gw: "w2", gb: "b1" });
  });

  it("a arte do envelope escolhido vai para o 3D", () => {
    expect(accessoriesFor([envelope], { ge: "urso" })).toMatchObject({
      envelopeHex: "#f4b6c8",
      envelopeImageUrl: "/m/urso.webp",
    });
    expect(
      accessoriesFor([envelope], { ge: "liso" }).envelopeImageUrl,
    ).toBeNull();
  });
});

describe("camadas do 3D", () => {
  const info = (id: string, name: string, opts: string[]): OptionGroupView => ({
    id,
    name,
    kind: "info",
    defaultOptionId: null,
    options: opts.map((n, i) => ({
      id: `${id}${i}`,
      name: n,
      colorHex: null,
      photoUrl: null,
      backCover: null,
      spreadImageUrl: null,
      interiorLayout: null,
      patternImageUrl: null,
      themeId: null,
      wire: null,
    })),
  });
  const all = [
    ...groups,
    info("gc", "Calendário", ["Semanal", "Sem calendário"]),
    info("gk", "Envelope canguru", ["Sim", "Não"]),
  ];

  it("ordem: envelope, contracapa, calendário", () => {
    expect(insideLayersFor(all, { gc: "gc0", gk: "gk0" })).toEqual([
      { kind: "envelope" },
      { kind: "back_cover" },
      { kind: "calendar" },
    ]);
  });

  it("opções negativas ou não escolhidas ficam de fora", () => {
    expect(insideLayersFor(all, { gc: "gc1", gk: "gk1" })).toEqual([
      { kind: "back_cover" },
    ]);
    expect(insideLayersFor(all, {})).toEqual([{ kind: "back_cover" }]);
  });

  it("sem grupo de contracapa não há folha de contracapa", () => {
    expect(insideLayersFor([], {})).toEqual([]);
  });

  it("com o grupo próprio de envelope (bolso colorido) o envelope informativo não vira folha", () => {
    const envelope: OptionGroupView = {
      ...info("ge", "Envelope", ["Azul"]),
      kind: "envelope",
    };
    expect(
      insideLayersFor([...all, envelope], { gc: "gc0", gk: "gk0", ge: "ge0" }),
    ).toEqual([{ kind: "back_cover" }, { kind: "calendar" }]);
  });
});

describe("finalização", () => {
  it("valida nome e WhatsApp", () => {
    expect(
      validateCheckout({ customerName: " ", customerWhatsapp: "" }),
    ).toEqual({
      customerName: "Informe seu nome.",
      customerWhatsapp: "Informe seu WhatsApp com DDD.",
    });
    expect(
      validateCheckout({ customerName: "Maria", customerWhatsapp: "(11) 9999" })
        .customerWhatsapp,
    ).toMatch(/Confira o número/);
    expect(
      validateCheckout({
        customerName: "Maria",
        customerWhatsapp: "(11) 99999-8888",
      }),
    ).toEqual({});
  });

  it("erros amigáveis: loja sem aceitar mostra WhatsApp; item indisponível recarrega", () => {
    expect(friendlySubmitError("store_not_accepting").showSellerWhatsapp).toBe(
      true,
    );
    expect(friendlySubmitError("item_unavailable").refreshCart).toBe(true);
    for (const e of [
      "invalid_input",
      "captcha_failed",
      "store_unavailable",
      "store_not_accepting",
      "too_many_pending",
      "item_unavailable",
      "network",
    ] as const) {
      const f = friendlySubmitError(e);
      expect(f.title.length).toBeGreaterThan(0);
      expect(`${f.title} ${f.description}`).not.toMatch(/cr[ée]dito/i);
    }
  });
});

describe("status para a cliente", () => {
  it("nunca fala em créditos", () => {
    for (const label of Object.values(CUSTOMER_STATUS_LABELS))
      expect(label).not.toMatch(/cr[ée]dito/i);
    expect(CUSTOMER_STATUS_LABELS.awaiting_credits).toBe(
      CUSTOMER_STATUS_LABELS.awaiting_approval,
    );
  });

  it("pode cancelar só enquanto pendente", () => {
    expect(customerCanCancel("awaiting_approval")).toBe(true);
    expect(customerCanCancel("awaiting_credits")).toBe(true);
    expect(customerCanCancel("approved")).toBe(false);
    expect(customerCanCancel("cancelled")).toBe(false);
  });

  it("linha do tempo", () => {
    const states = (s: Parameters<typeof timelineFor>[0]) =>
      timelineFor(s).steps.map((x) => x.state);
    expect(states("awaiting_credits")).toEqual([
      "done",
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(states("in_production")).toEqual([
      "done",
      "done",
      "done",
      "current",
      "upcoming",
    ]);
    expect(states("delivered")).toEqual([
      "done",
      "done",
      "done",
      "done",
      "done",
    ]);
    expect(timelineFor("rejected").ended).toBe(true);
    expect(states("rejected")).toEqual([
      "done",
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
  });
});

describe("modelo pronto herda as regras do produto", () => {
  const art = {
    kind: "art" as const,
    artId: "a1",
    pixelSize: { width: 2000, height: 3000 },
  };
  const ready = (
    rules: Partial<import("@capaki/domain").DesignRules> = {},
    locked: string[] = [],
  ) => ({
    rules: {
      texts: "free" as const,
      coverAdjust: true,
      fixedGroupIds: [],
      ...rules,
    },
    lockedTextIds: locked,
    textLayout: [box],
    adjustBySize: { s2: { zoom: 1.5, offsetX: 0, offsetY: 0 } },
  });
  const state = (textBoxes: TextBox[], optionIds = { gw: "w1", gb: "b1" }) => ({
    optionIds,
    design: {
      background: { ...art, adjust: { zoom: 3, offsetX: 1, offsetY: 1 } },
      textBoxes,
      backCover: { kind: "same_as_front" as const },
    },
  });

  it("grupo fixo vai para o padrão da vendedora; os outros ficam", () => {
    expect(applyFixedOptions(groups, { gw: "w1", gb: "b1" }, ["gw"])).toEqual({
      gw: "w2",
      gb: "b1",
    });
    const same = { gw: "w1" };
    expect(applyFixedOptions(groups, same, [])).toBe(same);
  });

  it("modelo abre com as opções dele; grupo fixo sem escolha do modelo usa o padrão do produto", () => {
    // Mesma regra da loja e do 3D do painel.
    expect(
      readyDesignOptionIds(groups, {
        optionDefaults: { gw: "w1", gb: "sumiu" },
        themeIds: [],
        fixedGroupIds: [],
      }),
    ).toEqual({ gw: "w1", gb: "b1" });
    expect(
      readyDesignOptionIds(groups, {
        optionDefaults: { gw: "w1" },
        themeIds: [],
        fixedGroupIds: ["gw"],
      }).gw,
    ).toBe("w1");
    expect(
      readyDesignOptionIds(groups, {
        optionDefaults: {},
        themeIds: [],
        fixedGroupIds: ["gw"],
      }).gw,
    ).toBe("w2");
  });

  it("livre: mantém o que a cliente fez", () => {
    const s = state([{ ...box, text: "Ana", x: 5, colorHex: "#f00" }]);
    expect(enforceReadyRules(ready(), groups, s, "s1", A5, A5)).toEqual(s);
  });

  it("só as palavras: rascunho com fonte trocada recomeça; outro tamanho escala o esperado", () => {
    const words = ready({ texts: "words" });
    expect(
      enforceReadyRules(
        words,
        groups,
        state([{ ...box, fontId: "x" }]),
        "s1",
        A5,
        A5,
      ),
    ).toBeNull();
    const scaled = adaptTextBoxes([{ ...box, text: "Ana" }], A5, A5x2);
    expect(
      enforceReadyRules(words, groups, state(scaled), "s2", A5x2, A5),
    ).not.toBeNull();
  });

  it("texto fixo alterado recomeça", () => {
    expect(
      enforceReadyRules(
        ready({}, ["nome"]),
        groups,
        state([{ ...box, text: "Ana" }]),
        "s1",
        A5,
        A5,
      ),
    ).toBeNull();
  });

  it("enquadramento travado volta ao da vendedora no tamanho; opção fixa corrige a contracapa", () => {
    const r = enforceReadyRules(
      ready({ coverAdjust: false, fixedGroupIds: ["gw", "gb"] }),
      groups,
      state([box]),
      "s2",
      A5,
      A5,
    );
    expect(r?.design.background).toEqual({
      ...art,
      adjust: { zoom: 1.5, offsetX: 0, offsetY: 0 },
    });
    expect(r?.optionIds).toEqual({ gw: "w2", gb: "b1" });
    expect(r?.design.backCover).toEqual({ kind: "solid", colorHex: "#efe6d8" });
    const noAdjust = enforceReadyRules(
      ready({ coverAdjust: false }),
      groups,
      state([box]),
      "s1",
      A5,
      A5,
    );
    expect(noAdjust?.design.background).toEqual(art);
  });
});
