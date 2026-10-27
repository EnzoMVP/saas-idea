import { afterEach, describe, expect, it, vi } from "vitest";

describe("URLs assinadas para o navegador", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("usam S3_ENDPOINT quando não há endereço público", async () => {
    vi.stubEnv("S3_ENDPOINT", "http://interno:8333");
    vi.stubEnv("S3_PUBLIC_ENDPOINT", "");
    const { signedPutUrl } = await import("./index");
    const url = new URL(await signedPutUrl("a/b.png", "image/png"));
    expect(url.origin).toBe("http://interno:8333");
  });

  it("usam S3_PUBLIC_ENDPOINT (com caminho) quando definido", async () => {
    vi.stubEnv("S3_ENDPOINT", "http://interno:8333");
    vi.stubEnv("S3_PUBLIC_ENDPOINT", "https://demo.example.com/s3");
    vi.stubEnv("S3_BUCKET", "capaki-demo");
    const { s3, signedGetUrl } = await import("./index");
    const url = new URL(await signedGetUrl("a/b.png"));
    expect(url.origin).toBe("https://demo.example.com");
    expect(url.pathname).toBe("/s3/capaki-demo/a/b.png");
    // O servidor continua no endereço interno.
    const endpoint = await s3().config.endpoint?.();
    expect(endpoint?.hostname).toBe("interno");
  });
});
