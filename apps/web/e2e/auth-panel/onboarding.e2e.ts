// Cadastro → primeiro uso completo → painel. Cada execução cria uma vendedora nova.
import { tmpdir } from "node:os";
import { expect, type Page, test } from "@playwright/test";
import { buyFirstPack, disableTour, leaveContact } from "./tour-helpers";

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

  await leaveContact(page, email);
  await page.getByLabel("Seu nome").fill("Maria Teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("WhatsApp").fill("11988887777");
  await expect(page.getByLabel("WhatsApp")).toHaveValue("(11) 98888-7777");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-1");
  await shot(page, "02-cadastro");
  await page.getByRole("button", { name: "Criar minha conta" }).click();

  // Etapa 1: loja, com o caminho todo da plataforma explicado
  await expect(page).toHaveURL(/\/painel\/comecar/);
  await expect(page.getByText("Como a sua loja funciona")).toBeVisible();
  await buyFirstPack(page);
  await expect(page.getByLabel("WhatsApp")).toHaveValue("(11) 98888-7777");
  await page.getByLabel("Nome da loja").fill("Loja E2E Ateliê");
  await expect(page.getByLabel("Link da loja")).toHaveValue("loja-e2e-atelie");
  await page.getByLabel("Link da loja").fill("painel");
  await expect(page.getByText("Este link é reservado")).toBeVisible();
  await page.getByLabel("Link da loja").fill(slug);
  await expect(page.getByText("Link disponível!")).toBeVisible();
  await shot(page, "03-etapa1");
  await page.getByRole("button", { name: "Criar minha loja" }).click();
  // Loja criada: o tutorial guiado começa no Início (coberto em tour.e2e.ts); aqui ele fica desligado.
  await expect(page).toHaveURL(/\/painel$/);
  await disableTour(slug);
  await page.goto("/painel/comecar?passo=1");
  await expect(page.getByText("criada em")).toBeVisible();
  await shot(page, "04-etapa1-imagens");
  await page.getByRole("link", { name: "Continuar" }).click();

  // Etapa 2: materiais (produtos só saem deles)
  await expect(
    page.getByRole("heading", { name: "Seus materiais" }),
  ).toBeVisible();
  await expect(
    page.getByText(/só podem ser montados com os materiais/),
  ).toBeVisible();
  await shot(page, "05-etapa2");
  // Sem materiais, a etapa do produto manda voltar.
  await page.goto("/painel/comecar?passo=3");
  await expect(
    page.getByText(/cadastre antes pelo menos um tamanho/),
  ).toBeVisible();
  await page.getByRole("link", { name: "Voltar para os materiais" }).click();
  await page.getByRole("link", { name: "Cadastrar meus materiais" }).click();
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Adicionar tamanho" }).click();
  await dialog.getByRole("button", { name: /^A5/ }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Adicionar tipo de capa" }).click();
  await dialog.getByRole("button", { name: /^Capa dura com dobra/ }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/painel/comecar?passo=2");
  await expect(page.getByText("Meus tamanhos: 1")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  // Etapa 3: produto montado com os materiais
  await expect(
    page.getByRole("heading", { name: "Seu primeiro produto" }),
  ).toBeVisible();
  await page.getByLabel(/^Preço A5/).fill("59,90");
  await shot(page, "06-etapa3");
  await page.getByRole("button", { name: "Criar produto" }).click();

  // Etapa 4: capas e temas
  await expect(
    page.getByRole("heading", { name: "Capas e temas" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Já subi minhas capas" }).click();

  // Etapa 5: modelos prontos (a cliente só troca os textos)
  await expect(
    page.getByRole("heading", { name: "Modelos prontos" }),
  ).toBeVisible();
  await expect(
    page.getByText("Importante: a cliente só troca os textos"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Colocar os textos de/ }),
  ).toHaveAttribute("href", /\/painel\/produtos\/[0-9a-f-]{36}\/layout$/);
  await shot(page, "07-etapa5");
  await page.getByRole("button", { name: "Já coloquei os textos" }).click();

  // Etapa 6: fontes (a plataforma já tem as mais usadas)
  await expect(page.getByRole("heading", { name: "Fontes" })).toBeVisible();
  await expect(page.getByText(/A plataforma já tem/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ver fontes e adicionar as minhas" }),
  ).toHaveAttribute("href", "/painel/loja/fontes");
  await shot(page, "08-etapa6");
  await page
    .getByRole("button", { name: "As fontes da plataforma me atendem" })
    .click();

  // Etapa 7: folha de teste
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
  await page
    .getByRole("button", { name: "Imprimi e as medidas bateram" })
    .click();

  // Etapa 8: loja no ar
  await expect(page.getByRole("heading", { name: "Loja no ar" })).toBeVisible();
  await expect(page.getByText(slug)).toBeVisible();
  await shot(page, "09-etapa8");
  await page.getByRole("button", { name: "Ir para o início" }).click();

  // Início
  await expect(page).toHaveURL(/\/painel$/);
  await expect(
    page.getByRole("heading", { name: "Olá, Maria!" }),
  ).toBeVisible();
  await shot(page, "10-inicio");
});
