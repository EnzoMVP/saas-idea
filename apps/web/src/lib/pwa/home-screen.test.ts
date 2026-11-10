import { describe, expect, it } from "vitest";
import { homeScreenPlatform, shouldNudgeHomeScreen } from "./home-screen";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A155M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Mobile Safari/537.36";
const INSTAGRAM =
  "Mozilla/5.0 (Linux; Android 14; SM-A155M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0 Mobile Safari/537.36 Instagram 390.0.0.0";
const IPHONE_FACEBOOK = `${IPHONE} [FBAN/FBIOS;FBAV/500.0]`;
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Safari/537.36 Edg/138.0";
const IPAD_AS_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

describe("homeScreenPlatform", () => {
  it("iPhone (Safari ou Chrome) é iOS", () => {
    expect(homeScreenPlatform({ userAgent: IPHONE })).toBe("ios");
    expect(homeScreenPlatform({ userAgent: IPHONE_CHROME })).toBe("ios");
  });

  it("iPad que se apresenta como Mac (tela de toque) é iOS", () => {
    expect(
      homeScreenPlatform({
        userAgent: IPAD_AS_MAC,
        platform: "MacIntel",
        maxTouchPoints: 5,
      }),
    ).toBe("ios");
    expect(
      homeScreenPlatform({
        userAgent: IPAD_AS_MAC,
        platform: "MacIntel",
        maxTouchPoints: 0,
      }),
    ).toBe("desktop");
  });

  it("Android", () => {
    expect(homeScreenPlatform({ userAgent: ANDROID })).toBe("android");
  });

  it("navegador do Instagram/Facebook não instala", () => {
    expect(homeScreenPlatform({ userAgent: INSTAGRAM })).toBe("in-app");
    expect(homeScreenPlatform({ userAgent: IPHONE_FACEBOOK })).toBe("in-app");
  });

  it("computador", () => {
    expect(homeScreenPlatform({ userAgent: WINDOWS })).toBe("desktop");
  });
});

describe("shouldNudgeHomeScreen", () => {
  it("celular no navegador, sem ter adicionado: avisa", () => {
    expect(
      shouldNudgeHomeScreen({
        platform: "android",
        standalone: false,
        added: false,
      }),
    ).toBe(true);
    expect(
      shouldNudgeHomeScreen({
        platform: "in-app",
        standalone: false,
        added: false,
      }),
    ).toBe(true);
  });

  it("já adicionou, abriu pelo ícone ou está no computador: não avisa", () => {
    expect(
      shouldNudgeHomeScreen({
        platform: "ios",
        standalone: false,
        added: true,
      }),
    ).toBe(false);
    expect(
      shouldNudgeHomeScreen({
        platform: "ios",
        standalone: true,
        added: false,
      }),
    ).toBe(false);
    expect(
      shouldNudgeHomeScreen({
        platform: "desktop",
        standalone: false,
        added: false,
      }),
    ).toBe(false);
  });
});
