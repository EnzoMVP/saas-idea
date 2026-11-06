import { schema, withStore } from "@capaki/db";
import { listDpiSizes } from "@capaki/db/catalog";
import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { UploadWizard } from "@/components/cover-library/upload-wizard";
import { requireSeller } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Enviar capas" };

export default async function UploadPage(
  props: PageProps<"/painel/capas/enviar">,
) {
  const { tipo } = await props.searchParams;
  const usage = tipo === "contracapa" ? "back" : "cover";
  const { store } = await requireSeller();
  const { sizes, themes } = await withStore(store.id, async (tx) => ({
    sizes: await listDpiSizes(tx, store.id),
    themes: await tx
      .select({ id: schema.themes.id, name: schema.themes.name })
      .from(schema.themes)
      .orderBy(asc(schema.themes.position), asc(schema.themes.name)),
  }));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <Link
        href={
          usage === "back" ? "/painel/capas?aba=contracapas" : "/painel/capas"
        }
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Biblioteca
      </Link>
      <header>
        <h1 className="text-2xl font-semibold">
          {usage === "back" ? "Enviar contracapas" : "Enviar capas"}
        </h1>
        <p className="text-sm text-muted-foreground">
          PNG, JPG ou PDF, soltos ou num .zip (pode ter pastas).
        </p>
      </header>
      <div data-tour="covers-upload-area">
        <UploadWizard usage={usage} sizes={sizes} themes={themes} />
      </div>
    </div>
  );
}
