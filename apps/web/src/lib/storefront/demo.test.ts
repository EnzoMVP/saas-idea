import { describe, expect, it } from "vitest";
import { isDemoStoreSlug } from "./demo";

describe("isDemoStoreSlug", () => {
  it("a loja da plataforma nunca aceita pedido, mesmo sem a variável configurada", () => {
    expect(isDemoStoreSlug("capricha")).toBe(true);
  });
  it("lojas de vendedoras não são demonstração", () => {
    expect(isDemoStoreSlug("ana-papelaria")).toBe(false);
    expect(isDemoStoreSlug("capricha-papelaria")).toBe(false);
  });
});
