import { describe, expect, it } from "vitest";
import { clientIp, RateLimiter } from "./rate-limit";

describe("RateLimiter", () => {
  it("bloqueia acima do limite e libera depois da janela", () => {
    const rl = new RateLimiter(2, 1000);
    expect(rl.hit("a", 0)).toBe(true);
    expect(rl.hit("a", 10)).toBe(true);
    expect(rl.hit("a", 20)).toBe(false);
    expect(rl.hit("b", 20)).toBe(true);
    expect(rl.hit("a", 1005)).toBe(true);
  });
});

describe("clientIp", () => {
  it("prefere o IP do Cloudflare, depois o primeiro do X-Forwarded-For", () => {
    expect(
      clientIp(
        new Headers({
          "cf-connecting-ip": "1.1.1.1",
          "x-forwarded-for": "2.2.2.2",
        }),
      ),
    ).toBe("1.1.1.1");
    expect(
      clientIp(new Headers({ "x-forwarded-for": "3.3.3.3, 10.0.0.1" })),
    ).toBe("3.3.3.3");
    expect(clientIp(new Headers())).toBe("local");
  });
});
