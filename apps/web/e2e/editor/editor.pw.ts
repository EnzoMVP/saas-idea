import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";

// Relativo a este arquivo: rodar de qualquer pasta não espalha capturas pelo repositório.
const shots = resolve(__dirname, ".results/shots");

async function openPlayground(page: Page) {
  await page.goto("/dev/editor");
  await expect(page.getByTestId("cover-canvas")).toBeVisible();
  // Fontes carregadas (o selo "Carregando fontes…" some).
  await expect(page.getByText("Carregando fontes…")).toHaveCount(0);
  await page.waitForTimeout(500);
}

function designJson(page: Page) {
  return page
    .getByTestId("design-json")
    .evaluate((el) => JSON.parse(el.textContent ?? "{}"));
}

test("editor e 3D renderizam", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openPlayground(page);
  await expect(page.getByTestId("preview3d")).toHaveAttribute(
    "data-support",
    /webgl|fallback/,
  );
  await page.waitForTimeout(1500);
  await page.screenshot({
    path: `${shots}/${info.project.name}-inicial.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("arrastar texto com toque/ponteiro fica preso à área segura", async ({
  page,
}, info) => {
  await openPlayground(page);
  const canvas = page.getByTestId("cover-canvas");
  const scale = Number(await canvas.getAttribute("data-scale"));
  const box = await canvas.boundingBox();
  if (!box) throw new Error("sem canvas");
  const before = (await designJson(page)).design.textBoxes[0];
  // Ponto dentro da caixa "Seu nome" (mm → px).
  const start = {
    x: box.x + (before.x + before.width / 2) * scale,
    y: box.y + (before.y + 4) * scale,
  };
  const end = { x: box.x + 2, y: box.y + 2 }; // muito além do canto: deve parar na área segura
  if (info.project.name === "celular") {
    const cdp = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      p: { x: number; y: number },
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: p.x, y: p.y }],
      });
    await touch("touchStart", start);
    for (let i = 1; i <= 10; i++)
      await touch("touchMove", {
        x: start.x + ((end.x - start.x) * i) / 10,
        y: start.y + ((end.y - start.y) * i) / 10,
      });
    await touch("touchEnd", end);
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
  const after = (await designJson(page)).design.textBoxes[0];
  // A5 capa dura com dobra: área segura começa em 15 (dobra) + 15 (arame) e 15 + 5 no topo.
  expect(after.x).toBeCloseTo(30, 1);
  expect(after.y).toBeCloseTo(20, 1);
  await expect(page.getByTestId("text-panel")).toBeVisible();
  await page.screenshot({
    path: `${shots}/${info.project.name}-arrastado.png`,
    fullPage: true,
  });
});

test("editar texto, trocar fonte, adicionar caixa e desfazer", async ({
  page,
}, info) => {
  await openPlayground(page);
  await page.getByRole("button", { name: /Seu nome/ }).click();
  const input = page.getByRole("textbox", { name: "Texto", exact: true });
  await input.fill("Ana Clara");
  await page
    .getByRole("listbox", { name: "Fontes" })
    .getByRole("option")
    .nth(3)
    .click();
  await page.waitForTimeout(400);
  await page.screenshot({
    path: `${shots}/${info.project.name}-fontes.png`,
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Tarja" }).click();
  await page.getByRole("switch").click();
  await page.getByRole("button", { name: "Pronto" }).click();
  await page.getByTestId("add-text").click();
  let d = (await designJson(page)).design;
  expect(d.textBoxes).toHaveLength(3);
  expect(d.textBoxes[0].text).toBe("Ana Clara");
  expect(d.textBoxes[0].plate.enabled).toBe(true);
  await page.getByRole("button", { name: "Desfazer" }).click();
  d = (await designJson(page)).design;
  expect(d.textBoxes).toHaveLength(2);
  await page.screenshot({
    path: `${shots}/${info.project.name}-tarja.png`,
    fullPage: true,
  });
});

test("baixa resolução avisa", async ({ page }) => {
  await openPlayground(page);
  await page.getByLabel("Arte").selectOption("sample-ursinhos");
  await expect(page.getByTestId("editor-warnings")).toContainText(
    "resolução baixa",
  );
});

test("abrir a agenda no 3D", async ({ page }, info) => {
  await openPlayground(page);
  await page.waitForTimeout(1000);
  await page.getByTestId("preview3d-toggle").click();
  await page.waitForTimeout(1500);
  await page.getByTestId("preview3d").screenshot({
    path: `${shots}/${info.project.name}-3d-aberto.png`,
  });
  await page.getByLabel("Forçar 2D").check();
  await expect(page.getByTestId("preview3d-fallback")).toBeVisible();
});
