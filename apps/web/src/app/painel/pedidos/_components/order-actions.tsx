"use client";

import type { OrderStatus } from "@capaki/domain";
import {
  Check,
  Coins,
  Download,
  Factory,
  FileCog,
  PackageCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type ActionResult,
  changeStatusAction,
  renderPdfAction,
} from "../actions";

interface Props {
  orderId: string;
  status: OrderStatus;
  pdfReady: boolean;
  canRenderPdf: boolean;
  /** Algum item usa imagem da cliente (reimpressão impossível depois da entrega). */
  usesCustomerImage: boolean;
}

function report(res: ActionResult) {
  if (res.ok) toast.success(res.message);
  else toast.error(res.message);
}

export function OrderActions({
  orderId,
  status,
  pdfReady,
  canRenderPdf,
  usesCustomerImage,
}: Props) {
  const [pending, start] = useTransition();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [note, setNote] = useState("");

  const run = (
    to: "approved" | "rejected" | "in_production" | "delivered",
    extra?: string,
  ) =>
    start(async () => {
      const res = await changeStatusAction({ orderId, to, note: extra });
      report(res);
      if (res.ok) {
        setRejectOpen(false);
        setDeliverOpen(false);
        setNote("");
      }
    });

  const pdfLink = (
    <a
      href={`/painel/pedidos/${orderId}/pdf`}
      className={buttonVariants({
        variant: "outline",
        size: "lg",
        className: "flex-1 sm:flex-none",
      })}
    >
      <Download aria-hidden /> Baixar PDF
    </a>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {status === "awaiting_approval" && (
          <Button
            size="lg"
            className="flex-1 sm:flex-none"
            disabled={pending}
            onClick={() => run("approved")}
          >
            <Check aria-hidden /> Aprovar pedido
          </Button>
        )}
        {status === "awaiting_credits" && (
          <Link
            href="/painel/creditos#plano"
            className={buttonVariants({
              size: "lg",
              className: "flex-1 sm:flex-none",
            })}
          >
            <Coins aria-hidden /> Suba de plano para liberar
          </Link>
        )}
        {status === "approved" && (
          <Button
            size="lg"
            className="flex-1 sm:flex-none"
            disabled={pending}
            onClick={() => run("in_production")}
          >
            <Factory aria-hidden /> Em produção
          </Button>
        )}
        {(status === "approved" || status === "in_production") && (
          <Button
            size="lg"
            variant={status === "in_production" ? "default" : "outline"}
            className="flex-1 sm:flex-none"
            disabled={pending}
            onClick={() => setDeliverOpen(true)}
          >
            <PackageCheck aria-hidden /> Entregue
          </Button>
        )}
        {pdfReady && pdfLink}
        {canRenderPdf && (
          <Button
            size="lg"
            variant="outline"
            className="flex-1 sm:flex-none"
            disabled={pending}
            onClick={() =>
              start(async () => report(await renderPdfAction(orderId)))
            }
          >
            <FileCog aria-hidden /> Gerar PDF
          </Button>
        )}
        {(status === "awaiting_approval" || status === "awaiting_credits") && (
          <Button
            size="lg"
            variant="ghost"
            className="flex-1 text-destructive sm:flex-none"
            disabled={pending}
            onClick={() => setRejectOpen(true)}
          >
            <X aria-hidden /> Recusar
          </Button>
        )}
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recusar este pedido?</DialogTitle>
            <DialogDescription>
              Os créditos reservados voltam para o seu saldo e as imagens da
              cliente são apagadas. Avise a cliente pelo WhatsApp depois.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="reject-note">Motivo (opcional, só para você)</Label>
            <Textarea
              id="reject-note"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: cliente desistiu, pagamento não confirmado…"
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Voltar
            </DialogClose>
            <Button
              size="lg"
              variant="destructive"
              disabled={pending}
              onClick={() => run("rejected", note)}
            >
              Recusar pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deliverOpen} onOpenChange={setDeliverOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar como entregue?</DialogTitle>
            <DialogDescription>
              O PDF e as imagens enviadas pela cliente serão apagados. O
              registro do pedido e a miniatura continuam no histórico.
            </DialogDescription>
          </DialogHeader>
          {usesCustomerImage ? (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
              Este pedido tem capa com imagem da cliente: depois de entregue,{" "}
              <strong>não será possível reimprimir</strong>. Baixe o PDF antes
              se quiser guardar.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Como as capas são da sua biblioteca, dá para gerar o PDF de novo
              depois, se precisar.
            </p>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Voltar
            </DialogClose>
            <Button
              size="lg"
              disabled={pending}
              onClick={() => run("delivered")}
            >
              Confirmar entrega
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
