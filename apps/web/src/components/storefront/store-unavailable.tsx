import { Store } from "lucide-react";
import { StoreFooter } from "./store-footer";

/** Loja suspensa: página amigável, sem catálogo. */
export function StoreUnavailable({ name }: { name: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center px-6 pt-24 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <Store className="size-7" />
      </div>
      <h1 className="mt-6 text-xl font-semibold">
        {name} está indisponível no momento
      </h1>
      <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">
        Esta loja não está recebendo pedidos agora. Se você já fez um pedido,
        use o link de acompanhamento que recebeu.
      </p>
      <StoreFooter />
    </main>
  );
}
