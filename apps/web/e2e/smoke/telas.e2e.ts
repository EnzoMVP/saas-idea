// Cada tela abre sem quebrar. Pega o que lint e tipos não pegam: erro 500, "Algo deu errado", exceção no navegador,
// erro de hidratação do React e JSX que virou texto (ex.: `lista.length === 0 ? (` aparecendo na página).
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { IDS, STATE } from "./setup";

interface Ids {
  slug: string;
  storeId: string;
  productId: string | null;
  orderId: string | null;
  artId: string | null;
}
const ids = (): Ids => JSON.parse(readFileSync(IDS, "utf8"));

/** Pedaços de código que nunca deveriam aparecer como texto para quem usa. */
const CODE_LEAK =
  /(===|!==|=>|&&|\|\||\) : \(|\? \(|className=|\.length\b|\.map\(|\{\s*[a-z]\w*\.\w+\s*\}|undefined|NaN|\[object Object\])/;

async function checkPage(page: Page, path: string, expectPath = path) {
  const problems: string[] = [];
  const onError = (e: Error) => problems.push(`exceção: ${e.message}`);
  const onConsole = (m: { type(): string; text(): string }) => {
    if (
      m.type() === "error" &&
      /Minified React error|Hydration|hydrat/i.test(m.text())
    )
      problems.push(`React: ${m.text().slice(0, 300)}`);
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  const res = await page.goto(path, { waitUntil: "load" });
  await page.waitForLoadState("networkidle").catch(() => {});
  page.off("pageerror", onError);
  page.off("console", onConsole);

  expect(res?.status(), `${path}: status`).toBeLessThan(400);
  expect(new URL(page.url()).pathname, `${path}: redirecionou`).toBe(
    expectPath.split("?")[0],
  );
  // biome-ignore lint/performance/useDomNodeTextContent: só o texto visível (textContent inclui os scripts da página)
  const text = await page.locator("body").innerText();
  expect(text, `${path}: tela de erro`).not.toMatch(
    /Algo deu errado|Application error|Página não encontrada/,
  );
  const leak = text.match(CODE_LEAK);
  expect(
    leak
      ? text.slice(Math.max(0, (leak.index ?? 0) - 60), (leak.index ?? 0) + 60)
      : null,
    `${path}: código aparecendo na tela`,
  ).toBeNull();
  expect(problems, `${path}: erros no navegador`).toEqual([]);
}

test.describe("telas públicas", () => {
  for (const path of ["/", "/termos", "/privacidade", "/entrar", "/comecar"]) {
    test(path, async ({ page }) => checkPage(page, path));
  }
  test("loja e produto", async ({ page }) => {
    const { slug, productId } = ids();
    await checkPage(page, `/${slug}`);
    if (productId) await checkPage(page, `/${slug}/${productId}`);
  });
});

test.describe("painel da vendedora", () => {
  test.use({ storageState: STATE });
  for (const path of [
    "/painel",
    "/painel/pedidos",
    "/painel/produtos",
    "/painel/capas",
    "/painel/creditos",
    "/painel/loja",
    "/painel/conta",
    "/painel/materiais",
  ]) {
    test(path, async ({ page }) => checkPage(page, path));
  }
  test("detalhes (pedido, produto, capa)", async ({ page }) => {
    const { orderId, productId, artId } = ids();
    if (orderId) await checkPage(page, `/painel/pedidos/${orderId}`);
    if (productId) await checkPage(page, `/painel/produtos/${productId}`);
    if (artId) await checkPage(page, `/painel/capas/${artId}`);
  });
});

test.describe("admin", () => {
  test.use({ storageState: STATE });
  for (const path of [
    "/admin",
    "/admin/lojas",
    "/admin/lojas?f=pouco-uso",
    "/admin/pagamentos",
    "/admin/cupons",
    "/admin/convites",
    "/admin/contatos",
  ]) {
    test(path, async ({ page }) => checkPage(page, path));
  }
  test("detalhe da loja", async ({ page }) => {
    await checkPage(page, `/admin/lojas/${ids().storeId}`);
  });
});
