"use client";

import type { ImportReport } from "@capaki/db/art-dpi";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CircleSlashIcon,
  Loader2Icon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { BatchStatusResponse } from "@/lib/upload/schemas";

export function ImportProgress({ initial }: { initial: BatchStatusResponse }) {
  const [batch, setBatch] = useState(initial);
  const finished = batch.status === "done" || batch.status === "failed";

  useEffect(() => {
    if (finished) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/uploads/batches/${batch.id}`, {
        cache: "no-store",
      });
      if (res.ok) setBatch((await res.json()) as BatchStatusResponse);
    }, 2000);
    return () => clearInterval(t);
  }, [batch.id, finished]);

  const back = batch.usage === "back";
  const libraryHref = back ? "/painel/capas?aba=contracapas" : "/painel/capas";

  if (batch.status === "failed") {
    const message =
      (batch.report as { error?: string } | null)?.error ??
      "Não conseguimos processar este envio.";
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
        <XCircleIcon className="mx-auto size-10 text-destructive" />
        <h2 className="text-lg font-semibold">O envio não deu certo</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
        <Link
          href="/painel/capas/enviar"
          className={buttonVariants({ className: "h-11 px-6" })}
        >
          Enviar de novo
        </Link>
      </div>
    );
  }

  if (!finished) {
    const done = batch.processed + batch.failed;
    const value = batch.total > 0 ? (done / batch.total) * 100 : 0;
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border bg-card p-6">
        <div className="flex items-center gap-3">
          <Loader2Icon className="size-6 animate-spin text-primary" />
          <div>
            <h2 className="font-semibold">Preparando suas capas</h2>
            <p className="text-sm text-muted-foreground">
              {batch.total > 0
                ? `${done.toLocaleString("pt-BR")} de ${batch.total.toLocaleString("pt-BR")} prontas`
                : batch.source === "server_zip"
                  ? "Abrindo o pacote…"
                  : "Recebendo os arquivos…"}
            </p>
          </div>
        </div>
        <Progress value={value} aria-label="Progresso" />
        <p className="text-sm text-muted-foreground">
          Pode fechar esta tela: o servidor continua sozinho e as capas aparecem
          na biblioteca conforme ficam prontas.
        </p>
      </div>
    );
  }

  const report = batch.report as ImportReport;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-2xl border bg-card p-6 text-center">
        <CheckCircle2Icon className="mx-auto size-10 text-emerald-600" />
        <h2 className="mt-2 text-xl font-semibold">
          {report.ready === 1
            ? "1 capa pronta"
            : `${report.ready.toLocaleString("pt-BR")} ${back ? "contracapas prontas" : "capas prontas"}`}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {back
            ? "Já podem ser escolhidas no grupo “Contracapa” dos produtos."
            : "Já viraram modelos prontos nos seus produtos."}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
          <Stat label="Prontas" value={report.ready} />
          <Stat
            label="DPI baixo"
            value={report.lowDpi.length}
            warn={report.lowDpi.length > 0}
          />
          <Stat
            label="Com problema"
            value={report.failed.length + report.skipped.length}
            warn={report.failed.length > 0}
          />
        </div>
        <Link
          href={libraryHref}
          className={buttonVariants({
            className: "mt-5 h-11 w-full px-6 sm:w-auto",
          })}
        >
          Ver biblioteca
        </Link>
      </div>

      {report.lowDpiBySize.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangleIcon className="size-5" /> Resolução baixa em alguns
            tamanhos
          </h3>
          <p className="text-sm text-amber-900/80">
            Abaixo de 200 DPI a impressão pode sair borrada. A capa continua
            disponível; a cliente vê um aviso. Se tiver o arquivo em maior
            resolução, envie de novo.
          </p>
          <ul className="flex flex-wrap gap-2">
            {report.lowDpiBySize.map((s) => (
              <li
                key={s.sizeId}
                className="rounded-full bg-white px-3 py-1 text-sm"
              >
                {s.name}: <strong>{s.count}</strong>
              </li>
            ))}
          </ul>
          <ul className="divide-y divide-amber-200 rounded-xl bg-white">
            {report.lowDpi.map((a) => (
              <li key={a.artId} className="p-3 text-sm">
                <Link
                  href={`/painel/capas/${a.artId}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {a.fileName}
                </Link>
                <p className="text-muted-foreground">
                  {a.sizes.map((s) => `${s.name}: ${s.dpi} DPI`).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.quality && report.quality.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangleIcon className="size-5" /> Arquivos que já vieram com
            perda de qualidade
          </h3>
          <p className="text-sm text-amber-900/80">
            As capas entraram e nada se perdeu ao guardar, mas o arquivo enviado
            já tinha perda (ou precisou ser convertido). Se tiver o original,
            envie de novo.
          </p>
          <ul className="divide-y divide-amber-200 rounded-xl bg-white">
            {report.quality.map((a) => (
              <li key={a.artId} className="p-3 text-sm">
                <Link
                  href={`/painel/capas/${a.artId}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {a.fileName}
                </Link>
                {a.notes.map((n) => (
                  <p key={n} className="text-muted-foreground">
                    {n}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(report.failed.length > 0 || report.skipped.length > 0) && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <CircleSlashIcon className="size-5 text-muted-foreground" /> Não
            entraram
          </h3>
          <ul className="divide-y text-sm">
            {report.failed.map((f) => (
              <li key={f.artId} className="py-2">
                <span className="font-medium">{f.fileName}</span>
                <p className="text-destructive">{f.error}</p>
              </li>
            ))}
            {report.skipped.map((s) => (
              <li key={`skipped-${s.fileName}`} className="py-2">
                <span className="font-medium">{s.fileName}</span>
                <p className="text-muted-foreground">{s.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  warn,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <div
      className={
        warn ? "rounded-xl bg-amber-50 p-2" : "rounded-xl bg-muted p-2"
      }
    >
      <div className="text-lg font-semibold">
        {value.toLocaleString("pt-BR")}
      </div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
