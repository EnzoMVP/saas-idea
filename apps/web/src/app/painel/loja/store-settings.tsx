"use client";
import { CalendarClockIcon, LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { FormError, TextField, WhatsappField } from "@/components/panel/form";
import { SlugField, type SlugStatus } from "@/components/panel/slug-field";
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
import { maskWhatsapp } from "@/lib/panel/whatsapp";
import { changeSlug, updateStoreProfile } from "./actions";

export function ProfileForm({
  name: initialName,
  whatsapp: initialWhatsapp,
}: {
  name: string;
  whatsapp: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [whatsapp, setWhatsapp] = useState(maskWhatsapp(initialWhatsapp));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const dirty =
    name !== initialName || whatsapp !== maskWhatsapp(initialWhatsapp);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const result = await updateStoreProfile({ name, whatsapp });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success("Dados salvos!");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <FormError message={error} />
      <TextField
        label="Nome da loja"
        value={name}
        maxLength={60}
        required
        onChange={(e) => setName(e.target.value)}
      />
      <WhatsappField
        value={whatsapp}
        onValueChange={setWhatsapp}
        required
        hint="A cliente fala com você por ele depois de enviar o pedido."
      />
      <Button
        type="submit"
        className="h-11 rounded-xl text-base font-semibold sm:justify-self-start sm:px-6"
        disabled={pending || !dirty}
      >
        {pending ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}

export function SlugForm({
  currentSlug,
  host,
  nextChangeAt,
}: {
  currentSlug: string;
  host: string;
  /** ISO da próxima troca permitida (null = pode trocar agora). */
  nextChangeAt: string | null;
}) {
  const router = useRouter();
  const [slug, setSlug] = useState(currentSlug);
  const [status, setStatus] = useState<SlugStatus>("idle");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const locked = nextChangeAt !== null;
  const canSubmit = !locked && slug !== currentSlug && status === "available";

  async function confirm() {
    setPending(true);
    setError(null);
    const result = await changeSlug(slug);
    setPending(false);
    setConfirming(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success("Link trocado!");
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <FormError message={error} />
      {locked ? (
        <div className="flex gap-3 rounded-2xl bg-muted/60 p-3 text-sm">
          <CalendarClockIcon className="size-5 shrink-0 text-muted-foreground" />
          <p>
            Você trocou o link recentemente. A próxima troca fica liberada em{" "}
            <strong>
              {new Date(nextChangeAt).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "long",
              })}
            </strong>
            .
          </p>
        </div>
      ) : null}
      <SlugField
        value={slug}
        onChange={setSlug}
        onStatusChange={setStatus}
        host={host}
        currentSlug={currentSlug}
        disabled={locked}
        hint="Você pode trocar 1 vez a cada 30 dias. O link antigo continua funcionando por 90 dias."
      />
      <Button
        variant="outline"
        className="h-11 rounded-xl text-base sm:justify-self-start sm:px-6"
        disabled={!canSubmit}
        onClick={() => setConfirming(true)}
      >
        <LinkIcon />
        Trocar link
      </Button>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Trocar o link da loja?</DialogTitle>
            <DialogDescription>
              Sua loja vai passar para{" "}
              <strong className="font-mono text-foreground">
                {host}
                {slug}
              </strong>
              . O link antigo leva para o novo por 90 dias, e você só poderá
              trocar de novo daqui a 30 dias. Lembre de atualizar a bio do
              Instagram.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" className="h-11 rounded-xl" />
              }
            >
              Cancelar
            </DialogClose>
            <Button
              className="h-11 rounded-xl"
              onClick={confirm}
              disabled={pending}
            >
              {pending ? "Trocando..." : "Trocar link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
