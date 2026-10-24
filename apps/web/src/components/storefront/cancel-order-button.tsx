"use client";
import { Loader2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { addEntry } from "@/lib/storefront/cart";
import {
  clearLastOrder,
  readCart,
  writeCart,
} from "@/lib/storefront/cart-store";
import type { CartEntry } from "@/lib/storefront/types";

type Result =
  | { ok: true; storeId: string; storeSlug: string; entries: CartEntry[] }
  | { ok: false; message: string };

/** "Cancelar e corrigir" (spec §4.7): cancela e reabre os itens no carrinho. */
export function CancelOrderButton({
  cancel,
}: {
  cancel: () => Promise<Result>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      const r = await cancel();
      if (!r.ok) {
        toast.error(r.message);
        setOpen(false);
        router.refresh();
        return;
      }
      let cart = readCart(r.storeId);
      for (const e of r.entries) cart = addEntry(cart, e);
      writeCart(r.storeId, cart);
      clearLastOrder(r.storeId);
      toast.success("Pedido cancelado. Seus itens voltaram para o carrinho.");
      router.push(`/${r.storeSlug}/carrinho`);
    } catch {
      toast.error("Não foi possível cancelar agora. Tente de novo.");
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        className="h-12 w-full rounded-xl bg-background text-base"
        onClick={() => setOpen(true)}
        data-testid="cancel-order"
      >
        <Undo2 className="size-4" />
        Cancelar e corrigir
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent
          className="max-w-[calc(100%-2rem)] gap-5 rounded-3xl p-6 sm:max-w-sm"
          showCloseButton={false}
        >
          <div className="space-y-2">
            <DialogTitle className="text-lg font-semibold">
              Cancelar para corrigir?
            </DialogTitle>
            <DialogDescription className="text-[15px] leading-relaxed">
              Este pedido será cancelado e os itens voltam para o seu carrinho,
              do jeito que estavam. Depois de corrigir, é só enviar de novo.
            </DialogDescription>
          </div>
          <div className="grid gap-2">
            <Button
              className="h-12 rounded-xl text-base"
              onClick={confirm}
              disabled={busy}
              data-testid="confirm-cancel"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              Cancelar e corrigir
            </Button>
            <Button
              variant="ghost"
              className="h-11 rounded-xl"
              onClick={() => setOpen(false)}
              disabled={busy}
            >
              Manter pedido
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
