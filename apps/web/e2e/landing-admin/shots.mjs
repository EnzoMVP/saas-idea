// Utilitário de revisão visual: node e2e/landing-admin/shots.mjs <caminho> <pasta-saída> [full|fold]
// Tira capturas em 390×844 e 1280×800 e informa erros de console e rolagem horizontal.
import { chromium } from "@playwright/test";

const [, , rawPath = "", out = ".", mode = "full"] = process.argv;
// Sem barra inicial no argumento (o Git Bash do Windows reescreve "/x" como caminho de arquivo).
const path = `/${rawPath.replace(/^\/+/, "")}`;
const base = process.env.E2E_BASE_URL ?? "http://localhost:3006";
const browser = await chromium.launch();
for (const [name, viewport] of [
  ["mobile", { width: 390, height: 844 }],
  ["desktop", { width: 1280, height: 800 }],
]) {
  const mobile = name === "mobile";
  const page = await browser.newPage({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  const slug =
    path.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root";
  if (mode === "sections") {
    const sections = await page.locator("main section").all();
    for (const [i, section] of sections.entries()) {
      await section.screenshot({ path: `${out}/${slug}-${name}-s${i}.png` });
    }
  } else {
    await page.screenshot({
      path: `${out}/${slug}-${name}.png`,
      fullPage: mode === "full",
    });
  }
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  console.log(name, "scrollWidth", sw, "errors", errors);
  await page.close();
}
await browser.close();
