"use client";
// Controles da tela Conta e dados: apagar dados por WhatsApp, encerrar e reabrir a conta.
import {
  isCloseAccountConfirmed,
  CLOSE_ACCOUNT_CONFIRMATION_WORD as WORD,
} from "@capaki/domain";
import { RotateCcwIcon, TriangleAlertIcon, UserXIcon } from "lucide-react";
import { type FormEvent, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormError, TextField, WhatsappField } from "@/components/panel/form";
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
import {
  closeAccountAction,
  eraseByWhatsappAction,
  reopenAccountAction,
} from "./actions";

export function EraseByWhatsappForm() {
  const [whatsapp, setWhatsapp] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setConfirming(true);
  }

  const run = () =>
    start(async () => {
      const res = await eraseByWhatsappAction(whatsapp);
      setConfirming(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setWhatsapp("");
      if (res.erased === 0) toast.info("Nenhum pedido com dados desse número.");
      else
        toast.success(
          res.erased === 1
            ? "Dados apagados de 1 pedido."
            : `Dados apagados de ${res.erased} pedidos.`,
        );
    });

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <FormError message={error} />
      <WhatsappField
        label="WhatsApp da cliente"
        value={whatsapp}
        onValueChange={setWhatsapp}
        required
        hint="Apaga nome e WhatsApp de todos os pedidos desse número. Os pedidos continuam no histórico."
      />
      <Button
        type="submit"
        variant="outline"
        className="h-11 rounded-xl text-base sm:justify-self-start sm:px-6"
        disabled={pending || whatsapp.replace(/\D/g, "").length < 10}
      >
        <UserXIcon aria-hidden /> Apagar dados da cliente
      </Button>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar os dados de {whatsapp}?</DialogTitle>
            <DialogDescription>
              O nome e o WhatsApp somem de todos os pedidos desse número na sua
              loja. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Voltar
            </DialogClose>
            <Button
              size="lg"
              variant="destructive"
              disabled={pending}
              onClick={run}
            >
              Apagar dados
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}

export function CloseAccountButton({ deletionDate }: { deletionDate: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const confirmed = isCloseAccountConfirmed(typed);

  const run = () =>
    start(async () => {
      const res = await closeAccountAction(typed);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast.success("Conta encerrada. Sua loja saiu do ar.");
    });

  return (
    <>
      <Button
        variant="destructive"
        className="h-11 rounded-xl text-base sm:justify-self-start sm:px-6"
        onClick={() => {
          setTyped("");
          setError(null);
          setOpen(true);
        }}
      >
        Encerrar minha conta
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Encerrar sua conta?</DialogTitle>
            <DialogDescription>
              Sua loja sai do ar agora e para de receber pedidos.
            </DialogDescription>
          </DialogHeader>
          <ul className="grid gap-1.5 text-sm">
            <li className="flex gap-2">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>
                Em <strong>{deletionDate}</strong> tudo será apagado: pedidos,
                capas, fontes, produtos, dados das clientes e o seu login.
              </span>
            </li>
            <li className="flex gap-2">
              <RotateCcwIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span>Até lá, você pode reabrir a conta por esta tela.</span>
            </li>
            <li className="flex gap-2">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span>
                Créditos que sobrarem não são reembolsados. Baixe a planilha de
                pedidos antes, se quiser guardar.
              </span>
            </li>
          </ul>
          <FormError message={error} />
          <TextField
            label={
              <>
                Para confirmar, digite <strong>{WORD}</strong>
              </>
            }
            value={typed}
            autoComplete="off"
            autoCapitalize="characters"
            onChange={(e) => setTyped(e.target.value)}
          />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Voltar
            </DialogClose>
            <Button
              size="lg"
              variant="destructive"
              disabled={pending || !confirmed}
              onClick={run}
            >
              {pending ? "Encerrando..." : "Encerrar conta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ReopenAccountButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      className="h-11 rounded-xl text-base font-semibold sm:justify-self-start sm:px-6"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await reopenAccountAction();
          if (res.ok) toast.success("Conta reaberta. Sua loja voltou ao ar.");
          else toast.error(res.error);
        })
      }
    >
      <RotateCcwIcon aria-hidden /> {pending ? "Reabrindo..." : "Reabrir conta"}
    </Button>
  );
}
