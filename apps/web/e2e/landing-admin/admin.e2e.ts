// Requer DEV_FAKE_ADMIN=1 + DEV_FAKE_SELLER_SLUG=ana-papelaria (loja demo do `pnpm db:seed`).
import { expect, type Page, test } from "@playwright/test";
import { SEED_STORES } from "./seed";

async function openSeedStore(page: Page, slug: string) {
  await page.goto(`/admin/lojas?q=${encodeURIComponent(slug)}`);
  await page
    .getByRole("link", { name: new RegExp(slug) })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/admin\/lojas\/[0-9a-f-]{36}$/);
}

async function available(page: Page): Promise<number> {
  const text = await page.getByTestId("store-available").textContent();
  return Number((text ?? "").replace(/\D/g, ""));
}

test.describe("admin", () => {
  test("números do mês", async ({ page }, testInfo) => {
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { level: 1, name: "Números do mês" }),
    ).toBeVisible();
    await expect(page.getByTestId("metric-revenue")).toContainText("R$");
    const products = Number(
      ((await page.getByTestId("metric-products").textContent()) ?? "").replace(
        /\D/g,
        "",
      ),
    );
    // Semente: 2 pedidos aprovados no mês com 3 itens no total.
    expect(products).toBeGreaterThanOrEqual(3);
    await page.screenshot({ path: testInfo.outputPath("admin-metrics.png") });
  });

  test("lista de lojas com busca", async ({ page }, testInfo) => {
    await page.goto("/admin/lojas");
    await page.getByLabel("Buscar por nome, link ou e-mail").fill("e2e-");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/q=e2e-/);
    await expect(page.getByText("3 resultado(s)")).toBeVisible();
    await expect(
      page.getByText("Bia Cadernos").filter({ visible: true }),
    ).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("admin-stores.png") });

    await page.goto("/admin/lojas?q=nao-existe-xyz");
    await expect(page.getByText("Nenhuma loja encontrada.")).toBeVisible();
  });

  test("ajuste manual de créditos com motivo", async ({ page }, testInfo) => {
    await openSeedStore(page, SEED_STORES.ana);
    const before = await available(page);
    // Semente: 3 pedidos enviados neste mês (regressão da subconsulta com coluna sem tabela).
    await expect(page.getByTestId("store-orders-month")).toHaveText("3");

    const form = page.getByRole("form", { name: "Ajuste manual de créditos" });
    await form.getByText("Adicionar").click();
    await form.getByLabel(/Quantidade de créditos/).fill("5");
    await form.getByLabel(/Motivo/).fill("Cortesia de teste e2e");
    await form.getByRole("button", { name: "Registrar ajuste" }).click();
    await expect(form.getByRole("status")).toContainText(
      "5 crédito(s) adicionados",
    );
    await expect.poll(() => available(page)).toBe(before + 5);
    await expect(
      page.getByRole("cell", { name: "Cortesia de teste e2e" }).first(),
    ).toBeVisible();

    // Não remove mais do que o disponível (há créditos reservados).
    await form.getByText("Remover").click();
    await form.getByLabel(/Quantidade de créditos/).fill(String(before + 6));
    await form.getByLabel(/Motivo/).fill("Teste de limite");
    await form.getByRole("button", { name: "Registrar ajuste" }).click();
    await expect(form.getByRole("status")).toContainText(
      "Só é possível remover até",
    );
    await expect.poll(() => available(page)).toBe(before + 5);
    await page.screenshot({
      path: testInfo.outputPath("admin-store.png"),
      fullPage: true,
    });
  });

  test("suspender e reativar loja com motivo", async ({ page }) => {
    await openSeedStore(page, SEED_STORES.cris);
    const suspend = page.getByRole("form", { name: "Suspender loja" });
    await suspend
      .getByLabel(/Motivo da suspensão/)
      .fill("Teste e2e de suspensão");
    await suspend.getByRole("button", { name: "Suspender loja" }).click();
    await expect(
      page.getByText("Suspensa: Teste e2e de suspensão"),
    ).toBeVisible();

    const reactivate = page.getByRole("form", { name: "Reativar loja" });
    await reactivate
      .getByLabel(/Motivo da reativação/)
      .fill("Teste e2e de reativação");
    await reactivate.getByRole("button", { name: "Reativar loja" }).click();
    await expect(
      page.getByRole("form", { name: "Suspender loja" }),
    ).toBeVisible();
    await expect(
      page.getByText("Teste e2e de reativação").first(),
    ).toBeVisible();
  });

  test("pagamentos com filtro", async ({ page }) => {
    await page.goto("/admin/pagamentos?status=pending");
    await expect(page.getByRole("link", { name: "Pendente" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      page.getByRole("cell", { name: "Ana Papelaria" }).first(),
    ).toBeVisible();
  });

  test("rota inexistente do admin dá 404", async ({ page }) => {
    const res = await page.goto("/admin/lojas/nao-e-uuid");
    expect(res?.status()).toBe(404);
  });
});
