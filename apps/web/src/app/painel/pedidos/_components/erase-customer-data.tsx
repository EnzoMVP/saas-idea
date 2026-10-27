"use client";
// LGPD (§7): a vendedora apaga nome e WhatsApp da cliente (deste pedido ou de todos os pedidos do número).

import type { CustomerDataScope } from "@capaki/orders";
import { UserX } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { eraseCustomerDataAction } from "../actions";

interface Props {
  orderId: string;
  /** Pedidos da loja com o mesmo WhatsApp (inclui este). */
  sameWhatsappOrders: number;
}

export function EraseCustomerData({ orderId, sameWhatsappOrders }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const run = (scope: CustomerDataScope) =>
    start(async () => {
      const res = await eraseCustomerDataAction({ orderId, scope });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
      } else toast.error(res.message);
    });

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="w-fit text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <UserX aria-hidden /> Apagar dados da cliente
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar nome e WhatsApp da cliente?</DialogTitle>
            <DialogDescription>
              Use quando a cliente pedir a exclusão dos dados dela. O pedido
              continua no histórico (itens, textos, valores e datas), mas sem
              nome e WhatsApp. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Depois disso não será possível chamar a cliente pelo WhatsApp a
            partir deste pedido. Se o PDF já foi gerado, ele é refeito sem os
            dados.
          </p>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Voltar
            </DialogClose>
            {sameWhatsappOrders > 1 && (
              <Button
                size="lg"
                variant="destructive"
                disabled={pending}
                onClick={() => run("same_whatsapp")}
              >
                Apagar dos {sameWhatsappOrders} pedidos deste número
              </Button>
            )}
            <Button
              size="lg"
              variant={sameWhatsappOrders > 1 ? "outline" : "destructive"}
              disabled={pending}
              onClick={() => run("order")}
            >
              {sameWhatsappOrders > 1 ? "Só deste pedido" : "Apagar dados"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
