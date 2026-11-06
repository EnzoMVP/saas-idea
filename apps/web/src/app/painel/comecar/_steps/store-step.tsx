"use client";
// Etapa 1: criar a loja (nome, link, WhatsApp) e depois foto de perfil + banner.
import { cn } from "cn";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { createStore, setStoreImage } from "@/app/painel/loja/actions";
import { FormError, TextField, WhatsappField } from "@/components/panel/form";
import { ImageUpload } from "@/components/panel/image-upload";
import { SlugField, type SlugStatus } from "@/components/panel/slug-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { slugify } from "@/lib/panel/slug";
import { maskWhatsapp } from "@/lib/panel/whatsapp";

export function CreateStoreForm({
  host,
  defaultWhatsapp,
}: {
  host: string;
  defaultWhatsapp: string | null;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>("idle");
  const [whatsapp, setWhatsapp] = useState(
    defaultWhatsapp ? maskWhatsapp(defaultWhatsapp) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (slugStatus === "invalid" || slugStatus === "taken") {
      setError("Escolha outro link para a loja.");
      return;
    }
    setPending(true);
    setError(null);
    const result = await createStore({ name, slug, whatsapp });
    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    // Loja criada: o tutorial guiado começa no Início (§6.2.1); foto e banner viram etapa opcional dele.
    router.push("/painel");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <FormError message={error} />
      <TextField
        label="Nome da loja"
        placeholder="Ana Papelaria"
        value={name}
        maxLength={60}
        required
        onChange={(e) => {
          setName(e.target.value);
          if (!slugTouched) setSlug(slugify(e.target.value));
        }}
        hint="Aparece no topo da sua loja."
      />
      <SlugField
        value={slug}
        onChange={(next) => {
          setSlugTouched(true);
          setSlug(next);
        }}
        onStatusChange={setSlugStatus}
        host={host}
      />
      <WhatsappField
        value={whatsapp}
        onValueChange={setWhatsapp}
        required
        hint="As clientes falam com você por ele depois de enviar o pedido."
      />
      <Button
        type="submit"
        className="h-12 rounded-xl text-base font-semibold"
        disabled={pending || slugStatus === "checking"}
      >
        {pending ? "Criando..." : "Criar minha loja"}
        <ArrowRightIcon />
      </Button>
    </form>
  );
}

export function StoreImagesForm({
  avatarUrl,
  bannerUrl,
  continueHref,
}: {
  avatarUrl: string | null;
  bannerUrl: string | null;
  continueHref?: string;
}) {
  const router = useRouter();
  async function save(kind: "avatar" | "banner", key: string | null) {
    const result = await setStoreImage(kind, key);
    if (!result.ok) throw new Error(result.error);
    router.refresh();
  }
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Foto de perfil</p>
        <ImageUpload
          target={{ kind: "avatar" }}
          maxSide={512}
          shape="circle"
          previewUrl={avatarUrl}
          label="Escolher foto"
          emptyHint="Sua logo ou uma foto sua. Fica redondinha."
          onUploaded={(key) => save("avatar", key)}
          onRemove={() => save("avatar", null)}
        />
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Banner</p>
        <ImageUpload
          target={{ kind: "banner" }}
          maxSide={1600}
          shape="banner"
          previewUrl={bannerUrl}
          label="Escolher banner"
          emptyHint="Imagem larga para o topo da loja (3:1)"
          onUploaded={(key) => save("banner", key)}
          onRemove={() => save("banner", null)}
        />
      </div>
      {continueHref ? (
        <Link
          href={continueHref}
          className={cn(
            buttonVariants(),
            "h-12 rounded-xl text-base font-semibold",
          )}
        >
          Continuar
          <ArrowRightIcon />
        </Link>
      ) : null}
    </div>
  );
}
