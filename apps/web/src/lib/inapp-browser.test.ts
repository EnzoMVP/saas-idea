import { describe, expect, it } from "vitest";
import {
  androidChromeIntentUrl,
  detectInAppBrowser,
  iosSafariUrl,
} from "./inapp-browser";

const UA = {
  instagramIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; pt_BR; pt; scale=3.00; 1179x2556; 672571316)",
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 Instagram 352.1.0.41.100 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; pt_BR; 649210372)",
  facebookAndroid:
    "Mozilla/5.0 (Linux; Android 13; moto g54 5G Build/T1TDS33.1-1; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/483.0.0.53.108;]",
  facebookIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/482.0.0.44.106;FBBV/650000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBCR/;FBID/phone;FBLC/pt_BR;FBOP/5]",
  threads:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 352.0.0.20.86",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
  safariIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  whatsappAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
  desktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
};

describe("detectInAppBrowser", () => {
  it.each([
    [UA.instagramIos, "instagram", "ios"],
    [UA.instagramAndroid, "instagram", "android"],
    [UA.facebookAndroid, "facebook", "android"],
    [UA.facebookIos, "facebook", "ios"],
    [UA.threads, "threads", "ios"],
    [UA.chromeAndroid, null, "android"],
    [UA.safariIos, null, "ios"],
    [UA.whatsappAndroid, null, "android"],
    [UA.desktop, null, "other"],
  ])("%#", (ua, app, os) => {
    expect(detectInAppBrowser(ua)).toEqual({ app, os });
  });

  it("tolera UA ausente", () => {
    expect(detectInAppBrowser(undefined)).toEqual({ app: null, os: "other" });
    expect(detectInAppBrowser(null)).toEqual({ app: null, os: "other" });
  });
});

describe("links de fuga", () => {
  it("intent:// do Android preserva caminho, query e fallback", () => {
    const url = "https://capaki.com.br/ana-papelaria/abc?tema=1";
    expect(androidChromeIntentUrl(url)).toBe(
      "intent://capaki.com.br/ana-papelaria/abc?tema=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fcapaki.com.br%2Fana-papelaria%2Fabc%3Ftema%3D1;end",
    );
  });

  it("intent:// funciona com porta e http (desenvolvimento)", () => {
    expect(androidChromeIntentUrl("http://localhost:3004/x")).toContain(
      "intent://localhost:3004/x#Intent;scheme=http;",
    );
  });

  it("x-safari no iOS", () => {
    expect(iosSafariUrl("https://capaki.com.br/ana?x=1")).toBe(
      "x-safari-https://capaki.com.br/ana?x=1",
    );
    expect(iosSafariUrl("http://localhost:3004/ana")).toBe(
      "x-safari-http://localhost:3004/ana",
    );
  });
});
