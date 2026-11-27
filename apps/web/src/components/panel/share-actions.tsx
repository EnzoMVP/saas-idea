"use client";
// Divulgar a loja: copiar link, compartilhar no WhatsApp, copiar texto para a bio do Instagram.
import { CameraIcon, CopyIcon, MessageCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function shareTexts(storeName: string, url: string) {
  const display = url.replace(/^https?:\/\//, "");
  return {
    whatsapp: `Oi! Agora você pode montar sua capa personalizada da ${storeName} direto pelo link: ${url}`,
    instagramBio: `✨ Monte sua capa personalizada: ${display}`,
  };
}

async function copy(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
    return true;
  } catch {
    toast.error("Não deu para copiar. Segure o dedo no texto e copie.");
    return false;
  }
}

export function ShareActions({
  storeName,
  url,
  onShared,
}: {
  storeName: string;
  url: string;
  /** Chamado depois de qualquer ação (ex.: marcar a etapa "loja no ar"). */
  onShared?: () => void;
}) {
  const texts = shareTexts(storeName, url);
  const display = url.replace(/^https?:\/\//, "");
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex min-w-0 items-center gap-2 rounded-2xl border bg-muted/40 p-2 pl-4">
        <span className="min-w-0 flex-1 truncate font-mono text-sm font-medium">
          {display}
        </span>
        <Button
          className="h-10 shrink-0 rounded-xl"
          onClick={async () => {
            if (await copy(url, "Link copiado!")) onShared?.();
          }}
        >
          <CopyIcon />
          Copiar
        </Button>
      </div>
      <div className="@container">
        <div className="grid gap-2 @md:grid-cols-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(texts.whatsapp)}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => onShared?.()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-white transition hover:bg-[#1ebe5b]"
          >
            <MessageCircleIcon className="size-4.5" />
            Compartilhar no WhatsApp
          </a>
          <Button
            variant="outline"
            className="h-auto min-h-11 rounded-xl py-2 whitespace-normal"
            onClick={async () => {
              if (
                await copy(
                  texts.instagramBio,
                  "Texto copiado! Cole na bio do Instagram.",
                )
              )
                onShared?.();
            }}
          >
            <CameraIcon />
            Copiar para a bio do Instagram
          </Button>
        </div>
      </div>
    </div>
  );
}
