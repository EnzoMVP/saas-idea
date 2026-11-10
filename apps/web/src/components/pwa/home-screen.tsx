"use client";
// Painel na tela inicial do celular (spec §6.1): o ícone é a foto da loja e abre direto o painel.
// - Android (Chrome): o navegador entrega o evento `beforeinstallprompt` e a instalação abre num toque.
// - iPhone: não existe botão que instale; mostramos o caminho (Compartilhar → "Adicionar à Tela de Início").
// - Navegador do Instagram/Facebook: não instala; pede para abrir no Chrome/Safari.
// Registro no banco (`stores.home_screen_at`): ao instalar, ao tocar em "Já adicionei" ou ao abrir pelo ícone.
import { cn } from "cn";
import {
  CheckIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  Loader2Icon,
  PlusSquareIcon,
  ShareIcon,
  SmartphoneIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { markHomeScreenAction } from "@/app/painel/home-screen-actions";
import { Button } from "@/components/ui/button";
import {
  type HomeScreenPlatform,
  homeScreenPlatform,
  shouldNudgeHomeScreen,
} from "@/lib/pwa/home-screen";
import {
  INSTALLED_EVENT as INSTALLED,
  INSTALL_READY_EVENT as READY,
} from "@/lib/pwa/install-script";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    /** Guardado pelo script do layout do painel (o evento pode chegar antes da hidratação). */
    __capInstall?: InstallPromptEvent | null;
  }
}

/** O mesmo que o script do layout, para quem chegou ao painel sem ele (navegando de outra página). */
function hookInstallEvents() {
  const w = window as Window & { __capInstallHooked?: number };
  if (w.__capInstallHooked) return;
  w.__capInstallHooked = 1;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    window.__capInstall = e as InstallPromptEvent;
    window.dispatchEvent(new Event(READY));
  });
  window.addEventListener("appinstalled", () => {
    window.__capInstall = null;
    window.dispatchEvent(new Event(INSTALLED));
  });
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export interface HomeScreenEnv {
  platform: HomeScreenPlatform;
  /** Aberto pelo ícone da tela inicial. */
  standalone: boolean;
}

/** Aparelho, se já está instalado e se o Chrome deixa instalar num toque. `env` é null até montar. */
export function useHomeScreen() {
  const [env, setEnv] = useState<HomeScreenEnv | null>(null);
  const [canPrompt, setCanPrompt] = useState(false);

  useEffect(() => {
    // Sem o script do layout (ex.: chegou ao painel navegando de outra página): escuta daqui.
    hookInstallEvents();
    setEnv({
      platform: homeScreenPlatform(navigator),
      standalone: isStandalone(),
    });
    const sync = () => setCanPrompt(!!window.__capInstall);
    sync();
    window.addEventListener(READY, sync);
    window.addEventListener(INSTALLED, sync);
    return () => {
      window.removeEventListener(READY, sync);
      window.removeEventListener(INSTALLED, sync);
    };
  }, []);

  /** Abre a instalação do Chrome; true = ela aceitou. */
  const install = useCallback(async (): Promise<boolean> => {
    const prompt = window.__capInstall;
    if (!prompt) return false;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    // O convite só vale uma vez.
    window.__capInstall = null;
    setCanPrompt(false);
    return choice.outcome === "accepted";
  }, []);

  return { env, canPrompt, install };
}

/** Grava "adicionou" e atualiza o painel. */
function useMarkAdded(onAdded?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const mark = useCallback(
    () =>
      start(async () => {
        try {
          const r = await markHomeScreenAction();
          if (!r.ok) {
            toast.error(r.error);
            return;
          }
        } catch {
          toast.error("Não deu para salvar. Tente de novo.");
          return;
        }
        onAdded?.();
        router.refresh();
      }),
    [onAdded, router],
  );
  return { mark, pending };
}

/**
 * Fica no layout do painel: aberto pelo ícone (ou instalado agora pelo Chrome), registra no banco sem a
 * vendedora precisar fazer nada.
 */
export function HomeScreenSync({ added }: { added: boolean }) {
  const { env } = useHomeScreen();
  const { mark } = useMarkAdded();
  useEffect(() => {
    if (added || !env) return;
    if (env.standalone) {
      mark();
      return;
    }
    window.addEventListener(INSTALLED, mark);
    return () => window.removeEventListener(INSTALLED, mark);
  }, [added, env, mark]);
  return null;
}

/** Como o ícone vai ficar na tela inicial: a foto da loja com o nome embaixo. */
export function AppIconPreview({
  name,
  iconUrl,
  className,
}: {
  name: string;
  iconUrl: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-[76px] shrink-0 flex-col items-center gap-1.5",
        className,
      )}
    >
      {/* biome-ignore lint/performance/noImgElement: ícone gerado pela rota do PWA */}
      <img
        src={iconUrl}
        alt=""
        width={60}
        height={60}
        className="size-[60px] rounded-[16px] bg-white object-cover shadow-[0_6px_16px_-6px_rgba(0,0,0,.45)] ring-1 ring-black/5"
      />
      <span className="w-full truncate text-center text-[11px] leading-tight font-medium">
        {name}
      </span>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
        {n}
      </span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

const Key = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-semibold text-foreground">
    {children}
  </span>
);

/** Passo a passo de cada aparelho (quando o navegador não instala num toque). */
export function HomeScreenGuide({
  platform,
}: {
  platform: HomeScreenPlatform;
}) {
  const [copied, setCopied] = useState(false);
  if (platform === "in-app") {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/painel`);
        setCopied(true);
      } catch {
        toast.error("Não deu para copiar. Abra o menu e escolha o navegador.");
      }
    };
    return (
      <div className="grid gap-3 text-sm">
        <p className="text-muted-foreground">
          Você está no navegador do Instagram ou do Facebook, que não deixa
          adicionar à tela inicial.
        </p>
        <ol className="grid gap-2.5">
          <Step n={1}>
            Toque em <Key>⋯</Key> no canto da tela e escolha{" "}
            <Key>Abrir no navegador</Key> (Chrome ou Safari).
          </Step>
          <Step n={2}>Lá, entre no painel e toque em adicionar.</Step>
        </ol>
        <Button variant="outline" className="h-11 rounded-xl" onClick={copy}>
          {copied ? <CheckIcon /> : <CopyIcon />}
          {copied ? "Link copiado" : "Copiar o link do painel"}
        </Button>
      </div>
    );
  }
  if (platform === "ios")
    return (
      <ol className="grid gap-2.5 text-sm">
        <Step n={1}>
          Toque em{" "}
          <Key>
            <ShareIcon className="size-3.5" />
            Compartilhar
          </Key>{" "}
          (no Safari, na barra de baixo; no Chrome, no topo).
        </Step>
        <Step n={2}>
          Role a lista e toque em{" "}
          <Key>
            <PlusSquareIcon className="size-3.5" />
            Adicionar à Tela de Início
          </Key>
          .
        </Step>
        <Step n={3}>
          Toque em <Key>Adicionar</Key>, no canto de cima.
        </Step>
      </ol>
    );
  return (
    <ol className="grid gap-2.5 text-sm">
      <Step n={1}>
        Toque no menu{" "}
        <Key>
          <EllipsisVerticalIcon className="size-3.5" />
        </Key>{" "}
        no canto de cima do Chrome.
      </Step>
      <Step n={2}>
        Toque em <Key>Adicionar à tela inicial</Key> (ou <Key>Instalar app</Key>
        ).
      </Step>
      <Step n={3}>
        Confirme em <Key>Instalar</Key>.
      </Step>
    </ol>
  );
}

/**
 * O que se faz para adicionar, nos dois lugares (aviso do Início e etapa do tutorial): instalação num toque
 * quando o Chrome deixa; senão, o passo a passo e "Já adicionei".
 */
export function HomeScreenActions({
  env,
  canPrompt,
  install,
  onAdded,
  extra,
}: {
  env: HomeScreenEnv;
  canPrompt: boolean;
  install: () => Promise<boolean>;
  onAdded?: () => void;
  /** Botões a mais no fim (ex.: "Deixar para depois" no tutorial). */
  extra?: React.ReactNode;
}) {
  const { mark, pending } = useMarkAdded(onAdded);
  const [busy, setBusy] = useState(false);

  if (canPrompt)
    return (
      <div className="grid gap-2">
        <Button
          className="h-12 rounded-xl text-base font-semibold"
          disabled={busy || pending}
          onClick={async () => {
            setBusy(true);
            try {
              if (await install()) mark();
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy || pending ? (
            <Loader2Icon className="animate-spin" />
          ) : (
            <SmartphoneIcon />
          )}
          Adicionar à tela inicial
        </Button>
        {extra}
      </div>
    );

  return (
    <div className="grid gap-4">
      <HomeScreenGuide platform={env.platform} />
      <div className="grid gap-2">
        {env.platform === "in-app" ? null : (
          <Button
            className="h-12 rounded-xl text-base font-semibold"
            disabled={pending}
            onClick={mark}
          >
            {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
            Já adicionei
          </Button>
        )}
        {extra}
      </div>
    </div>
  );
}

/**
 * Aviso no Início do painel: aparece no celular até ela adicionar (não tem "fechar"; some quando ela
 * adiciona ou abre pelo ícone).
 */
export function HomeScreenNotice({
  storeName,
  iconUrl,
  added,
}: {
  storeName: string;
  iconUrl: string;
  added: boolean;
}) {
  const { env, canPrompt, install } = useHomeScreen();
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);
  if (
    !env ||
    done ||
    !shouldNudgeHomeScreen({
      platform: env.platform,
      standalone: env.standalone,
      added,
    })
  )
    return null;
  return (
    <section
      aria-labelledby="home-screen-title"
      className="rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <AppIconPreview name={storeName} iconUrl={iconUrl} />
        <div className="min-w-0 flex-1">
          <h2 id="home-screen-title" className="font-semibold leading-snug">
            Coloque sua loja na tela inicial
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Um toque no ícone e o painel abre direto, sem procurar o link nem
            entrar de novo.
          </p>
        </div>
      </div>
      <div className="mt-4">
        {canPrompt || open ? (
          <HomeScreenActions
            env={env}
            canPrompt={canPrompt}
            install={install}
            onAdded={() => setDone(true)}
          />
        ) : (
          <Button
            className="h-11 w-full rounded-xl font-semibold"
            onClick={() => setOpen(true)}
          >
            <SmartphoneIcon />
            Como adicionar
          </Button>
        )}
      </div>
    </section>
  );
}
