// Lado da cliente (spec §4.2, §4.7): pedido pela loja /{slug} de ponta a ponta e a página de
// acompanhamento /pedido/[token] com a linha do tempo e "Cancelar e corrigir".
// Loja "loja": 10 créditos, um pedido já em produção (semeado).
import { expect, type Page, test } from "@playwright/test";
import { escapeRe, seedOrder, seedStore, shot, waText } from "./fixtures";

const steps = (page: Page) =>
  page.getByRole("list", { name: "Andamento do pedido" }).getByRole("listitem");

async function expectTimeline(
  page: Page,
  expected: [string, "done" | "current" | "upcoming"][],
) {
  await expect(steps(page)).toHaveCount(expected.length);
  for (const [i, [label, state]] of expected.entries()) {
    await expect(steps(page).nth(i)).toContainText(label);
    await expect(steps(page).nth(i)).toHaveAttribute("data-state", state);
  }
}

test.beforeEach(async ({ page }) => {
  // carrinho e rascunhos ficam no navegador: começa limpo
  await page.goto(`/${seedStore("loja").slug}`);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
});

test("pedido pela loja: personalizar, carrinho, envio, sucesso, acompanhamento e cancelar", async ({
  page,
}) => {
  const store = seedStore("loja");
  await page.goto(`/${store.slug}`);
  await expect(page.getByRole("heading", { name: store.name })).toBeVisible();
  await page.getByRole("link", { name: /Agenda 2027/ }).click();
  await expect(
    page.getByRole("heading", { name: "Agenda 2027" }),
  ).toBeVisible();
  // 3 modelos na grade (o primeiro também aparece nos destaques)
  await expect(
    page.getByTestId("design-grid").getByTestId("design-card"),
  ).toHaveCount(3);
  const cover = page
    .getByTestId("design-grid")
    .getByTestId("design-card")
    .first()
    .locator("img");
  await expect(cover).toHaveJSProperty("complete", true);
  expect(await cover.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(
    300,
  );

  // personalizar o modelo
  await page
    .getByTestId("design-grid")
    .getByTestId("design-card")
    .first()
    .click();
  await expect(page).toHaveURL(/personalizar\?modelo=/);
  // textos do layout padrão no editor de capa: toca no texto, edita e "Pronto"
  await expect(page.getByTestId("cover-canvas")).toBeVisible();
  await page.getByRole("button", { name: "Seu nome", exact: true }).click();
  const text = page.getByRole("textbox", { name: "Texto", exact: true });
  await expect(text).toHaveValue("Seu nome");
  await text.fill("Sofia Cliente");
  await page.getByRole("button", { name: "Pronto" }).click();
  await expect(
    page.getByRole("button", { name: "Sofia Cliente", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Rosa", exact: true }).click();
  await page.getByRole("button", { name: "Aumentar quantidade" }).click();
  await expect(page.getByTestId("customize-total")).toHaveText("R$ 120,00");
  await shot(page, "30-personalizar");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Adicionado ao carrinho!")).toBeVisible();
  await page.getByRole("link", { name: "Ver carrinho e finalizar" }).click();

  // carrinho e checkout: só aqui pede nome e WhatsApp
  await expect(page).toHaveURL(new RegExp(`/${store.slug}/carrinho$`));
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await expect(page.getByTestId("cart-line")).toContainText("Rosa");
  await expect(page.getByTestId("cart-total")).toHaveText("R$ 120,00");
  await expect(
    page.getByText(
      "O pagamento e a entrega são combinados diretamente com a vendedora.",
    ),
  ).toBeVisible();
  await page.getByLabel("Seu nome").fill("Sofia Cliente");
  await page.getByLabel("Seu WhatsApp").fill("21987650001");
  await expect(page.getByLabel("Seu WhatsApp")).toHaveValue("(21) 98765-0001");
  await shot(page, "31-carrinho", true);
  await page.getByTestId("submit-order").click();

  // sucesso com o wa.me da vendedora e a mensagem pronta
  await expect(page.getByTestId("order-success")).toBeVisible({
    timeout: 40_000,
  });
  const heading = page.getByRole("heading", { name: /Pedido #\d+ enviado/ });
  await expect(heading).toBeVisible();
  const number = Number((await heading.textContent())?.match(/#(\d+)/)?.[1]);
  expect(number).toBeGreaterThan(seedOrder(store, "producao").number);
  await expect(page.getByTestId("order-success")).toContainText("R$ 120,00");
  const wa = page.getByRole("link", {
    name: "Falar com a vendedora no WhatsApp",
  });
  const href = await wa.getAttribute("href");
  expect(href).toMatch(
    new RegExp(`^https://wa\\.me/${store.whatsapp}\\?text=`),
  );
  expect(waText(href)).toMatch(
    new RegExp(
      `^${escapeRe(`Oi! Fiz o pedido #${number} na sua loja: 2× Agenda 2027 A5. Total R$ 120,00. Acompanhar: `)}https?://\\S+/pedido/[\\w-]+$`,
    ),
  );
  await shot(page, "32-sucesso");

  // acompanhamento: aguardando aprovação, sem falar de créditos
  await page.getByRole("link", { name: /Acompanhar pedido/ }).click();
  await expect(page).toHaveURL(/\/pedido\/[\w-]+$/);
  expect(waText(href)).toContain(new URL(page.url()).pathname);
  await expect(page.getByTestId("order-status")).toHaveText(
    "Aguardando aprovação",
  );
  await expect(page.getByText(`Pedido #${number}`)).toBeVisible();
  await expectTimeline(page, [
    ["Pedido enviado", "done"],
    ["Aguardando aprovação", "current"],
    ["Aprovado", "upcoming"],
    ["Em produção", "upcoming"],
    ["Entregue", "upcoming"],
  ]);
  await expect(page.getByRole("main")).toContainText("A5 · 2× R$ 60,00");
  await expect(page.getByRole("main")).toContainText("Rosa");
  await expect(page.getByText(/cr[ée]dito/i)).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Falar com a vendedora" }),
  ).toHaveAttribute("href", new RegExp(`^https://wa\\.me/${store.whatsapp}`));
  await shot(page, "33-acompanhamento", true);

  // cancelar e corrigir: volta ao carrinho com o item como estava
  await page.getByTestId("cancel-order").click();
  await expect(page.getByText("Cancelar para corrigir?")).toBeVisible();
  await page.getByTestId("confirm-cancel").click();
  await expect(page).toHaveURL(new RegExp(`/${store.slug}/carrinho$`));
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await expect(page.getByTestId("cart-total")).toHaveText("R$ 120,00");

  // o pedido cancelado não pode ser cancelado de novo
  await page.goBack();
  await page.reload();
  await expect(page.getByTestId("order-status")).toHaveText("Cancelado");
  await expect(page.getByTestId("cancel-order")).toHaveCount(0);
});

test("acompanhamento de pedido em produção: linha do tempo, sem cancelar", async ({
  page,
}) => {
  const order = seedOrder(seedStore("loja"), "producao");
  await page.goto(`/pedido/${order.token}`);
  await expect(page.getByTestId("order-status")).toHaveText("Em produção");
  await expect(
    page.getByText("Seu pedido está sendo produzido."),
  ).toBeVisible();
  await expectTimeline(page, [
    ["Pedido enviado", "done"],
    ["Aguardando aprovação", "done"],
    ["Aprovado", "done"],
    ["Em produção", "current"],
    ["Entregue", "upcoming"],
  ]);
  await expect(page.getByTestId("cancel-order")).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Agenda 2027");
  await expect(page.getByRole("main")).toContainText("R$ 60,00");
  await shot(page, "34-acompanhamento-producao", true);

  // token inválido: 404
  const res = await page.goto("/pedido/token-que-nao-existe-123456");
  expect(res?.status()).toBe(404);
});
