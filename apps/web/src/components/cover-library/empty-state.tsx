import { FolderArchiveIcon, ImagesIcon, SmartphoneIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export function LibraryEmptyState({ usage }: { usage: "cover" | "back" }) {
  const back = usage === "back";
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-5 rounded-2xl border border-dashed bg-accent/40 px-6 py-10 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-background shadow-sm">
        <ImagesIcon className="size-8 text-primary" />
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-semibold">
          {back
            ? "Suba as artes de contracapa"
            : "Suba seu primeiro pacote de capas"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {back
            ? "Contracapas aparecem como opção no grupo “Contracapa” dos seus produtos. Mesmas regras das capas: PNG ou JPG em boa resolução."
            : "As capas ficam disponíveis no “Faça você mesmo” e para você montar os modelos prontos de cada produto. Organize em temas (categorias)."}
        </p>
      </div>
      <ul className="grid w-full gap-2 text-left text-sm">
        <li className="flex items-start gap-3 rounded-xl bg-background p-3">
          <FolderArchiveIcon className="mt-0.5 size-5 shrink-0 text-primary" />
          <span>
            <strong>No computador:</strong> arraste o .zip com as capas (pode
            ter pastas e PDFs). A gente confere a resolução antes de enviar.
          </span>
        </li>
        <li className="flex items-start gap-3 rounded-xl bg-background p-3">
          <SmartphoneIcon className="mt-0.5 size-5 shrink-0 text-primary" />
          <span>
            <strong>No celular:</strong> escolha o .zip ou as fotos da galeria.
            Se a internet cair, continua de onde parou.
          </span>
        </li>
      </ul>
      <Link
        href={`/painel/capas/enviar${back ? "?tipo=contracapa" : ""}`}
        className={buttonVariants({
          size: "lg",
          className: "h-11 w-full px-6 text-base sm:w-auto",
        })}
      >
        {back ? "Enviar contracapas" : "Enviar capas"}
      </Link>
    </div>
  );
}
