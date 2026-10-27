import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ImportProgress } from "@/components/cover-library/import-progress";
import { requireSeller } from "@/lib/auth/session";
import { getImport } from "@/lib/catalog/library";

export const metadata: Metadata = { title: "Envio de capas" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ImportPage(
  props: PageProps<"/painel/capas/importacoes/[id]">,
) {
  const { id } = await props.params;
  if (!UUID.test(id)) notFound();
  const { store } = await requireSeller();
  const batch = await getImport(store.id, id);
  if (!batch) notFound();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <Link
        href="/painel/capas"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Biblioteca
      </Link>
      <ImportProgress
        initial={{
          id: batch.id,
          source: batch.source,
          usage: batch.usage,
          status: batch.status,
          total: batch.total,
          processed: batch.processed,
          failed: batch.failed,
          report: batch.report,
        }}
      />
    </div>
  );
}
