import { describe, expect, it } from "vitest";
import { mediaCacheControl, mediaPolicy, mediaUrl } from "./media";

const S = "08f86a86-5ed8-4dbe-93ae-b79a6f5f8114";
const A = "3b2c1d4e-0000-4000-8000-123456789abc";

describe("mediaPolicy", () => {
  it("serve só derivados", () => {
    expect(mediaPolicy(`stores/${S}/arts/${A}/web.webp`)).toBe("immutable");
    expect(mediaPolicy(`stores/${S}/arts/${A}/thumb.webp`)).toBe("immutable");
    expect(mediaPolicy(`stores/${S}/profile/avatar.webp`)).toBe("versioned");
    expect(mediaPolicy(`stores/${S}/profile/banner.jpg`)).toBe("versioned");
    expect(mediaPolicy(`stores/${S}/products/${A}.png`)).toBe("versioned");
    expect(mediaPolicy(`stores/${S}/options/${A}/spread.webp`)).toBe(
      "versioned",
    );
    expect(mediaPolicy(`stores/${S}/customer-uploads/${A}/web.webp`)).toBe(
      "private",
    );
    expect(mediaPolicy(`stores/${S}/order-thumbs/${A}.webp`)).toBe("versioned");
  });

  it("recusa originais, PDFs, fontes, zips e caminhos estranhos", () => {
    for (const key of [
      `stores/${S}/arts/${A}/original.png`,
      `stores/${S}/customer-uploads/${A}/original.jpg`,
      `stores/${S}/orders/${A}/pedido-v1.pdf`,
      `stores/${S}/fonts/${A}.ttf`,
      `platform/fonts/${A}.ttf`,
      `stores/${S}/imports/${A}.zip`,
      `stores/${S}/arts/${A}/../${A}/original.png`,
      `stores/${S}/profile/avatar.svg`,
      `stores/nao-uuid/arts/${A}/web.webp`,
      "",
    ])
      expect(mediaPolicy(key), key).toBeNull();
  });
});

describe("mediaCacheControl", () => {
  it("imutável para chaves fixas ou versionadas; privado para cliente", () => {
    expect(mediaCacheControl("immutable", false)).toContain("immutable");
    expect(mediaCacheControl("versioned", true)).toContain("immutable");
    expect(mediaCacheControl("versioned", false)).toContain("max-age=300");
    expect(mediaCacheControl("private", true)).toMatch(/^private/);
  });
});

describe("mediaUrl", () => {
  it("monta a URL relativa com versão opcional", () => {
    expect(mediaUrl(null)).toBeNull();
    expect(mediaUrl(`stores/${S}/arts/${A}/web.webp`)).toBe(
      `/m/stores/${S}/arts/${A}/web.webp`,
    );
    expect(mediaUrl("stores/x/profile/avatar.webp", new Date(36))).toBe(
      "/m/stores/x/profile/avatar.webp?v=10",
    );
    expect(mediaUrl("k", "a b")).toBe("/m/k?v=a%20b");
  });
});
