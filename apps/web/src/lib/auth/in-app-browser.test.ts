import { describe, expect, it } from "vitest";
import {
  androidChromeIntent,
  detectInAppBrowser,
  isAndroid,
} from "./in-app-browser";

const IG_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0 (iPhone15,2; iOS 18_0; pt_BR; pt-BR; scale=3.00; 1179x2556)";
const IG_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0 Mobile Safari/537.36 Instagram 350.0.0.0.0 Android";
const FB_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0;FBBV/1]";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const SAFARI_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("detectInAppBrowser", () => {
  it("detecta Instagram no iPhone e no Android", () => {
    expect(detectInAppBrowser(IG_IOS)).toBe("instagram");
    expect(detectInAppBrowser(IG_ANDROID)).toBe("instagram");
  });
  it("detecta Facebook", () => {
    expect(detectInAppBrowser(FB_IOS)).toBe("facebook");
  });
  it("detecta Threads", () => {
    expect(detectInAppBrowser(`${SAFARI_IOS} Barcelona 289.0`)).toBe(
      "threads",
    );
  });
  it("não marca navegadores normais", () => {
    expect(detectInAppBrowser(CHROME_ANDROID)).toBeNull();
    expect(detectInAppBrowser(SAFARI_IOS)).toBeNull();
    expect(detectInAppBrowser("")).toBeNull();
    expect(detectInAppBrowser(null)).toBeNull();
  });
});

describe("isAndroid", () => {
  it("reconhece Android", () => {
    expect(isAndroid(IG_ANDROID)).toBe(true);
    expect(isAndroid(IG_IOS)).toBe(false);
  });
});

describe("androidChromeIntent", () => {
  it("monta o intent com fallback para a própria URL", () => {
    expect(androidChromeIntent("https://capaki.com.br/entrar?x=1")).toBe(
      "intent://capaki.com.br/entrar?x=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fcapaki.com.br%2Fentrar%3Fx%3D1;end",
    );
  });
});
