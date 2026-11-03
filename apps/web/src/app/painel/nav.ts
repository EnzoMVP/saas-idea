// Itens de navegação do painel da vendedora. Cada área é de um dono; o layout só lê esta lista.
// Computador: todos na barra lateral, nesta ordem. Celular: os `tab` viram abas da barra inferior (cabem 5 + "Mais"
// a 360px sem cortar texto); os `more` ficam no "Mais" (os créditos também estão sempre no topo).
export interface PanelNavItem {
  href: string;
  label: string;
  /** Rótulo curto da aba do celular (quando o normal não cabe). */
  short?: string;
  icon: "home" | "inbox" | "book" | "swatches" | "images" | "coins" | "store";
  mobile: "tab" | "more";
}

export const PANEL_NAV: readonly PanelNavItem[] = [
  { href: "/painel", label: "Início", icon: "home", mobile: "tab" },
  { href: "/painel/pedidos", label: "Pedidos", icon: "inbox", mobile: "tab" },
  { href: "/painel/produtos", label: "Produtos", icon: "book", mobile: "tab" },
  {
    href: "/painel/materiais",
    label: "Meus materiais",
    short: "Materiais",
    icon: "swatches",
    mobile: "tab",
  },
  { href: "/painel/capas", label: "Capas", icon: "images", mobile: "tab" },
  {
    href: "/painel/creditos",
    label: "Créditos",
    icon: "coins",
    mobile: "more",
  },
  { href: "/painel/loja", label: "Minha loja", icon: "store", mobile: "more" },
];
