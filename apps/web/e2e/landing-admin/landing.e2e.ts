import { expect, test } from "@playwright/test";

test.describe("landing", () => {
  test("hero, chamada principal e capturas", async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Chega de refazer capa/,
      }),
    ).toBeVisible();
    const cta = page.getByRole("link", { name: /Criar minha loja/ }).first();
    // A loja só existe depois do primeiro pacote pago (§5.4.1): "Criar loja" leva aos pacotes.
    await expect(cta).toHaveAttribute("href", "/#precos");
    expect(await page.getByText(/grátis|sem cartão/i).count()).toBe(0);

    // Sem rolagem horizontal (360px+).
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await page.screenshot({
      path: testInfo.outputPath("landing-fold.png"),
    });
    await page.screenshot({
      path: testInfo.outputPath("landing-full.png"),
      fullPage: true,
    });
  });

  test("calculadora recalcula horas, pacote e custo", async ({ page }) => {
    await page.goto("/#calculadora");
    const hours = page.getByTestId("hours-saved");
    const pack = page.getByTestId("recommended-pack");
    await expect(hours).toContainText("26,7");
    await expect(pack).toHaveText("Popular: 80 créditos por R$ 159,90");
    await expect(page.getByTestId("monthly-cost")).toHaveText("R$ 159,90");

    const minutes = page.getByLabel(/Quanto tempo você leva/);
    await minutes.fill("30");
    await expect(hours).toContainText("40");

    await page.getByRole("button", { name: "Mais 5 minutos" }).click();
    await expect(minutes).toHaveValue("35");

    const slider = page.getByRole("slider");
    await slider.focus();
    await page.keyboard.press("End");
    await expect(pack).toHaveText("Escala: 400 créditos por R$ 599");
    await expect(page.getByTestId("monthly-cost")).toHaveText("R$ 748,75");

    await page.keyboard.press("Home");
    await expect(pack).toHaveText("Inicial: 30 créditos por R$ 89,90");
    // O botão da calculadora compra o pacote recomendado.
    await expect(
      page.getByRole("link", { name: /Comprar o pacote Inicial/ }),
    ).toHaveAttribute("href", "/escolher-pacote?pacote=p30");
  });

  test("pacotes com destaque no Popular, economia e links de compra", async ({
    page,
  }) => {
    await page.goto("/#precos");
    const packs = page.locator("[data-pack]");
    await expect(packs).toHaveCount(3);
    const p80 = page.locator('[data-pack="p80"]');
    await expect(p80).toContainText("Melhor escolha");
    await expect(p80).toContainText("33%");
    await expect(page.locator('[data-pack="p400"]')).toContainText("50%");
    await expect(p80.getByRole("link")).toHaveAttribute(
      "href",
      "/escolher-pacote?pacote=p80",
    );
    await expect(
      page
        .getByText("Créditos que sobram acumulam para o mês seguinte")
        .first(),
    ).toBeVisible();
  });

  test("dúvidas abrem e fecham", async ({ page }) => {
    await page.goto("/#duvidas");
    const q = page.getByText("Preciso ter CNPJ?");
    await q.click();
    await expect(page.getByText(/Não\. Você cria a loja/)).toBeVisible();
  });

  test("páginas jurídicas com aviso de rascunho", async ({
    page,
  }, testInfo) => {
    for (const [path, title] of [
      ["/termos", "Termos de Uso"],
      ["/privacidade", "Política de Privacidade"],
    ] as const) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: title }),
      ).toBeVisible();
      await expect(
        page.getByText("Rascunho — revisar antes do lançamento."),
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`${path.slice(1)}.png`),
      });
    }
    await page.goto("/");
    await page.getByRole("link", { name: "Termos de Uso" }).last().click();
    await expect(page).toHaveURL(/\/termos$/);
  });
});

test.describe("seo", () => {
  test("metadados, robots e sitemap", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /opengraph-image/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(
      page.locator('script[type="application/ld+json"]'),
    ).toHaveCount(1);

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /admin");
    expect(robots).toContain("Disallow: /painel");

    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/termos</loc>");
    expect(sitemap).toContain("/privacidade</loc>");
    expect(sitemap).not.toContain("ana-papelaria");
    expect(sitemap.match(/<loc>/g)).toHaveLength(3);

    const og = await request.get("/opengraph-image");
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toContain("image/png");
  });
});
