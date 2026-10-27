"use client";

import { Loader2, Plus, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import type { FontOption } from "@/components/editor/contract";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cssFamilyFor, ensureCssFont } from "@/lib/fonts/client";
import {
  type ActionResult,
  addGoogleFont,
  archiveStoreFont,
  setPlatformFontHidden,
} from "./actions";

/** Amostra escrita na própria fonte (carregada quando aparece na tela). */
export function FontSample({
  font,
  text = "Agenda 2027 · Ação & Coração",
}: {
  font: FontOption;
  text?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      ensureCssFont(font)
        .then(() => alive && setReady(true))
        .catch(() => {});
    });
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [font]);
  return (
    <span
      ref={ref}
      className="block truncate text-xl leading-snug transition-opacity"
      style={{
        fontFamily: ready ? `"${cssFamilyFor(font.id)}"` : undefined,
        opacity: ready ? 1 : 0.25,
      }}
    >
      {text}
    </span>
  );
}

export function PlatformFontToggle({
  rowId,
  hidden,
  family,
}: {
  rowId: string;
  hidden: boolean;
  family: string;
}) {
  const [pending, start] = useTransition();
  const [optimisticHidden, setOptimistic] = useOptimistic(hidden);
  return (
    <Switch
      aria-label={`Mostrar ${family} na loja`}
      checked={!optimisticHidden}
      disabled={pending}
      onCheckedChange={(visible) =>
        start(async () => {
          setOptimistic(!visible);
          const r = await setPlatformFontHidden(rowId, !visible);
          if (!r.ok) toast.error(r.error);
        })
      }
    />
  );
}

export function RemoveFontButton({
  rowId,
  family,
}: {
  rowId: string;
  family: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-10 text-muted-foreground"
      aria-label={`Remover ${family}`}
      disabled={pending}
      onClick={() => {
        if (
          !window.confirm(
            `Remover “${family}”? Pedidos e modelos que já usam esta fonte continuam iguais.`,
          )
        )
          return;
        start(async () => {
          const r = await archiveStoreFont(rowId);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}

export function GoogleFontForm() {
  const [state, action, pending] = useActionState<
    ActionResult | null,
    FormData
  >(addGoogleFont, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      formRef.current?.reset();
    }
  }, [state]);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-2">
      <label htmlFor="google-family" className="text-sm font-medium">
        Adicionar do Google Fonts
      </label>
      <div className="flex gap-2">
        <Input
          id="google-family"
          name="family"
          placeholder="Nome da fonte, ex.: Lobster"
          required
          maxLength={60}
          className="h-11"
          autoComplete="off"
        />
        <Button type="submit" size="lg" className="h-11" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />}
          Adicionar
        </Button>
      </div>
      {state && !state.ok ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Procure em fonts.google.com e digite o nome exato. Conferimos se ela tem
        acentos e cedilha.
      </p>
    </form>
  );
}

export function UploadFontForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [license, setLicense] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    if (license) data.set("license", "on");
    setPending(true);
    try {
      const res = await fetch("/api/fonts", { method: "POST", body: data });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        font?: FontOption;
      };
      if (!res.ok || !body.font) {
        setError(body.error ?? "Não foi possível enviar a fonte.");
        return;
      }
      toast.success(`“${body.font.family}” adicionada.`);
      formRef.current?.reset();
      setLicense(false);
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="flex flex-col gap-3"
      data-testid="upload-font-form"
    >
      <span className="text-sm font-medium">Enviar arquivo de fonte</span>
      <Input
        type="file"
        name="file"
        accept=".ttf,.otf,font/ttf,font/otf"
        required
        aria-label="Arquivo .ttf ou .otf"
        className="h-11 py-2"
      />
      <Input
        name="family"
        placeholder="Nome para mostrar (opcional)"
        maxLength={60}
        className="h-11"
        aria-label="Nome para mostrar"
      />
      <label
        htmlFor={id}
        className="flex items-start gap-2 text-sm leading-snug"
      >
        <Checkbox
          id={id}
          checked={license}
          onCheckedChange={(v) => setLicense(v === true)}
          className="mt-0.5"
        />
        Confirmo que tenho licença para usar esta fonte em produtos que vendo.
      </label>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        variant="outline"
        className="h-11"
        disabled={pending || !license}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Upload />}
        Enviar fonte
      </Button>
      <p className="text-xs text-muted-foreground">
        .ttf ou .otf, até 10 MB. A fonte precisa ter todos os acentos (ã â á à ç
        é ê í ó ô õ ú) e maiúsculas. Ela fica só na sua loja.
      </p>
    </form>
  );
}
