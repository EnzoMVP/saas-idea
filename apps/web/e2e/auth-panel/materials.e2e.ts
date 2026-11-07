// Meus materiais → novo produto montado em cima deles. Cada execução cria uma vendedora nova.
import { tmpdir } from "node:os";
import { expect, type Page, test } from "@playwright/test";
import { buyFirstPack, disableTour, leaveContact } from "./tour-helpers";

const shots = process.env.SCREENSHOT_DIR ?? `${tmpdir()}/pw-auth-panel`;

async function shot(page: Page, name: string) {
  const project = test.info().project.name;
  await page.screenshot({
    path: `${shots}/${project}-materiais-${name}.png`,
    fullPage: true,
  });
}

test("materiais e produto a partir deles", async ({ page }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

  await leaveContact(page, `e2e-mat-${id}@example.com`);
  await page.getByLabel("Seu nome").fill("Maria Materiais");
  await page.getByLabel("E-mail").fill(`e2e-mat-${id}@example.com`);
  await page.getByLabel("WhatsApp").fill("11988887777");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-1");
  await page.getByRole("button", { name: "Criar minha conta" }).click();
  await expect(page).toHaveURL(/\/painel\/comecar/);
  await buyFirstPack(page);
  await page.getByLabel("Nome da loja").fill("Loja Materiais");
  await page.getByLabel("Link da loja").fill(`loja-mat-${id}`);
  await expect(page.getByText("Link disponível!")).toBeVisible();
  await page.getByRole("button", { name: "Criar minha loja" }).click();
  // O tutorial guiado é coberto em tour.e2e.ts; aqui ele fica desligado.
  await expect(page).toHaveURL(/\/painel$/);
  await disableTour(`loja-mat-${id}`);

  // Sem materiais, não dá para criar produto: a tela manda cadastrá-los.
  await page.goto("/painel/produtos/novo");
  await expect(
    page.getByText("Cadastre seus materiais primeiro"),
  ).toBeVisible();

  await page.goto("/painel/produtos");
  await page.getByRole("link", { name: "Meus materiais" }).click();
  await expect(
    page.getByRole("heading", { name: "Meus materiais" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Meus arames" }),
  ).toBeVisible();

  const dialog = page.getByRole("dialog");

  // Tamanhos: vários de uma vez.
  await page.getByRole("button", { name: "Adicionar tamanho" }).click();
  await dialog.getByRole("button", { name: /^A5/ }).click();
  await dialog.getByRole("button", { name: /^A6/ }).click();
  await shot(page, "01-tamanhos");
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("15,5 × 21,5 cm")).toBeVisible();

  // Tipos de capa.
  await page.getByRole("button", { name: "Adicionar tipo de capa" }).click();
  await dialog.getByRole("button", { name: /^Capa dura com dobra/ }).click();
  await dialog.getByRole("button", { name: /^Capa mole/ }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();

  // Arame: cores comuns já aparecem + uma cor própria.
  await page.getByRole("button", { name: "Adicionar arame" }).click();
  await expect(dialog.getByLabel("Nome", { exact: true })).toHaveValue(
    "Arame wire-o",
  );
  // Medidas do arame: tipo, diâmetro (passo se ajusta) e a área que ocupa na capa.
  await dialog.getByRole("button", { name: /^Wire-o/ }).click();
  await dialog.getByRole("button", { name: '7/8"' }).click();
  await expect(dialog.getByRole("button", { name: "2:1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await dialog.getByLabel("Área que o arame ocupa na capa").fill("18");
  await dialog.getByRole("button", { name: "Dourado" }).click();
  await dialog.getByRole("button", { name: "Prata" }).click();
  await dialog.getByPlaceholder("Nome da cor").fill("Azul bebê");
  await dialog.getByRole("button", { name: "Incluir cor" }).click();
  await expect(
    dialog.getByRole("button", { name: "Azul bebê" }),
  ).toHaveAttribute("aria-pressed", "true");
  await shot(page, "02-arame");
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/ocupa 18 mm · 3 cores/)).toBeVisible();

  // Envelope canguru.
  await page.getByRole("button", { name: "Adicionar envelope" }).click();
  await dialog.getByRole("button", { name: "Transparente" }).click();
  await dialog.getByRole("button", { name: "Rosa" }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();

  // Miolos.
  await page.getByRole("button", { name: "Adicionar miolo" }).click();
  await dialog.getByRole("button", { name: /^Pautado/ }).click();
  await dialog.getByRole("button", { name: /^Liso/ }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();

  // Editar: renomeia um tamanho.
  await page.getByRole("button", { name: /^A6/ }).click();
  await dialog.getByLabel("Nome do tamanho").fill("A6 mini");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("A6 mini")).toBeVisible();
  await shot(page, "03-materiais");

  // Novo produto montado em cima dos materiais.
  await page.goto("/painel/produtos/novo");
  await expect(
    page.getByRole("heading", { name: "Tamanhos e preços" }),
  ).toBeVisible();
  await page.getByLabel("Preço Capa dura com dobra").fill("69,90");
  const a6Card = page.getByRole("listitem").filter({ hasText: "A6 mini" });
  await a6Card.getByRole("checkbox", { name: "Capa mole" }).click();
  await page.getByLabel("Preço Capa mole").fill("39,90");
  // Tira uma cor do arame e um miolo.
  await page.getByRole("button", { name: "Prata" }).click();
  await page.getByRole("button", { name: "Liso" }).click();
  await shot(page, "04-novo-produto");
  await page.getByRole("button", { name: "Criar produto" }).click();

  await expect(page).toHaveURL(/\/painel\/produtos\/[0-9a-f-]{36}$/);
  await expect(page.getByText("A5 · Capa dura com dobra")).toBeVisible();
  await expect(page.getByText("A6 mini · Capa mole")).toBeVisible();
  await expect(page.getByText("Arame wire-o")).toBeVisible();
  await expect(page.getByText("Envelope canguru").first()).toBeVisible();
  await expect(page.getByText("Azul bebê")).toBeVisible();
  await expect(page.getByText("Prata")).toHaveCount(0);
  await expect(page.getByText("Pautado", { exact: true })).toBeVisible();
  await expect(page.getByText("Liso", { exact: true })).toHaveCount(0);
  await shot(page, "05-produto");
});
