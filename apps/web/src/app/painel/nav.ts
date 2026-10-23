// Itens de navegação do painel da vendedora. Cada área é de um dono; o layout só lê esta lista.
export const PANEL_NAV = [
  { href: "/painel", label: "Início", icon: "home" },
  { href: "/painel/pedidos", label: "Pedidos", icon: "inbox" },
  { href: "/painel/produtos", label: "Produtos", icon: "book" },
  { href: "/painel/capas", label: "Capas", icon: "images" },
  { href: "/painel/creditos", label: "Créditos", icon: "coins" },
  { href: "/painel/loja", label: "Minha loja", icon: "store" },
] as const;
