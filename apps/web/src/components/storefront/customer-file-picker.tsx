"use client";
// "Faça você mesmo": a cliente manda o próprio miolo (PDF) ou envelope canguru (imagem ou PDF) no lugar
// das opções da vendedora (§4.3). O arquivo não é editado: segue anexado ao pedido para a vendedora baixar.
import { LOW_DPI_THRESHOLD } from "@capaki/print-engine";
import {
  AlertTriangle,
  Check,
  FileText,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { CustomerFileView } from "@/lib/storefront/types";
import {
  CUSTOMER_FILE_ACCEPT,
  UploadError,
  uploadCustomerFile,
} from "@/lib/storefront/upload";
import { cn } from "@/lib/utils";

const COPY = {
  interior: {
    title: "Tem o seu próprio miolo?",
    hint: "Envie o PDF das páginas (até 50 MB). Ele vai para a vendedora do jeito que você mandou.",
    button: "Enviar meu miolo (PDF)",
  },
  envelope: {
    title: "Tem a sua própria arte de envelope?",
    hint: "Envie uma imagem (JPG, PNG ou HEIC, até 25 MB) ou um PDF. Ele vai para a vendedora do jeito que você mandou.",
    button: "Enviar meu envelope",
  },
} as const;

/** DPI do envelope em imagem: o bolso tem a largura do produto (mesma conta do servidor). */
export function envelopeDpi(file: CustomerFileView, trimWidthMm: number) {
  if (!file.image) return null;
  return Math.floor(file.image.pixelSize.width / (trimWidthMm / 25.4));
}

export function CustomerFilePicker({
  kind,
  storeSlug,
  file,
  active,
  trimWidthMm,
  onUploaded,
  onUse,
}: {
  kind: "interior" | "envelope";
  storeSlug: string;
  /** Último arquivo enviado para este grupo (pode não estar escolhido). */
  file: CustomerFileView | null;
  /** O grupo está usando o arquivo da cliente. */
  active: boolean;
  trimWidthMm: number;
  onUploaded: (file: CustomerFileView) => void;
  onUse: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rights, setRights] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const copy = COPY[kind];
  const dpi =
    file && kind === "envelope" ? envelopeDpi(file, trimWidthMm) : null;

  async function send(f: File) {
    setUploading(true);
    setError(null);
    try {
      onUploaded(
        await uploadCustomerFile(f, {
          storeSlug,
          target: kind,
          rightsConfirmed: rights,
        }),
      );
    } catch (err) {
      setError(
        err instanceof UploadError
          ? err.message
          : "Não conseguimos enviar o arquivo. Tente de novo.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      className={cn(
        "mt-3 flex flex-col gap-2 rounded-xl border border-dashed p-3",
        active && "border-solid border-primary/40 bg-primary/5",
      )}
      data-testid={`customer-file-${kind}`}
    >
      <div>
        <p className="text-sm font-medium">{copy.title}</p>
        <p className="text-xs text-muted-foreground">{copy.hint}</p>
      </div>

      {file ? (
        <div className="flex items-center gap-3 rounded-lg bg-background p-2 ring-1 ring-foreground/10">
          <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
            {file.image ? (
              <Image
                src={file.image.url}
                alt=""
                fill
                unoptimized
                sizes="48px"
                className="object-cover"
              />
            ) : (
              <FileText className="size-6 text-muted-foreground" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {file.fileName}
            </span>
            <span className="text-xs text-muted-foreground">
              {active ? "Usando o seu arquivo" : "Enviado"}
            </span>
          </span>
          {active ? (
            <Check className="size-5 shrink-0 text-primary" strokeWidth={3} />
          ) : (
            <Button size="sm" variant="secondary" onClick={onUse}>
              Usar este
            </Button>
          )}
        </div>
      ) : null}

      {dpi !== null && dpi < LOW_DPI_THRESHOLD ? (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />A imagem do
          envelope tem pouca resolução ({dpi} DPI) e pode sair borrada. Se tiver
          uma maior, envie de novo.
        </p>
      ) : null}

      <label
        htmlFor={id}
        className="flex items-start gap-2 text-sm leading-snug"
      >
        <Checkbox
          id={id}
          checked={rights}
          onCheckedChange={(v) => setRights(v === true)}
          className="mt-0.5"
        />
        Tenho direito de usar este arquivo
      </label>
      <input
        ref={inputRef}
        type="file"
        accept={CUSTOMER_FILE_ACCEPT[kind]}
        className="hidden"
        data-testid={`customer-file-input-${kind}`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void send(f);
        }}
      />
      <Button
        variant="outline"
        size="lg"
        className="h-11"
        disabled={!rights || uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploading ? (
          <Loader2 className="animate-spin" />
        ) : file ? (
          <RefreshCw />
        ) : (
          <Upload />
        )}
        {uploading ? "Enviando…" : file ? "Trocar o arquivo" : copy.button}
      </Button>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
