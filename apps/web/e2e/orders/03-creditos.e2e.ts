// Créditos (spec §5.2, §5.5, §6.10): pedido em espera por falta de crédito, tela de Créditos com os
// planos mensais e o extrato, assinatura simulada (sem Mercado Pago) que libera a fila.
// Loja "espera": 1 crédito de ajuste, pedido #1 reservado e aprovado (consumido), pedido #2 com
// 2 itens em espera. Os testes dependem da ordem: rodam em série.
import { expect, type Page, test } from "@playwright/test";
import { loginAs, seedOrder, shot } from "./fixtures";

test.describe.configure({ mode: "serial" });

// O layout do painel já tem um <main>; o conteúdo da página é o mais interno.
const main = (page: Page) => page.getByRole("main").last();
const tab = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Filtrar pedidos" })
    .getByRole("link", { name: new RegExp(`^${label}\\s*\\d+$`) });
const entries = (page: Page) =>
  page.getByTestId("statement").getByRole("listitem");

test("pedido sem crédito fica em espera", async ({ page, context }) => {
  const store = await loginAs(context, "espera");
  const held = seedOrder(store, "espera");

  await page.goto("/painel/pedidos");
  await expect(tab(page, "Em espera")).toHaveText("Em espera1");
  await expect(tab(page, "Novos")).toHaveText("Novos0");
  await expect(
    page.getByText("Nenhum pedido novo por enquanto."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /créditos?$/ })).toContainText(
    "0 créditos",
  );

  await page.goto(`/painel/pedidos/${held.id}`);
  await expect(
    main(page).locator("header").getByText("Em espera (sem créditos)"),
  ).toBeVisible();
  await expect(
    page.getByText("Pedido em espera por falta de créditos"),
  ).toBeVisible();
  await expect(main(page)).toContainText(
    "Você tem 0 créditos disponíveis; este pedido precisa de 2.",
  );
  await expect(
    page.getByRole("button", { name: "Aprovar pedido" }),
  ).toHaveCount(0);
  const buy = page.getByRole("link", { name: "Suba de plano para liberar" });
  await expect(buy).toHaveAttribute("href", "/painel/creditos#plano");
  await shot(page, "20-pedido-em-espera", true);

  // para a cliente, nada de créditos: só "aguardando aprovação"
  await page.goto(`/pedido/${held.token}`);
  await expect(page.getByTestId("order-status")).toHaveText(
    "Aguardando aprovação",
  );
  await expect(page.getByText(/cr[ée]dito/i)).toHaveCount(0);
});

test("tela de créditos: planos e extrato", async ({ page, context }) => {
  const store = await loginAs(context, "espera");
  const consumed = seedOrder(store, "consumido");
  await page.goto("/painel/creditos");
  await expect(page.getByRole("heading", { name: "Créditos" })).toBeVisible();
  await expect(page.getByTestId("available-credits")).toHaveText("0");
  await expect(page.getByText(/^Saldo baixo: suba de plano/)).toBeVisible();
  await expect(page.getByText("O que é um crédito?")).toBeVisible();
  await expect(page.getByText(/avulso/i)).toHaveCount(0);

  // Sem assinatura: os 3 planos mensais (§5.4) para assinar
  await expect(page.getByTestId("plan-status")).toHaveText("Sem plano");
  const plans = page.getByTestId("plan-options").getByRole("listitem");
  await expect(plans).toHaveCount(3);
  const table: [string, string, string][] = [
    ["Inicial", "R$ 89,90", "30 créditos/mês"],
    ["Popular", "R$ 159,90", "80 créditos/mês"],
    ["Escala", "R$ 599,00", "400 créditos/mês"],
  ];
  for (const [i, [name, price, credits]] of table.entries()) {
    const plan = plans.nth(i);
    await expect(plan).toContainText(name);
    await expect(plan).toContainText(price);
    await expect(plan).toContainText(credits);
    await expect(
      plan.getByRole("button", { name: `Assinar ${name}`, exact: true }),
    ).toBeVisible();
  }
  await shot(page, "21-creditos", true);

  // Extrato (mais recente primeiro): consumo e reserva do #1, ajuste inicial
  await expect(entries(page)).toHaveCount(3);
  await expect(entries(page).nth(0)).toContainText("Crédito usado");
  await expect(entries(page).nth(0)).toContainText(
    `Pedido #${consumed.number}`,
  );
  await expect(entries(page).nth(1)).toContainText("Reserva para pedido");
  await expect(entries(page).nth(2)).toContainText("Ajuste manual");
  await expect(entries(page).nth(2)).toContainText("+1");
});

test("assinar o plano (simulado) libera o pedido em espera", async ({
  page,
  context,
}) => {
  const store = await loginAs(context, "espera");
  const held = seedOrder(store, "espera");
  await page.goto("/painel/creditos");
  const inicial = page
    .getByTestId("plan-options")
    .getByRole("listitem")
    .filter({ hasText: "Inicial" });
  await inicial
    .getByRole("button", { name: "Assinar Inicial", exact: true })
    .click();

  // sem MERCADOPAGO_ACCESS_TOKEN: cartão de teste simulado no lugar do Brick
  await expect(page.getByText("Modo de desenvolvimento:")).toBeVisible();
  await inicial
    .getByRole("button", {
      name: /^Assinar Inicial · R\$ 89,90\/mês \(cartão de teste/,
    })
    .click();
  await expect(
    page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Pagamento aprovado: plano ativo" }),
  ).toBeVisible();
  await expect(page.getByTestId("plan-status")).toHaveText("Ativo");
  await expect(page.getByText(/^Próxima cobrança em/)).toBeVisible();

  // 30 do plano − 2 reservados pelo pedido liberado
  await expect(page.getByTestId("available-credits")).toHaveText("28");
  await expect(entries(page).nth(0)).toContainText("Reserva para pedido");
  await expect(entries(page).nth(0)).toContainText(`Pedido #${held.number}`);
  await expect(entries(page).nth(0)).toContainText("-2");
  await expect(entries(page).nth(1)).toContainText(
    "Mensalidade do plano Inicial",
  );
  await expect(entries(page).nth(1)).toContainText("+30");
  await shot(page, "22-plano-assinado", true);

  // Subir de plano: só a diferença proporcional, créditos na hora
  const popular = page
    .getByTestId("plan-options")
    .getByRole("listitem")
    .filter({ hasText: "Popular" });
  await popular.getByRole("button", { name: /^Subir agora · R\$/ }).click();
  await popular
    .getByRole("button", {
      name: /^Pagar R\$ .* e subir para o Popular \(cartão de teste/,
    })
    .click();
  await expect(
    page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Pronto: plano Popular ativo e +50 créditos" }),
  ).toBeVisible();
  await expect(page.getByTestId("available-credits")).toHaveText("78");
  await expect(entries(page).nth(0)).toContainText(
    "Troca para o plano Popular",
  );

  // o pedido saiu da espera e está nos novos, pronto para aprovar
  await page.goto("/painel/pedidos");
  await expect(tab(page, "Em espera")).toHaveText("Em espera0");
  await expect(tab(page, "Novos")).toHaveText("Novos1");
  await expect(page.getByTestId("order-list")).toContainText("Quésia Espera");
  await page.goto(`/painel/pedidos/${held.id}`);
  await expect(
    main(page).locator("header").getByText("Aguardando aprovação"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Aprovar pedido" }),
  ).toBeVisible();
  await expect(
    page.getByText("Pedido em espera por falta de créditos"),
  ).toHaveCount(0);
});
