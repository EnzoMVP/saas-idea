import { describe, expect, it } from "vitest";
import {
  buildCustomerContactMessage,
  buildOrderStatusMessage,
  buildOrderSubmittedMessage,
  buildStoreContactMessage,
  customerContactLink,
  DEFAULT_CUSTOMER_CONTACT_TEMPLATE,
  effectiveCustomerContactTemplate,
  formatBrazilPhone,
  isValidBrazilWhatsapp,
  maskBrazilPhoneInput,
  normalizeBrazilWhatsapp,
  waMeLink,
} from "./whatsapp";

describe("normalizeBrazilWhatsapp", () => {
  it.each([
    ["(11) 99999-8888", "5511999998888"],
    ["11999998888", "5511999998888"],
    ["+55 11 99999-8888", "5511999998888"],
    ["5511999998888", "5511999998888"],
    ["011 99999 8888", "5511999998888"],
    ["(21) 3333-4444", "552133334444"],
    ["552133334444", "552133334444"],
    // DDD 55 (RS) sem DDI: 11 dígitos é número nacional
    ["55999998888", "5555999998888"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeBrazilWhatsapp(input)).toBe(expected);
  });

  it.each([
    "",
    "1234",
    "(11) 8999-88888", // 11 dígitos sem 9 na frente do assinante
    "(01) 99999-8888", // DDD inválido
    "(10) 99999-8888",
    "(11) 1333-4444", // fixo começando com 1
    "551199999888877",
  ])("rejeita %s", (input) => {
    expect(normalizeBrazilWhatsapp(input)).toBeNull();
    expect(isValidBrazilWhatsapp(input)).toBe(false);
  });
});

describe("maskBrazilPhoneInput", () => {
  it.each([
    ["", ""],
    ["1", "(1"],
    ["11", "(11"],
    ["119", "(11) 9"],
    ["119999", "(11) 9999"],
    ["1199998", "(11) 9999-8"],
    ["1133334444", "(11) 3333-4444"],
    ["11999998888", "(11) 99999-8888"],
    ["11999998888123", "(11) 99999-8888"],
    ["5511999998888", "(11) 99999-8888"],
  ])("%s → %s", (input, expected) => {
    expect(maskBrazilPhoneInput(input)).toBe(expected);
  });
});

describe("formatBrazilPhone", () => {
  it("formata com e sem DDI", () => {
    expect(formatBrazilPhone("5511999998888")).toBe("(11) 99999-8888");
    expect(formatBrazilPhone("552133334444")).toBe("(21) 3333-4444");
    expect(formatBrazilPhone("11999998888")).toBe("(11) 99999-8888");
  });
  it("número estrangeiro sai com +", () => {
    expect(formatBrazilPhone("351912345678901")).toBe("+351912345678901");
  });
});

describe("waMeLink", () => {
  it("monta link sem e com texto codificado", () => {
    expect(waMeLink("+55 (11) 99999-8888")).toBe("https://wa.me/5511999998888");
    expect(waMeLink("5511999998888", "Olá & tchau\n#1")).toBe(
      "https://wa.me/5511999998888?text=Ol%C3%A1%20%26%20tchau%0A%231",
    );
  });
});

describe("mensagens", () => {
  it("pedido enviado lista itens, total e link", () => {
    const msg = buildOrderSubmittedMessage({
      storeName: "Ana Papelaria",
      orderNumber: 1234,
      customerName: "Maria",
      items: [
        {
          productName: "Agenda 2027",
          sizeLabel: "A5",
          quantity: 2,
          unitPriceCents: 6000,
          options: ["Arame: Dourado", "Miolo: Floral"],
        },
        {
          productName: "Caderno",
          sizeLabel: "Universitário",
          quantity: 1,
          unitPriceCents: 7000,
        },
      ],
      totalCents: 19000,
      trackingUrl: "https://x.com/pedido/abc",
    });
    expect(msg).toContain("pedido *#1234*");
    expect(msg).toContain("1. Agenda 2027 (A5) — 2× R$ 60,00");
    expect(msg).toContain("   Arame: Dourado · Miolo: Floral");
    expect(msg).toContain("2. Caderno (Universitário) — 1× R$ 70,00");
    expect(msg).toContain("*Total: R$ 190,00*");
    expect(msg).toContain("Nome: Maria");
    expect(msg).toContain("https://x.com/pedido/abc");
    expect(msg).not.toMatch(/cr[ée]dito/i);
  });

  it("contato com e sem pedido", () => {
    expect(buildStoreContactMessage({ storeName: "Ana" })).toBe(
      "Olá, Ana! Vim pela sua loja e gostaria de fazer um pedido.",
    );
    expect(
      buildStoreContactMessage({
        storeName: "Ana",
        orderNumber: 7,
        trackingUrl: "https://x/pedido/t",
      }),
    ).toBe(
      "Olá, Ana! Tenho uma dúvida sobre o meu pedido #7.\nhttps://x/pedido/t",
    );
  });

  it("status para a cliente usa o primeiro nome", () => {
    expect(
      buildOrderStatusMessage({
        customerName: "Maria Souza",
        storeName: "Ana Papelaria",
        orderNumber: 9,
        statusLabel: "Aprovado",
      }),
    ).toBe(
      "Olá, Maria! Aqui é da Ana Papelaria. Seu pedido #9 está: *Aprovado*.",
    );
  });
});

describe("mensagem do Chamar no WhatsApp", () => {
  const vars = {
    customerName: "Júlia Conceição",
    storeName: "Papelaria Ária & Cia",
    orderNumber: 42,
    trackingUrl: "https://capaki.app/pedido/tok_1",
  };

  it("vazio, nulo ou só espaços usa o padrão", () => {
    const expected =
      "Olá Júlia, aqui é a loja Papelaria Ária & Cia, estou entrando em contato sobre o seu pedido #42.";
    expect(buildCustomerContactMessage(null, vars)).toBe(expected);
    expect(buildCustomerContactMessage(undefined, vars)).toBe(expected);
    expect(buildCustomerContactMessage("   \n ", vars)).toBe(expected);
    expect(effectiveCustomerContactTemplate("")).toBe(
      DEFAULT_CUSTOMER_CONTACT_TEMPLATE,
    );
  });

  it("troca todas as variáveis, repetidas, com espaços e maiúsculas", () => {
    expect(
      buildCustomerContactMessage(
        "Oi, {cliente}! {Loja} aqui 💐\nPedido #{ pedido } → {link}\n{cliente}, obrigada!",
        vars,
      ),
    ).toBe(
      "Oi, Júlia! Papelaria Ária & Cia aqui 💐\nPedido #42 → https://capaki.app/pedido/tok_1\nJúlia, obrigada!",
    );
  });

  it("variável desconhecida fica como está e valores não são trocados de novo", () => {
    expect(
      buildCustomerContactMessage("{nome} {cliente} {{pedido}}", {
        ...vars,
        customerName: "{loja}",
      }),
    ).toBe("{nome} {loja} {42}");
  });

  it("cliente sem nome: some a variável sem deixar espaço ou vírgula sobrando", () => {
    const noName = { ...vars, customerName: null };
    expect(buildCustomerContactMessage(null, noName)).toBe(
      "Olá, aqui é a loja Papelaria Ária & Cia, estou entrando em contato sobre o seu pedido #42.",
    );
    expect(
      buildCustomerContactMessage("Olá, {cliente}! Tudo bem?", noName),
    ).toBe("Olá! Tudo bem?");
    expect(
      buildCustomerContactMessage("{cliente}, seu pedido #{pedido}", noName),
    ).toBe("seu pedido #42");
    expect(
      buildCustomerContactMessage("Oi {cliente} da {loja}", {
        ...noName,
        customerName: "  ",
      }),
    ).toBe("Oi da Papelaria Ária & Cia");
  });

  it("sem link: a variável some no fim da linha", () => {
    expect(
      buildCustomerContactMessage(
        "Pedido #{pedido}\nAcompanhe: {link}\nBeijos",
        {
          ...vars,
          trackingUrl: null,
        },
      ),
    ).toBe("Pedido #42\nAcompanhe:\nBeijos");
  });

  it("normaliza quebras de linha do Windows", () => {
    expect(buildCustomerContactMessage("A\r\nB {pedido}", vars)).toBe(
      "A\nB 42",
    );
  });

  it("link wa.me codifica acentos, &, # e quebras de linha", () => {
    const url = customerContactLink(
      "+55 (21) 97777-2002",
      "Olá {cliente} & {loja}\n#{pedido}",
      vars,
    );
    expect(url).toBe(
      "https://wa.me/5521977772002?text=Ol%C3%A1%20J%C3%BAlia%20%26%20Papelaria%20%C3%81ria%20%26%20Cia%0A%2342",
    );
    expect(new URL(url).searchParams.get("text")).toBe(
      "Olá Júlia & Papelaria Ária & Cia\n#42",
    );
  });
});
