import path from "node:path";
import { getSystemDb, schema } from "@capaki/db";
import { MAX_HELD_ITEMS_PER_STORE } from "@capaki/domain";
import { expect, type Page, test } from "@playwright/test";
import { eq, sql } from "drizzle-orm";

const SLUG = "ana-papelaria";
const OUT =
  process.env.STOREFRONT_E2E_OUT ??
  path.join(__dirname, "../../../../test-results/storefront");

async function shot(page: Page, name: string, fullPage = false) {
  const project = test.info().project.name;
  await page.screenshot({ path: `${OUT}/${project}-${name}.png`, fullPage });
}

// PNG 1×1 (para o "faça você mesmo": aciona o aviso de DPI baixo sem bloquear).
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.goto(`/${SLUG}`);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
});

test("página da loja: nome, produtos e rodapé", async ({ page }) => {
  await page.goto(`/${SLUG}`);
  await expect(page).toHaveTitle("Ana Papelaria");
  await expect(
    page.getByRole("heading", { name: "Ana Papelaria" }),
  ).toBeVisible();
  await expect(page.getByText("Agenda 2027")).toBeVisible();
  await expect(page.getByText("a partir de")).toBeVisible();
  await expect(page.getByRole("link", { name: /Feito com/ })).toHaveAttribute(
    "href",
    "/",
  );
  const og = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(og).toContain("banner");
  await shot(page, "01-loja", true);
});

test("slug antigo redireciona, loja suspensa e slug reservado", async ({
  page,
}) => {
  const r = await page.goto("/ana-papel");
  expect(page.url()).toMatch(/\/ana-papelaria$/);
  expect(r?.status()).toBe(200);
  await page.goto("/loja-suspensa");
  await expect(page.getByText("está indisponível no momento")).toBeVisible();
  // slug reservado sem página própria (/termos agora é a página de Termos de Uso)
  const nf = await page.goto("/ajuda");
  expect(nf?.status()).toBe(404);
});

test("fluxo completo: modelo pronto → carrinho → pedido → acompanhamento → cancelar e corrigir", async ({
  page,
}) => {
  await page.goto(`/${SLUG}`);
  await page.getByRole("link", { name: /Agenda 2027/ }).click();
  await expect(
    page.getByRole("heading", { name: "Agenda 2027" }),
  ).toBeVisible();
  await expect(page.getByText("Explorar modelos prontos")).toBeVisible();
  await expect(page.getByText("Faça você mesmo")).toBeVisible();
  await shot(page, "02-produto");

  // filtro por tema
  const themes = page.getByRole("navigation", { name: "Temas" });
  await themes.getByRole("link", { name: /^Flores/ }).click();
  await expect(page).toHaveURL(/tema=/);
  await expect(
    page.getByTestId("design-grid").getByTestId("design-card"),
  ).toHaveCount(10);
  await themes.getByRole("link", { name: /^Todos/ }).click();
  await expect(page).not.toHaveURL(/tema=/);

  await page.getByTestId("design-card").first().click();
  await expect(page).toHaveURL(/personalizar\?modelo=/);
  await expect(page.getByTestId("add-to-cart")).toBeVisible();
  await page.getByRole("button", { name: "Seu nome" }).click();
  const text = page.getByRole("textbox", { name: "Texto", exact: true });
  await expect(text).toHaveValue("Seu nome");
  await text.fill("Maria Clara");
  await page.getByRole("button", { name: "Pronto" }).click();

  // tamanho muda o preço; quantidade multiplica
  await page.getByRole("button", { name: /A6/ }).click();
  await expect(page.getByTestId("customize-total")).toHaveText("R$ 45,00");
  await page.getByRole("button", { name: /A5/ }).click();
  await page.getByRole("button", { name: "Rosa", exact: true }).click();
  await page.getByRole("button", { name: "Aumentar quantidade" }).click();
  await expect(page.getByTestId("customize-total")).toHaveText("R$ 120,00");
  await shot(page, "03-personalizar");

  // rascunho salvo ao recarregar
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole("button", { name: "Maria Clara" })).toBeVisible();
  await expect(page.getByTestId("customize-total")).toHaveText("R$ 120,00");

  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Adicionado ao carrinho!")).toBeVisible();
  await page.getByRole("link", { name: "Ver carrinho e finalizar" }).click();

  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await expect(page.getByTestId("cart-total")).toHaveText("R$ 120,00");
  await expect(
    page.getByText(
      "O pagamento e a entrega são combinados diretamente com a vendedora.",
    ),
  ).toBeVisible();

  // validação
  await page.getByTestId("submit-order").click();
  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await page.getByLabel("Seu nome").fill("Maria Teste");
  await page.getByLabel("Seu WhatsApp").fill("11987654321");
  await expect(page.getByLabel("Seu WhatsApp")).toHaveValue("(11) 98765-4321");
  await shot(page, "04-carrinho", true);

  await page.getByTestId("submit-order").click();
  await expect(page.getByTestId("order-success")).toBeVisible({
    timeout: 40_000,
  });
  await expect(
    page.getByRole("heading", { name: /Pedido #\d+ enviado/ }),
  ).toBeVisible();
  const wa = page.getByRole("link", {
    name: "Falar com a vendedora no WhatsApp",
  });
  await expect(wa).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/5511999998888\?text=/,
  );
  await shot(page, "05-sucesso");

  // sucesso sobrevive a recarregar
  await page.reload();
  await expect(page.getByTestId("order-success")).toBeVisible();

  await page.getByRole("link", { name: /Acompanhar pedido/ }).click();
  await expect(page).toHaveURL(/\/pedido\//);
  await expect(page.getByTestId("order-status")).toHaveText(
    "Aguardando aprovação",
  );
  await expect(page.getByText(/cr[ée]dito/i)).toHaveCount(0);
  await shot(page, "06-acompanhamento", true);

  await page.getByTestId("cancel-order").click();
  await page.getByTestId("confirm-cancel").click();
  await expect(page).toHaveURL(new RegExp(`/${SLUG}/carrinho$`));
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await expect(page.getByTestId("cart-total")).toHaveText("R$ 120,00");
});

test("busca: na loja inteira e dentro do produto", async ({ page }) => {
  await page.goto(`/${SLUG}`);
  const storeSearch = page.getByRole("searchbox", { name: "Buscar na loja" });
  await storeSearch.fill("agenda flores");
  await storeSearch.press("Enter");
  await expect(page).toHaveURL(/\?q=agenda\+flores/);
  await expect(page.getByText("Resultados para “agenda flores”")).toBeVisible();
  await expect(page.getByTestId("design-card").first()).toContainText(
    "Agenda 2027",
  );

  await storeSearch.fill("zzzz");
  await storeSearch.press("Enter");
  await expect(page.getByText("Nada encontrado para “zzzz”")).toBeVisible();

  // dentro do produto: "urso" acha o tema Ursinhos
  await page.goto(`/${SLUG}`);
  await page.getByRole("link", { name: /Agenda 2027/ }).click();
  const productSearch = page.getByRole("searchbox", { name: "Buscar modelos" });
  await productSearch.fill("urso");
  await productSearch.press("Enter");
  await expect(page).toHaveURL(/q=urso/);
  await expect(page.getByText("Resultados para “urso”")).toBeVisible();
  await expect(
    page.getByTestId("design-grid").getByTestId("design-card").first(),
  ).toContainText(/Ursinho/);
  await page.getByRole("button", { name: "Limpar busca" }).click();
  await expect(page).not.toHaveURL(/q=/);
});

test("faça você mesmo: imagem própria com aviso de DPI que não bloqueia", async ({
  page,
}) => {
  await page.goto(`/${SLUG}`);
  await page.getByRole("link", { name: /Agenda 2027/ }).click();
  await page.getByText("Faça você mesmo").click();
  await expect(page).toHaveURL(/modo=diy/);
  await page.getByTestId("add-to-cart").click();
  await expect(
    page.getByText(
      "Escolha uma capa da loja ou envie a sua foto para continuar.",
    ),
  ).toBeVisible();

  // sem confirmar direitos não dá para escolher a foto
  const pick = page.getByRole("button", { name: "Usar minha foto como fundo" });
  await expect(pick).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Tenho direito de usar esta imagem" })
    .click();
  await expect(pick).toBeEnabled();
  await page.getByTestId("background-file").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });
  await expect(page.getByTestId("low-dpi-warning")).toBeVisible();
  await shot(page, "07-diy");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Adicionado ao carrinho!")).toBeVisible();
});

/**
 * Deixa a loja demo sem crédito disponível e com a fila de espera cheia (o pedido novo é recusado),
 * e desfaz ao terminar. Precisa de DATABASE_URL (o mesmo banco do servidor).
 */
async function withStoreNotAccepting(run: () => Promise<void>) {
  const db = getSystemDb();
  const { stores, orders } = schema;
  const [store] = await db.select().from(stores).where(eq(stores.slug, SLUG));
  if (!store) throw new Error(`loja ${SLUG} não existe`);
  const freeze = store.creditBalance - store.creditReserved;
  await db
    .update(stores)
    .set({ creditReserved: sql`${stores.creditReserved} + ${freeze}` })
    .where(eq(stores.id, store.id));
  const [held] = await db
    .insert(orders)
    .values({
      storeId: store.id,
      number: 900_000 + Math.floor(Math.random() * 99_999),
      status: "awaiting_credits",
      customerName: "Fila cheia (e2e)",
      trackingToken: `e2e-${crypto.randomUUID()}`,
      totalCents: 0,
      creditsRequired: MAX_HELD_ITEMS_PER_STORE,
    })
    .returning();
  try {
    await run();
  } finally {
    if (held) await db.delete(orders).where(eq(orders.id, held.id));
    await db
      .update(stores)
      .set({ creditReserved: sql`${stores.creditReserved} - ${freeze}` })
      .where(eq(stores.id, store.id));
  }
}

test("loja sem aceitar pedidos mostra o WhatsApp da vendedora", async ({
  page,
}) => {
  await withStoreNotAccepting(() => notAcceptingFlow(page));
});

async function notAcceptingFlow(page: Page) {
  await page.goto(`/${SLUG}`);
  await page.getByRole("link", { name: /Caderno/ }).click();
  await page.getByTestId("design-card").first().click();
  await page.getByTestId("add-to-cart").click();
  await page.getByRole("link", { name: "Ver carrinho e finalizar" }).click();
  await page.getByLabel("Seu nome").fill("Teste loja sem crédito");
  await page.getByLabel("Seu WhatsApp").fill("(21) 99876-5432");
  await page.getByTestId("submit-order").click();
  const err = page.getByTestId("submit-error");
  await expect(err).toContainText("não está aceitando pedidos", {
    timeout: 40_000,
  });
  await expect(
    err.getByRole("link", { name: "Falar com a vendedora" }),
  ).toHaveAttribute("href", /wa\.me\/5511999998888/);
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await shot(page, "08-erro-loja");
}

test.describe("navegador interno do Instagram", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Mobile Safari/537.36 Instagram 352.1.0.41.100 Android",
  });

  test("modal aparece e 'continuar aqui' vale para a sessão", async ({
    page,
  }) => {
    await page.goto(`/${SLUG}`);
    const modal = page.getByTestId("inapp-prompt");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(
      "Para a melhor experiência, vamos abrir esta loja no seu navegador. Deseja seguir?",
    );
    await shot(page, "09-instagram");
    await modal.getByRole("button", { name: "Continuar aqui" }).click();
    await expect(modal).toBeHidden();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Ana Papelaria" }),
    ).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByTestId("inapp-prompt")).toHaveCount(0);
  });
});
