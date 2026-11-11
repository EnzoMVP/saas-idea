// Créditos (spec §5.2, §5.4, §6.10): pedido em espera por falta de crédito, tela de pacotes com
// destaque no de 100, calculadora, compra simulada (sem Mercado Pago) que libera a fila e extrato.
// Loja "espera": 1 crédito de ajuste, pedido #1 reservado e aprovado (consumido), pedido #2 com
// 2 itens em espera. Os testes dependem da ordem: rodam em série.
import { expect, type Locator, type Page, test } from "@playwright/test";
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
const stat = (calc: Locator, label: string) =>
  calc.getByText(label, { exact: true }).locator("..");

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
  const buy = page.getByRole("link", { name: "Compre créditos para liberar" });
  await expect(buy).toHaveAttribute("href", "/painel/creditos");
  await shot(page, "20-pedido-em-espera", true);

  // para a cliente, nada de créditos: só "aguardando aprovação"
  await page.goto(`/pedido/${held.token}`);
  await expect(page.getByTestId("order-status")).toHaveText(
    "Aguardando aprovação",
  );
  await expect(page.getByText(/cr[ée]dito/i)).toHaveCount(0);
});

test("tela de créditos: pacotes, calculadora e extrato", async ({
  page,
  context,
}) => {
  const store = await loginAs(context, "espera");
  const consumed = seedOrder(store, "consumido");
  await page.goto("/painel/creditos");
  await expect(page.getByRole("heading", { name: "Créditos" })).toBeVisible();
  await expect(page.getByTestId("available-credits")).toHaveText("0");
  await expect(
    page.getByText(
      "Saldo baixo: compre créditos avulsos ou suba de plano para não deixar pedidos em espera.",
    ),
  ).toBeVisible();
  await expect(page.getByText("O que é um crédito?")).toBeVisible();

  // Pacotes da spec §5.4, com destaque no de 100
  const packs = page.getByTestId("credit-packs").getByRole("listitem");
  await expect(packs).toHaveCount(5);
  const table: [string, string, string][] = [
    ["30", "R$ 60,00", "R$ 2,00"],
    ["60", "R$ 90,00", "R$ 1,50"],
    ["100", "R$ 99,00", "R$ 0,99"],
    ["300", "R$ 249,00", "R$ 0,83"],
    ["1.000", "R$ 690,00", "R$ 0,69"],
  ];
  for (const [i, [credits, price, unit]] of table.entries()) {
    const pack = packs.nth(i);
    await expect(pack).toContainText(`${credits} créditos`);
    await expect(pack).toContainText(price);
    await expect(pack).toContainText(`${unit} por produto`);
    await expect(
      pack.getByRole("button", { name: `Comprar ${credits}`, exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByText("Mais vendido")).toHaveCount(1);
  await expect(packs.nth(2).getByText("Mais vendido")).toBeVisible();
  await expect(packs.filter({ hasText: "Mais vendido" })).toContainText(
    "100 créditos",
  );

  // Calculadora: 80 produtos × 20 min (padrão) → pacote de 100
  const calc = page
    .getByRole("heading", { name: "Quanto tempo você economiza?" })
    .locator("..");
  await expect(stat(calc, "Horas economizadas")).toContainText("26,7 h/mês");
  await expect(stat(calc, "Pacote ideal")).toContainText("100 créditos");
  await expect(stat(calc, "Custo por mês")).toContainText("R$ 79,20");
  await calc.getByLabel("Quanto tempo você leva hoje em cada capa?").fill("30");
  await expect(stat(calc, "Horas economizadas")).toContainText("40 h/mês");
  await expect(stat(calc, "Por hora economizada")).toContainText("R$ 1,98");
  // 3 passos de 10 no controle deslizante: 110 produtos → pacote de 300, dura ~2 meses
  const slider = calc.getByRole("slider", { name: "Produtos por mês" });
  await slider.focus();
  for (let i = 0; i < 3; i++) await slider.press("ArrowRight");
  await expect(stat(calc, "Horas economizadas")).toContainText("55 h/mês");
  await expect(stat(calc, "Pacote ideal")).toContainText("300 créditos");
  await expect(stat(calc, "Custo por mês")).toContainText("R$ 91,30");
  await expect(calc).toContainText("O pacote de 300 dura cerca de 2 meses");
  await shot(page, "21-creditos", true);

  // Extrato (mais recente primeiro): consumo e reserva do #1, ajuste inicial
  await expect(entries(page)).toHaveCount(3);
  await expect(entries(page).nth(0)).toContainText("Crédito usado");
  await expect(entries(page).nth(0)).toContainText(
    `Pedido #${consumed.number}`,
  );
  await expect(entries(page).nth(1)).toContainText("Reserva para pedido");
  await expect(entries(page).nth(1)).toContainText(
    `Pedido #${consumed.number}`,
  );
  await expect(entries(page).nth(1)).toContainText("-1");
  await expect(entries(page).nth(2)).toContainText("Ajuste manual");
  await expect(entries(page).nth(2)).toContainText("Créditos do teste e2e");
  await expect(entries(page).nth(2)).toContainText("+1");
});

test("comprar créditos (simulado) libera o pedido em espera", async ({
  page,
  context,
}) => {
  const store = await loginAs(context, "espera");
  const held = seedOrder(store, "espera");
  await page.goto("/painel/creditos");
  await page
    .getByRole("button", { name: "Comprar 30 avulsos", exact: true })
    .click();

  // sem MERCADOPAGO_ACCESS_TOKEN: volta com o pagamento pendente e o botão de simulação
  await expect(page).toHaveURL(/pagamento=simulado&id=[0-9a-f-]{36}/);
  await expect(page.getByText("Modo de desenvolvimento:")).toBeVisible();
  await expect(main(page)).toContainText("30 créditos (R$ 60,00)");
  await page
    .getByRole("button", { name: "Simular pagamento aprovado" })
    .click();
  await expect(
    page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "30 créditos adicionados · 1 pedido(s) liberado(s)" }),
  ).toBeVisible();
  await expect(
    page.getByText("Pagamento aprovado: 30 créditos adicionados ao seu saldo."),
  ).toBeVisible();
  await expect(page.getByText("Modo de desenvolvimento:")).toHaveCount(0);

  // 30 comprados − 2 reservados pelo pedido liberado
  await expect(page.getByTestId("available-credits")).toHaveText("28");
  await expect(
    page.getByRole("region", { name: "Saldo" }).getByText("2", { exact: true }),
  ).toBeVisible();
  await expect(entries(page).nth(0)).toContainText("Reserva para pedido");
  await expect(entries(page).nth(0)).toContainText(`Pedido #${held.number}`);
  await expect(entries(page).nth(0)).toContainText("-2");
  await expect(entries(page).nth(1)).toContainText("Créditos avulsos");
  await expect(entries(page).nth(1)).toContainText("30 créditos");
  await expect(entries(page).nth(1)).toContainText("+30");
  await shot(page, "22-compra-simulada", true);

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
