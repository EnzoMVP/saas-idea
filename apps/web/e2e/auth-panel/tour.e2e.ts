// Tutorial guiado obrigatório (spec §6.2.1): conta nova → coach marks do começo ao fim, a 360 px e no computador.
import { tmpdir } from "node:os";
import { expect, type Page, test } from "@playwright/test";
import {
  buyFirstPack,
  leaveContact,
  solidPng,
  waitCoverReady,
} from "./tour-helpers";

const shots = process.env.SCREENSHOT_DIR ?? `${tmpdir()}/pw-auth-panel`;

async function shot(page: Page, name: string) {
  const project = test.info().project.name;
  await page.screenshot({ path: `${shots}/${project}-tour-${name}.png` });
}

// Em `next dev` cada tela compila na primeira visita (pode passar de 30 s): esperas longas.
const slow = expect.configure({ timeout: 120_000 });

const tour = (id: string) => `[data-tour="${id}"]:visible >> nth=0`;

/** O balão atual do tutorial mostra este título. */
async function expectStep(page: Page, title: string | RegExp) {
  await slow(
    page.locator("[data-tour-ui] h2").filter({ hasText: title }),
  ).toBeVisible();
}

/** O ponto central do elemento está coberto pelo escuro do tutorial (o toque não chega nele). */
async function expectBlocked(page: Page, selector: string) {
  const covered = await page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2,
      );
      return top?.closest("[data-tour-ui]")
        ? "coberto"
        : `${top?.tagName}.${top?.className} @${r.left},${r.top}`;
    });
  expect(covered).toBe("coberto");
}

test("tutorial guiado do primeiro acesso", async ({ page }) => {
  test.setTimeout(900_000);
  // O indicador do `next dev` (canto inferior) fica por cima de tudo e atrapalha a conferência do bloqueio.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.append(style);
    });
  });
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const slug = `loja-tour-${id}`;

  await leaveContact(page, `e2e-tour-${id}@example.com`);
  await page.getByLabel("Seu nome").fill("Bia Tutorial");
  await page.getByLabel("E-mail").fill(`e2e-tour-${id}@example.com`);
  await page.getByLabel("WhatsApp").fill("11988887777");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-1");
  await page.getByRole("button", { name: "Criar minha conta" }).click();
  await slow(page).toHaveURL(/\/painel\/comecar/);
  await buyFirstPack(page);
  await page.getByLabel("Nome da loja").fill("Ateliê Tutorial");
  await page.getByLabel("Link da loja").fill(slug);
  await expect(page.getByText("Link disponível!")).toBeVisible();
  await page.getByRole("button", { name: "Criar minha loja" }).click();

  // 1. Boas-vindas: o painel inteiro fica atrás do escuro.
  await slow(page).toHaveURL(/\/painel$/);
  await expectStep(page, "Vamos deixar sua loja pronta");
  await expectBlocked(page, tour("nav-pedidos"));
  await shot(page, "01-boas-vindas");
  await page.getByRole("button", { name: "Começar" }).click();

  // 2. Foto e banner (opcional, logo no começo): deixar para depois.
  await expectStep(page, "A cara da sua loja");
  await shot(page, "02-foto");
  await page.getByRole("button", { name: "Deixar para depois" }).click();

  // 3. Tamanho: primeiro a navegação, depois o botão da seção.
  await expectStep(page, "Comece pelos seus materiais");
  await expectBlocked(page, tour("nav-produtos"));
  await shot(page, "02-nav-materiais");
  await page.locator(tour("nav-materiais")).click();
  await expectStep(page, "Adicione um tamanho");
  await expectBlocked(page, tour("material-add-cover_type"));
  await shot(page, "03-tamanho");
  // Fechar o diálogo sem salvar não avança: a etapa só termina com o dado no banco.
  // Diálogo do painel (o balão do tutorial também é role="dialog").
  const dialog = page.locator('[data-slot="dialog-content"]');
  await page.locator(tour("material-add-size")).click();
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expectStep(page, "Adicione um tamanho");
  await page.locator(tour("material-add-size")).click();
  await dialog.getByRole("button", { name: /^A5/ }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();

  // 3. Tipo de capa.
  await expectStep(page, "Agora o tipo de capa");
  await shot(page, "04-tipo-de-capa");
  await page.locator(tour("material-add-cover_type")).click();
  await dialog.getByRole("button", { name: /^Capa dura com dobra/ }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();

  // 4. Arame (opcional): pular.
  await expectStep(page, "Arame e cores");
  await shot(page, "05-arame");
  await page.getByRole("button", { name: "Deixar para depois" }).click();

  // 5. Capas: navegação → Enviar → formulário de envio.
  await expectStep(page, "Hora das capas");
  // Sair no meio e voltar retoma de onde parou.
  await page.reload();
  await expectStep(page, "Hora das capas");
  await page.locator(tour("nav-capas")).click();
  await expectStep(page, "Suba suas capas");
  await shot(page, "06-capas");
  await page.locator(tour("covers-upload")).click();
  await expectStep(page, "Escolha as suas capas");
  await shot(page, "07-enviar-capas");
  await page.locator("#upload-files").setInputFiles({
    name: "ursinho.png",
    mimeType: "image/png",
    buffer: solidPng(1800, 2500),
  });
  await page.getByRole("button", { name: /^Enviar 1/ }).click();

  // 6. Primeiro produto.
  await expectStep(page, "Agora, o primeiro produto");
  await shot(page, "08-nav-produtos");
  await page.locator(tour("nav-produtos")).click();
  await expectStep(page, "Crie o produto");
  await page.locator(tour("product-new")).click();
  await expectStep(page, "Monte seu primeiro produto");
  await shot(page, "09-novo-produto");
  await page.getByLabel(/^Preço A5/).fill("59,90");
  // Simula a seção "Modelos prontos" minimizada (estado salvo no aparelho).
  await page.evaluate(() =>
    localStorage.setItem("capricha:painel:produto:secao:modelos", "0"),
  );
  await page.getByRole("button", { name: "Criar produto" }).click();
  await slow(page).toHaveURL(/\/painel\/produtos\/[0-9a-f-]{36}$/);

  // 7. Primeiro modelo pronto: a vendedora monta (capa pronta + nome + textos).
  await expectStep(page, "Seu primeiro modelo pronto");
  await shot(page, "10-modelo-pronto");
  // A seção "Modelos prontos" estava minimizada: o próprio tutorial abre antes de apontar.
  await expect(page.locator('[data-tour="section-modelos"]')).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.locator(tour("model-new"))).toBeVisible();
  await waitCoverReady(slug);
  await page.locator(tour("model-new")).click();
  await expectStep(page, "Monte seu primeiro modelo pronto");
  await shot(page, "11-editor-modelo");
  await page.getByLabel("Nome do modelo").fill("Ursinho rosa");
  await page.getByRole("button", { name: "Escolher capa" }).click();
  await page
    .getByRole("button", { name: /^Usar a capa/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Criar modelo" }).click();

  // 9. Ver a loja como a cliente: abre numa aba nova e confirma a etapa.
  await expectStep(page, "Veja sua loja");
  await page.locator(tour("nav-inicio")).click();
  await expectStep(page, "Veja como a cliente vê");
  await shot(page, "13-ver-loja");
  const popup = page.waitForEvent("popup");
  await page.locator(tour("view-store")).click();
  await (await popup).close();

  // 10. Tutorial encerrado: o painel fica livre.
  await expectStep(page, "Tutorial encerrado");
  await shot(page, "14-pronta");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.locator("[data-tour-ui]")).toHaveCount(0);
  await page.locator(tour("nav-pedidos")).click();
  await slow(page).toHaveURL(/\/painel\/pedidos/);
  await page.reload();
  await expect(page.locator("[data-tour-ui]")).toHaveCount(0);
  await shot(page, "15-livre");
});
