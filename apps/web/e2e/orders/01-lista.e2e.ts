// Lista de pedidos do painel: abas, contadores e filtros (spec §6.8). Loja "lista": só leitura.
import { expect, type Page, test } from "@playwright/test";
import { loginAs, seedOrder, seedStore, shot } from "./fixtures";

const tabs = (page: Page) =>
  page.getByRole("navigation", { name: "Filtrar pedidos" });
const tab = (page: Page, label: string) =>
  tabs(page).getByRole("link", { name: new RegExp(`^${label}\\s*\\d+$`) });

test("abas com contadores e filtro por status", async ({ page, context }) => {
  const store = await loginAs(context, "lista");
  await page.goto("/painel/pedidos");
  await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();

  const expected: [string, number][] = [
    ["Novos", 2],
    ["Em espera", 1],
    ["Aprovados", 1],
    ["Em produção", 1],
    ["Entregues", 2],
    ["Encerrados", 3],
  ];
  for (const [label, n] of expected)
    await expect(tab(page, label)).toHaveText(`${label}${n}`);
  await expect(tab(page, "Novos")).toHaveAttribute("aria-current", "page");
  // saldo no topo: 7 créditos − 6 usados − 1 reservado (o "expirado" devolveu o seu)
  await expect(page.getByRole("link", { name: /créditos?$/ })).toContainText(
    "1 crédito",
  );
  await shot(page, "01-lista-novos", true);

  // Novos: pendentes em ordem de chegada (mais antigo primeiro)
  const list = page.getByTestId("order-list").getByRole("listitem");
  await expect(list).toHaveCount(2);
  await expect(list.nth(0)).toContainText(
    `#${seedOrder(store, "novo1").number}`,
  );
  await expect(list.nth(0)).toContainText("Alice Novo");
  await expect(list.nth(1)).toContainText("Bruna Novo");
  await expect(list.nth(0)).toContainText("R$ 60,00");

  // Em espera: aviso com "Subir de plano" e o pedido de 2 itens
  await tab(page, "Em espera").click();
  await expect(page).toHaveURL(/aba=em-espera/);
  await expect(tab(page, "Em espera")).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText("Estes pedidos chegaram sem créditos disponíveis."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Subir de plano" }),
  ).toHaveAttribute("href", "/painel/creditos#plano");
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText("Iris Espera");
  await expect(list.first()).toContainText("2 itens");

  await tab(page, "Aprovados").click();
  await expect(page).toHaveURL(/aba=aprovados/);
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText("Carla Aprovado");

  await tab(page, "Em produção").click();
  await expect(page).toHaveURL(/aba=em-producao/);
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText("Diana Producao");

  await tab(page, "Entregues").click();
  await expect(page).toHaveURL(/aba=entregues/);
  await expect(list).toHaveCount(2);
  // mais recentes primeiro
  await expect(list.nth(0)).toContainText("Fabi Entregue");
  await expect(list.nth(1)).toContainText("Elisa Entregue");

  // Encerrados: mostra o selo de cada status final
  await tab(page, "Encerrados").click();
  await expect(page).toHaveURL(/aba=encerrados/);
  await expect(list).toHaveCount(3);
  await expect(
    list.filter({ hasText: "Gabi Recusado" }).getByText("Recusado", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    list.filter({ hasText: "Hana Cancelado" }).getByText("Cancelado", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    list.filter({ hasText: "Julia Expirado" }).getByText("Expirado", {
      exact: true,
    }),
  ).toBeVisible();
  await shot(page, "02-lista-encerrados", true);

  // aba inválida cai em "Novos"; o item abre o detalhe
  await page.goto("/painel/pedidos?aba=nada");
  await expect(tab(page, "Novos")).toHaveAttribute("aria-current", "page");
  await list.first().getByRole("link").click();
  await expect(page).toHaveURL(
    new RegExp(`/painel/pedidos/${seedOrder(store, "novo1").id}$`),
  );
  await expect(
    page.getByRole("heading", {
      name: `Pedido #${seedOrder(store, "novo1").number}`,
    }),
  ).toBeVisible();
});

test("pedido de outra loja não abre", async ({ page, context }) => {
  // entra como a vendedora "acoes" e tenta abrir um pedido da loja "lista" (RLS)
  const other = seedOrder(seedStore("lista"), "novo1");
  await loginAs(context, "acoes");
  const res = await page.goto(`/painel/pedidos/${other.id}`);
  expect(res?.status()).toBe(404);
});
