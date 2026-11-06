"use client";

// Envio em massa (ESPECIFICACAO §6.5). Computador: abre o .zip no navegador, confere DPI, otimiza PNG
// sem perda e envia em paralelo. Celular: manda o .zip inteiro em partes e o servidor processa.
import type { DpiSize } from "@capaki/db/art-dpi";
import { cn } from "cn";
import {
  AlertTriangleIcon,
  FolderArchiveIcon,
  ImagesIcon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  WifiIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveTheme } from "@/app/painel/capas/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  type AnalysisSummary,
  type AnalyzedItem,
  analyzeSources,
  summarize,
} from "@/lib/upload/analyze";
import { type BulkProgress, runBulkUpload } from "@/lib/upload/bulk-upload";
import { CELLULAR_WARNING_BYTES, detectDevice } from "@/lib/upload/device";
import { OxipngPool, poolSize } from "@/lib/upload/oxipng-pool";
import { type CollectedSources, collectSources } from "@/lib/upload/sources";
import {
  uploadZip,
  type ZipUploadHandle,
  type ZipUploadProgress,
} from "@/lib/upload/zip-upload";

type Step =
  | { kind: "pick" }
  | { kind: "analyzing"; done: number; total: number }
  | {
      kind: "review";
      items: AnalyzedItem[];
      collected: CollectedSources;
      summary: AnalysisSummary;
    }
  | { kind: "cellular"; file: File }
  | { kind: "uploading"; progress: BulkProgress | null }
  | { kind: "zip"; progress: ZipUploadProgress | null; paused: boolean }
  | { kind: "error"; message: string };

const isZipFile = (f: File) => /\.zip$/i.test(f.name);

function formatBytes(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function UploadWizard({
  usage,
  sizes,
  themes,
}: {
  usage: "cover" | "back";
  sizes: DpiSize[];
  themes: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const [themeIds, setThemeIds] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const zip = useRef<ZipUploadHandle | null>(null);
  const busy = step.kind === "uploading" || step.kind === "zip";

  // Fechar a aba no meio do envio interrompe; o navegador pergunta antes.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );

  const openImport = (batchId: string) =>
    router.push(`/painel/capas/importacoes/${batchId}`);

  const startZip = (file: File) => {
    setStep({ kind: "zip", progress: null, paused: false });
    const handle = uploadZip(file, {
      usage,
      themeIds: [...themeIds],
      onProgress: (progress) =>
        setStep((s) => (s.kind === "zip" ? { ...s, progress } : s)),
    });
    zip.current = handle;
    handle.done.then(
      (batch) => openImport(batch.id),
      (err: unknown) =>
        setStep({
          kind: "error",
          message: err instanceof Error ? err.message : "O envio parou.",
        }),
    );
  };

  const pick = async (files: File[]) => {
    if (files.length === 0) return;
    const device = detectDevice();
    const zips = files.filter(isZipFile);
    // Celular com um .zip: vai inteiro para o servidor.
    if (device.preferServerZip && zips.length === 1 && files.length === 1) {
      const file = zips[0] as File;
      if (device.cellular && file.size > CELLULAR_WARNING_BYTES)
        setStep({ kind: "cellular", file });
      else startZip(file);
      return;
    }
    setStep({ kind: "analyzing", done: 0, total: 0 });
    try {
      const collected = await collectSources(files);
      const items = await analyzeSources(
        collected.sources,
        sizes,
        (done, total) => setStep({ kind: "analyzing", done, total }),
      );
      setStep({
        kind: "review",
        items,
        collected,
        summary: summarize(items),
      });
    } catch {
      setStep({
        kind: "error",
        message: "Não conseguimos ler esses arquivos. Tente de novo.",
      });
    }
  };

  const send = async (items: AnalyzedItem[], collected: CollectedSources) => {
    const device = detectDevice();
    const pool = device.canOptimise ? new OxipngPool(poolSize()) : null;
    const controller = new AbortController();
    abort.current = controller;
    setStep({ kind: "uploading", progress: null });
    try {
      const result = await runBulkUpload(items, {
        usage,
        themeIds: [...themeIds],
        skipped: collected.skipped,
        optimiser: pool,
        signal: controller.signal,
        onProgress: (progress) => setStep({ kind: "uploading", progress }),
      });
      if (result.phase === "cancelled") setStep({ kind: "pick" });
      else if (result.batchId) openImport(result.batchId);
    } catch (err) {
      setStep({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "O envio parou. Verifique a internet e tente de novo.",
      });
    } finally {
      pool?.destroy();
      await collected.close();
    }
  };

  if (step.kind === "analyzing")
    return (
      <Card>
        <div className="flex items-center gap-3">
          <Loader2Icon className="size-6 animate-spin text-primary" />
          <div>
            <h2 className="font-semibold">Conferindo os arquivos</h2>
            <p className="text-sm text-muted-foreground">
              {step.total > 0
                ? `${step.done.toLocaleString("pt-BR")} de ${step.total.toLocaleString("pt-BR")}`
                : "Abrindo…"}
            </p>
          </div>
        </div>
        <Progress
          value={step.total ? (step.done / step.total) * 100 : 0}
          aria-label="Conferência"
        />
      </Card>
    );

  if (step.kind === "review") {
    const { summary, items, collected } = step;
    const skippedCount = collected.skipped.length + summary.unreadable;
    return (
      <Card>
        <h2 className="text-lg font-semibold">
          {summary.ready === 1
            ? "1 arquivo pronto para enviar"
            : `${summary.ready.toLocaleString("pt-BR")} arquivos prontos para enviar`}
        </h2>
        <p className="text-sm text-muted-foreground">
          {formatBytes(summary.totalBytes)}
          {summary.pdfs > 0 &&
            ` · ${summary.pdfs} PDF${summary.pdfs > 1 ? "s" : ""} (convertidos a 300 DPI no servidor)`}
        </p>
        {summary.bySize.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangleIcon className="size-4" />
              {summary.lowDpiItems} com resolução baixa em algum tamanho
            </p>
            <ul className="flex flex-wrap gap-2">
              {summary.bySize.map((s) => (
                <li key={s.sizeId} className="rounded-full bg-white px-3 py-1">
                  {s.name}: <strong>{s.count}</strong> (mín. {s.minDpi} DPI)
                </li>
              ))}
            </ul>
            <p>Elas sobem do mesmo jeito; a cliente vê um aviso.</p>
          </div>
        )}
        {skippedCount > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              {skippedCount}{" "}
              {skippedCount === 1 ? "arquivo fica" : "arquivos ficam"} de fora
            </summary>
            <ul className="mt-2 divide-y">
              {collected.skipped.map((s) => (
                <li key={`skip-${s.fileName}`} className="py-1.5">
                  <span className="font-medium">{s.fileName}</span>
                  <span className="text-muted-foreground"> · {s.reason}</span>
                </li>
              ))}
              {items
                .filter((i) => i.error)
                .map((i) => (
                  <li key={i.source.id} className="py-1.5">
                    <span className="font-medium">{i.source.fileName}</span>
                    <span className="text-muted-foreground"> · {i.error}</span>
                  </li>
                ))}
            </ul>
          </details>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => {
              void collected.close();
              setStep({ kind: "pick" });
            }}
          >
            Escolher outros
          </Button>
          <Button
            className="h-11 px-6"
            disabled={summary.ready === 0}
            onClick={() => send(items, collected)}
          >
            Enviar {summary.ready.toLocaleString("pt-BR")}
          </Button>
        </div>
      </Card>
    );
  }

  if (step.kind === "cellular")
    return (
      <Card>
        <WifiIcon className="size-8 text-primary" />
        <h2 className="text-lg font-semibold">Use o Wi-Fi se puder</h2>
        <p className="text-sm text-muted-foreground">
          Este pacote tem {formatBytes(step.file.size)} e você parece estar nos
          dados móveis. Se a conexão cair, o envio continua de onde parou.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => setStep({ kind: "pick" })}
          >
            Voltar
          </Button>
          <Button className="h-11 px-6" onClick={() => startZip(step.file)}>
            Enviar mesmo assim
          </Button>
        </div>
      </Card>
    );

  if (step.kind === "uploading") {
    const p = step.progress;
    const value = p && p.total > 0 ? (p.sent / p.total) * 100 : 0;
    return (
      <Card>
        <div className="flex items-center gap-3">
          <Loader2Icon className="size-6 animate-spin text-primary" />
          <div className="min-w-0">
            <h2 className="font-semibold">
              {p?.phase === "finishing"
                ? "Finalizando…"
                : p
                  ? `${p.sent.toLocaleString("pt-BR")} de ${p.total.toLocaleString("pt-BR")} enviadas`
                  : "Começando…"}
            </h2>
            <p className="truncate text-sm text-muted-foreground">
              {p?.current[0] ?? "Mantenha esta aba aberta."}
            </p>
          </div>
        </div>
        <Progress value={value} aria-label="Envio" />
        <p className="text-sm text-muted-foreground">
          Mantenha esta aba aberta até terminar.
          {p &&
            p.duplicates > 0 &&
            ` ${p.duplicates} já estavam na biblioteca.`}
          {p && p.failed.length > 0 && ` ${p.failed.length} com erro.`}
          {p && p.bytesSaved > 0 && ` Economia: ${formatBytes(p.bytesSaved)}.`}
        </p>
        <Button
          variant="outline"
          className="h-11 self-start"
          onClick={() => abort.current?.abort()}
        >
          Cancelar
        </Button>
      </Card>
    );
  }

  if (step.kind === "zip") {
    const p = step.progress;
    return (
      <Card>
        <h2 className="font-semibold">
          {p
            ? `${formatBytes(p.bytesSent)} de ${formatBytes(p.bytesTotal)}`
            : "Começando…"}
          {p?.resumed && " · continuando de onde parou"}
        </h2>
        <Progress
          value={p && p.bytesTotal > 0 ? (p.bytesSent / p.bytesTotal) * 100 : 0}
          aria-label="Envio do pacote"
        />
        <p className="text-sm text-muted-foreground">
          Mantenha esta tela aberta. Depois de enviado, o servidor abre o pacote
          e prepara as capas sozinho.
        </p>
        <Button
          variant="outline"
          className="h-11 self-start"
          onClick={() => {
            if (step.paused) zip.current?.resume();
            else zip.current?.pause();
            setStep({ ...step, paused: !step.paused });
          }}
        >
          {step.paused ? (
            <>
              <PlayIcon /> Continuar
            </>
          ) : (
            <>
              <PauseIcon /> Pausar
            </>
          )}
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {step.kind === "error" && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {step.message}
        </p>
      )}
      <label
        htmlFor="upload-files"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void pick([...e.dataTransfer.files]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-accent/30 px-6 py-10 text-center transition-colors",
          dragging && "border-primary bg-accent",
        )}
      >
        <div className="flex gap-2 text-primary">
          <FolderArchiveIcon className="size-8" />
          <ImagesIcon className="size-8" />
        </div>
        <span className="font-semibold">
          Toque para escolher ou arraste aqui
        </span>
        <span className="text-sm text-muted-foreground">
          Um .zip com as capas ou várias imagens da galeria
        </span>
        <input
          id="upload-files"
          type="file"
          multiple
          accept=".zip,application/zip,image/png,image/jpeg,image/webp,application/pdf"
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            void pick(files);
          }}
        />
      </label>

      {usage === "cover" && (
        <ThemePicker
          themes={themes}
          selected={themeIds}
          onToggle={(id, on) =>
            setThemeIds((s) => {
              const n = new Set(s);
              if (on) n.add(id);
              else n.delete(id);
              return n;
            })
          }
        />
      )}
    </div>
  );
}

/** Temas em que as capas enviadas entram. "Novo tema" cria o tema na hora, antes do envio, já marcado. */
function ThemePicker({
  themes: initial,
  selected,
  onToggle,
}: {
  themes: { id: string; name: string }[];
  selected: Set<string>;
  onToggle: (id: string, on: boolean) => void;
}) {
  const [themes, setThemes] = useState(initial);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function create() {
    const n = name.trim();
    if (!n) {
      setError("Dê um nome ao tema.");
      return;
    }
    if (themes.some((t) => t.name.toLowerCase() === n.toLowerCase())) {
      setError("Já existe um tema com esse nome.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await saveTheme({ themeId: null, name: n, artIds: [] });
      if (!r.ok || !r.themeId) {
        setError(r.ok ? "Não conseguimos criar o tema." : r.message);
        return;
      }
      const id = r.themeId;
      setThemes((ts) => [...ts, { id, name: n }]);
      onToggle(id, true);
      setName("");
      setCreating(false);
      toast.success(`Tema “${n}” criado`);
    });
  }

  return (
    <fieldset className="space-y-2 rounded-2xl border bg-card p-4">
      <legend className="px-1 text-sm font-semibold">
        Colocar em temas (opcional)
      </legend>
      <div className="flex flex-wrap gap-2">
        {themes.map((t) => (
          <label
            key={t.id}
            htmlFor={`upload-theme-${t.id}`}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm"
          >
            <Checkbox
              id={`upload-theme-${t.id}`}
              checked={selected.has(t.id)}
              onCheckedChange={(c) => onToggle(t.id, c === true)}
            />
            {t.name}
          </label>
        ))}
        {!creating && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-primary/50 px-3 text-sm font-medium text-primary hover:bg-primary/5"
          >
            <PlusIcon className="size-4" /> Novo tema
          </button>
        )}
      </div>
      {creating && (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <Input
            autoFocus
            value={name}
            maxLength={40}
            placeholder="Nome do tema. Ex.: Ursinhos"
            aria-label="Nome do novo tema"
            aria-invalid={error ? true : undefined}
            onChange={(e) => setName(e.target.value)}
            className="h-11 flex-1"
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 sm:flex-none"
              onClick={() => {
                setCreating(false);
                setName("");
                setError(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="h-11 flex-1 sm:flex-none"
              disabled={pending}
            >
              {pending ? "Criando…" : "Criar tema"}
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {themes.length === 0 && !creating && (
        <p className="text-sm text-muted-foreground">
          Crie um tema agora e as capas deste envio já entram nele.
        </p>
      )}
    </fieldset>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      {children}
    </div>
  );
}
