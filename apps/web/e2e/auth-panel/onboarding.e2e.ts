// Cadastro → primeiro uso completo → painel. Cada execução cria uma vendedora nova.
import { tmpdir } from "node:os";
import { expect, type Page, test } from "@playwright/test";

const shots = process.env.SCREENSHOT_DIR ?? `${tmpdir()}/pw-auth-panel`;

async function shot(page: Page, name: string) {
  const project = test.info().project.name;
  await page.screenshot({
    path: `${shots}/${project}-${name}.png`,
    fullPage: true,
  });
}

test("cadastro e primeiro uso", async ({ page }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const email = `e2e-${id}@example.com`;
  const slug = `loja-e2e-${id}`;

  await page.goto("/painel/pedidos");
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fpainel%2Fpedidos/);
  await shot(page, "01-entrar");

  await page.goto("/cadastro");
  await page.getByLabel("Seu nome").fill("Maria Teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("WhatsApp").fill("11988887777");
  await expect(page.getByLabel("WhatsApp")).toHaveValue("(11) 98888-7777");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-1");
  await shot(page, "02-cadastro");
  await page.getByRole("button", { name: "Criar minha conta" }).click();

  // Etapa 1: loja
  await expect(page).toHaveURL(/\/painel\/comecar/);
  await expect(page.getByLabel("WhatsApp")).toHaveValue("(11) 98888-7777");
  await page.getByLabel("Nome da loja").fill("Loja E2E Ateliê");
  await expect(page.getByLabel("Link da loja")).toHaveValue("loja-e2e-atelie");
  await page.getByLabel("Link da loja").fill("painel");
  await expect(page.getByText("Este link é reservado")).toBeVisible();
  await page.getByLabel("Link da loja").fill(slug);
  await expect(page.getByText("Link disponível!")).toBeVisible();
  await shot(page, "03-etapa1");
  await page.getByRole("button", { name: "Criar minha loja" }).click();
  await expect(page.getByText("criada em")).toBeVisible();
  await shot(page, "04-etapa1-imagens");
  await page.getByRole("link", { name: "Continuar" }).click();

  // Etapa 2: produto (universitário vai para A3)
  await expect(
    page.getByRole("heading", { name: "Primeiro produto" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Universitário/ }).click();
  await expect(page.getByText(/não cabe numa folha A4/)).toBeVisible();
  await page.getByRole("button", { name: /^A5/ }).click();
  await page.getByLabel("Preço").fill("59,90");
  await shot(page, "05-etapa2");
  await page.getByRole("button", { name: "Salvar produto" }).click();

  // Etapa 3: opções sugeridas
  await expect(
    page.getByRole("heading", { name: "Opções do produto" }),
  ).toBeVisible();
  await shot(page, "06-etapa3");
  await page.getByRole("button", { name: "Salvar opções" }).click();

  // Etapa 4: capas
  await expect(page.getByRole("heading", { name: "Suas capas" })).toBeVisible();
  await page.getByRole("button", { name: "Já subi minhas capas" }).click();

  // Etapa 5: folha de teste
  await expect(
    page.getByRole("heading", { name: "Folha de teste" }),
  ).toBeVisible();
  const href = await page
    .getByRole("link", { name: /Baixar folha de teste/ })
    .getAttribute("href");
  expect(href).toBeTruthy();
  const pdf = await page.request.get(href ?? "");
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  await shot(page, "07-etapa5");
  await page
    .getByRole("button", { name: "Imprimi e as medidas bateram" })
    .click();

  // Etapa 6: loja no ar
  await expect(page.getByRole("heading", { name: "Loja no ar" })).toBeVisible();
  await expect(page.getByText(slug)).toBeVisible();
  await shot(page, "08-etapa6");
  await page.getByRole("button", { name: "Ir para o início" }).click();

  // Início
  await expect(page).toHaveURL(/\/painel$/);
  await expect(
    page.getByRole("heading", { name: "Olá, Maria!" }),
  ).toBeVisible();
  await shot(page, "09-inicio");
});
