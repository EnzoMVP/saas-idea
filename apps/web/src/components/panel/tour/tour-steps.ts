// Textos e alvos do tutorial guiado (spec §6.2.1). Cada etapa tem fases escolhidas pela URL: a primeira cujo
// `when` bate vale; a última (sem `when`) leva até a tela certa pela navegação. Alvos = valores de `data-tour`
// (o primeiro visível vence: barra lateral no computador, abas inferiores no celular).
import type { TourStepId } from "@/lib/panel/tour";

export interface TourPhase {
  when?: (pathname: string) => boolean;
  targets: string[];
  title: string;
  body: string;
  /** Alvo grande (formulário inteiro): balão fixo no topo. */
  docked?: boolean;
  /** Seção minimizável (`data-tour` do botão dela): o tutorial abre antes de apontar. */
  reveal?: string;
  /** Tocar no alvo confirma a etapa (etapas de clique). */
  ackOnClick?: boolean;
  /** Sem alvo para tocar (ex.: esperando o envio terminar): dica que não bloqueia a tela. */
  passive?: boolean;
  /** Fase de navegação (item do menu): a vendedora toca no menu; nem "Próximo" pula esse toque. */
  nav?: boolean;
}

export interface TourModal {
  title: string;
  body: string;
  items?: string[];
  cta: string;
}

export interface TourStepUi {
  /** Tela onde a etapa acontece (botão "Ir para" se o alvo sumir). */
  home: { href: string; label: string };
  modal?: TourModal;
  phases: TourPhase[];
}

const is = (path: string) => (p: string) => p === path;
const PRODUCT_PAGE = /^\/painel\/produtos\/(?!novo$|materiais$)[^/]+$/;
const MODEL_EDITOR = /^\/painel\/produtos\/[^/]+\/modelos\/[^/]+$/;

function nav(targets: string[], title: string, body: string): TourPhase {
  return { targets, title, body, nav: true };
}

const MATERIALS_NAV = nav(
  ["nav-materiais"],
  "Comece pelos seus materiais",
  "Toque em Materiais. É lá que você cadastra o que tem na sua bancada: tamanhos, tipos de capa, arames e cores.",
);

export const TOUR_UI: Record<TourStepId, TourStepUi> = {
  welcome: {
    home: { href: "/painel", label: "Início" },
    modal: {
      title: "Vamos deixar sua loja pronta",
      body: "Em poucos minutos você monta o mínimo para receber pedidos. Eu vou mostrando onde tocar, um passo de cada vez:",
      items: [
        "A cara da sua loja: foto e banner (dá para deixar para depois)",
        "Seus materiais: tamanhos e tipos de capa",
        "Suas capas (as artes, sem texto): a cliente pode montar do zero com qualquer uma",
        "Seu primeiro produto",
        "Um modelo pronto (um só basta: não precisa montar um para cada capa)",
      ],
      cta: "Começar",
    },
    phases: [],
  },
  size: {
    home: { href: "/painel/materiais", label: "Meus materiais" },
    phases: [
      {
        when: is("/painel/materiais"),
        targets: ["material-add-size"],
        title: "Adicione um tamanho",
        body: "Toque aqui e escolha os tamanhos que você faz (A5, A4...). As medidas já vêm prontas. Depois toque em Adicionar.",
      },
      MATERIALS_NAV,
    ],
  },
  coverType: {
    home: { href: "/painel/materiais", label: "Meus materiais" },
    phases: [
      {
        when: is("/painel/materiais"),
        targets: ["material-add-cover_type"],
        title: "Agora o tipo de capa",
        body: "Capa dura, capa mole... Ele define a sangria do arquivo de impressão. Escolha o seu e toque em Adicionar.",
      },
      MATERIALS_NAV,
    ],
  },
  wire: {
    home: { href: "/painel/materiais", label: "Meus materiais" },
    phases: [
      {
        when: is("/painel/materiais"),
        targets: ["material-add-wire"],
        title: "Arame e cores",
        body: "Cadastre o arame com as cores que você tem: a cliente escolhe a cor e vê no 3D. Envelopes, marca-páginas, elásticos e miolos você adiciona aqui mesmo, quando quiser.",
      },
      MATERIALS_NAV,
    ],
  },
  covers: {
    home: { href: "/painel/capas", label: "Capas" },
    phases: [
      {
        when: is("/painel/capas/enviar"),
        targets: ["covers-upload-area"],
        title: "Escolha as suas capas",
        body: "PNG, JPG ou PDF, soltas ou num .zip. Mande as artes sem texto: o nome a cliente coloca. Pode enviar várias de uma vez.",
        docked: true,
      },
      {
        when: (p) => p.startsWith("/painel/capas/importacoes/"),
        targets: [],
        title: "Recebendo suas capas",
        body: "Assim que a primeira capa chegar, o tutorial continua. Se der erro, toque em Capas e envie de novo.",
        passive: true,
      },
      {
        when: is("/painel/capas"),
        targets: ["covers-upload"],
        title: "Suba suas capas",
        body: "Toque em Enviar. Mande todas as suas capas: no “Faça você mesmo” a cliente escolhe qualquer uma e monta do zero. Você não precisa criar um modelo para cada capa.",
      },
      nav(
        ["nav-capas"],
        "Hora das capas",
        "Toque em Capas. É a sua biblioteca de artes: a cliente escolhe uma delas e só coloca o nome.",
      ),
    ],
  },
  product: {
    home: { href: "/painel/produtos", label: "Produtos" },
    phases: [
      {
        when: is("/painel/produtos/novo"),
        targets: ["product-form"],
        title: "Monte seu primeiro produto",
        body: "Dê um nome, marque os tamanhos com o preço e os materiais que ele leva. No fim, toque em Criar produto.",
        docked: true,
      },
      {
        when: is("/painel/produtos"),
        targets: ["product-new"],
        title: "Crie o produto",
        body: "Toque em Novo produto. Ele é montado só com os materiais que você acabou de cadastrar.",
      },
      nav(
        ["nav-produtos"],
        "Agora, o primeiro produto",
        "Toque em Produtos: agenda, caderno, planner... cada um com os seus tamanhos e preços.",
      ),
    ],
  },
  design: {
    home: { href: "/painel/produtos", label: "Produtos" },
    phases: [
      {
        when: (p) => MODEL_EDITOR.test(p),
        targets: ["model-editor"],
        title: "Monte seu primeiro modelo pronto",
        body: "Dê um nome, escolha a capa e o arame e coloque os textos onde a cliente vai escrever (ex.: “Seu nome aqui”). No fim, toque em Criar modelo.",
        docked: true,
      },
      {
        when: (p) => PRODUCT_PAGE.test(p),
        targets: ["model-new"],
        reveal: "section-modelos",
        title: "Seu primeiro modelo pronto",
        body: "Modelo pronto = um produto já montado por você (capa, arame e textos), um atalho para a cliente. Um só basta: com as outras capas ela monta do zero no “Faça você mesmo”. Toque em Criar novo modelo.",
      },
      {
        when: is("/painel/produtos"),
        targets: ["product-card"],
        title: "Abra o produto",
        body: "Toque no produto que você criou para montar o primeiro modelo pronto.",
      },
      nav(
        ["nav-produtos"],
        "Falta o modelo pronto",
        "Toque em Produtos e abra o produto que você criou.",
      ),
    ],
  },
  storePhoto: {
    home: { href: "/painel/loja", label: "Minha loja" },
    phases: [
      {
        when: is("/painel/loja"),
        targets: ["store-images"],
        title: "Sua foto e banner",
        body: "Comece pela cara da sua loja: a foto e o banner aparecem no topo dela. Escolha a foto de perfil (o banner é opcional) ou deixe para depois.",
      },
      nav(
        ["nav-loja", "nav-more"],
        "A cara da sua loja",
        "Toque em Minha loja para colocar sua foto e o banner (no celular, fica em Mais).",
      ),
    ],
  },
  viewStore: {
    home: { href: "/painel", label: "Início" },
    phases: [
      {
        when: is("/painel"),
        targets: ["view-store"],
        title: "Veja como a cliente vê",
        body: "Toque em Ver loja: ela abre numa aba nova. Escolha uma capa e veja a cliente personalizando.",
        ackOnClick: true,
      },
      nav(
        ["nav-inicio"],
        "Veja sua loja",
        "Toque em Início para abrir sua loja como a cliente vê.",
      ),
    ],
  },
  // Cartão próprio (HomeScreenStep): instala num toque ou mostra o caminho do aparelho.
  homeScreen: {
    home: { href: "/painel", label: "Início" },
    phases: [],
  },
  finish: {
    home: { href: "/painel", label: "Início" },
    modal: {
      title: "Tutorial encerrado",
      body: "Você montou o mínimo para a loja funcionar. Agora termine de cadastrar o resto do que você tem, para a cliente ter todas as opções:",
      items: [
        "Os outros arames e cores, miolos, envelopes, marca-páginas e elásticos (em Materiais)",
        "O resto das suas capas: a cliente já pode usar qualquer uma no “Faça você mesmo” (modelos prontos são opcionais, para destacar as que você quiser)",
        "Suas fontes, se as da plataforma não bastarem",
        "Imprimir a folha de teste e divulgar o link da loja",
      ],
      cta: "Continuar",
    },
    phases: [],
  },
};

export function pickPhase(
  ui: TourStepUi,
  pathname: string,
): { phase: TourPhase; index: number } | null {
  const index = ui.phases.findIndex((p) => !p.when || p.when(pathname));
  const phase = ui.phases[index];
  return phase ? { phase, index } : null;
}
