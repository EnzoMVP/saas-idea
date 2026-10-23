import Image from "next/image";
import { cn } from "@/lib/utils";

/** Foto de perfil da loja; sem foto, a inicial do nome. */
export function StoreAvatar({
  name,
  url,
  size,
  className,
}: {
  name: string;
  url: string | null;
  size: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent font-semibold text-accent-foreground",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {url ? (
        <Image
          src={url}
          alt=""
          fill
          sizes={`${size}px`}
          unoptimized
          className="object-cover"
        />
      ) : (
        name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}
