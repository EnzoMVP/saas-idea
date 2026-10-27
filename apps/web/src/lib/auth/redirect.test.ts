import { describe, expect, it } from "vitest";
import { safeNextPath, withNext } from "./redirect";

describe("safeNextPath", () => {
  it("aceita caminhos internos", () => {
    expect(safeNextPath("/painel/pedidos")).toBe("/painel/pedidos");
    expect(safeNextPath(["/admin", "/x"])).toBe("/admin");
  });
  it("recusa externos e voltas para o próprio login", () => {
    expect(safeNextPath("https://mal.com")).toBe("/painel");
    expect(safeNextPath("//mal.com")).toBe("/painel");
    expect(safeNextPath("/\\mal.com")).toBe("/painel");
    expect(safeNextPath("/entrar")).toBe("/painel");
    expect(safeNextPath("/cadastro?x=1")).toBe("/painel");
    expect(safeNextPath(undefined)).toBe("/painel");
  });
});

describe("withNext", () => {
  it("só acrescenta quando não é o padrão", () => {
    expect(withNext("/cadastro", "/painel")).toBe("/cadastro");
    expect(withNext("/cadastro", "/painel/loja")).toBe(
      "/cadastro?voltar=%2Fpainel%2Floja",
    );
  });
});
