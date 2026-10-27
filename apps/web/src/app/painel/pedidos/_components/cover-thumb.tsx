import { cn } from "cn";
import { BookImage } from "lucide-react";

/** Miniatura da capa (gerada no servidor). Enquanto não existe, um marcador neutro. */
export function CoverThumb({
  url,
  alt,
  className,
}: {
  url: string | null;
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative aspect-[155/215] shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-border",
        className,
      )}
    >
      {url ? (
        // biome-ignore lint/performance/noImgElement: URL assinada e temporária do armazenamento privado
        <img
          src={url}
          alt={alt}
          className="size-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <BookImage className="size-1/3" aria-hidden />
          <span className="sr-only">{alt}</span>
        </div>
      )}
    </div>
  );
}
