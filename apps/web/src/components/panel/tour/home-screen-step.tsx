"use client";
// Etapa "Ícone na tela inicial" do tutorial (spec §6.2.1), a última antes da conclusão: a loja já tem a foto,
// que vira o ícone. Termina quando o banco registra que ela adicionou (fato); dá para deixar para depois
// (o aviso continua no Início). No computador, ou já aberta pelo ícone, a etapa se resolve sozinha.
import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import {
  AppIconPreview,
  HomeScreenActions,
  useHomeScreen,
} from "@/components/pwa/home-screen";
import { Button } from "@/components/ui/button";

export function HomeScreenStep({
  progress,
  storeName,
  iconUrl,
  pending,
  replay,
  onSkip,
  onNext,
  onExit,
  onAdded,
}: {
  progress: ReactNode;
  storeName: string;
  iconUrl: string;
  pending: boolean;
  /** "Refazer tutorial": avança por "Próximo" e dá para sair. */
  replay: boolean;
  onSkip: () => void;
  onNext: () => void;
  onExit: () => void;
  /** Registrou no banco: o tutorial confere e segue. */
  onAdded: () => void;
}) {
  const { env, canPrompt, install } = useHomeScreen();
  const auto = useRef(false);

  // Computador: não tem tela inicial; pula sem mostrar nada. Aberto pelo ícone: o HomeScreenSync do layout
  // já registra; no "Refazer tutorial" basta seguir.
  useEffect(() => {
    if (!env || auto.current || pending) return;
    if (env.platform === "desktop") {
      auto.current = true;
      onSkip();
    } else if (env.standalone && replay) {
      auto.current = true;
      onNext();
    }
  }, [env, pending, replay, onSkip, onNext]);

  if (!env || env.platform === "desktop" || env.standalone) return null;

  const later = (
    <Button
      variant="ghost"
      className="h-11 rounded-xl"
      disabled={pending}
      onClick={replay ? onNext : onSkip}
    >
      {pending ? <Loader2Icon className="animate-spin" /> : null}
      {replay ? "Próximo" : "Deixar para depois"}
    </Button>
  );

  return (
    <div
      className={cn(
        "fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto px-4 py-6 sm:items-center",
      )}
      style={{ backgroundColor: "rgb(28 12 18 / 0.72)" }}
      data-tour-ui
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-home-title"
        className="w-full max-w-md rounded-3xl bg-card p-6 shadow-2xl ring-1 ring-foreground/5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
      >
        {progress}
        <div className="mt-5 flex items-center gap-4">
          <AppIconPreview name={storeName} iconUrl={iconUrl} />
          <div className="min-w-0">
            <h2
              id="tour-home-title"
              className="text-2xl font-bold tracking-tight"
            >
              Sua loja na tela inicial
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Fica com a foto da sua loja. Um toque e o painel abre direto, para
              ver os pedidos na hora.
            </p>
          </div>
        </div>
        <div className="mt-5">
          <HomeScreenActions
            env={env}
            canPrompt={canPrompt}
            install={install}
            onAdded={replay ? onNext : onAdded}
            extra={later}
          />
        </div>
        {replay ? (
          <Button
            variant="ghost"
            className="mt-1 h-11 w-full rounded-xl text-muted-foreground"
            disabled={pending}
            onClick={onExit}
          >
            Sair do tutorial
          </Button>
        ) : null}
      </section>
    </div>
  );
}
