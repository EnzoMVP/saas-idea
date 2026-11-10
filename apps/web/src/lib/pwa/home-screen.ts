// Painel na tela inicial (spec §6.1): em que aparelho a vendedora está e como ela adiciona o ícone.
// Puro (recebe o que o navegador informa) para dar para testar.

export type HomeScreenPlatform =
  /** iPhone/iPad: Compartilhar → "Adicionar à Tela de Início" (não há botão que instale sozinho). */
  | "ios"
  /** Android: o navegador pode abrir a instalação num toque; senão, menu ⋮ → "Adicionar à tela inicial". */
  | "android"
  /** Navegador de dentro do Instagram/Facebook/TikTok: não instala; precisa abrir no Chrome ou Safari. */
  | "in-app"
  /** Computador: o aviso não aparece e o tutorial pula a etapa. */
  | "desktop";

const IN_APP =
  /Instagram|FBAN|FBAV|FB_IAB|FBIOS|musical_ly|TikTok|BytedanceWebview|Line\//i;

export function homeScreenPlatform(nav: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
}): HomeScreenPlatform {
  const ua = nav.userAgent;
  const ipadAsMac =
    nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1;
  const ios = /iPhone|iPad|iPod/.test(ua) || ipadAsMac;
  const android = /Android/i.test(ua);
  if ((ios || android) && IN_APP.test(ua)) return "in-app";
  if (ios) return "ios";
  if (android) return "android";
  return "desktop";
}

/** O aviso do Início aparece: celular, fora do app instalado e ainda sem registro de que ela adicionou. */
export function shouldNudgeHomeScreen(input: {
  platform: HomeScreenPlatform;
  standalone: boolean;
  added: boolean;
}): boolean {
  return input.platform !== "desktop" && !input.standalone && !input.added;
}
