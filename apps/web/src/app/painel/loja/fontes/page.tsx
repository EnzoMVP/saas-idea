import type { Metadata } from "next";
import { requireSeller } from "@/lib/auth/session";
import { listFontsForPanel, type PanelFont } from "@/lib/fonts/server";
import {
  FontSample,
  GoogleFontForm,
  PlatformFontToggle,
  RemoveFontButton,
  UploadFontForm,
} from "./font-controls";

export const metadata: Metadata = { title: "Fontes" };

const CATEGORY_LABELS: Record<string, string> = {
  manuscritas: "Manuscritas",
  delicadas: "Delicadas",
  divertidas: "Divertidas",
  elegantes: "Elegantes",
  modernas: "Modernas",
};

function groupByCategory(fonts: PanelFont[]): [string, PanelFont[]][] {
  const groups = new Map<string, PanelFont[]>();
  for (const f of fonts) {
    const key = f.option.category ?? "outras";
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.entries()];
}

export default async function FontsPage() {
  const { store } = await requireSeller();
  const { platform, own } = await listFontsForPanel(store.id);
  const visibleCount = platform.filter((f) => !f.hidden).length + own.length;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Fontes</h1>
        <p className="text-sm text-muted-foreground">
          {visibleCount} fontes aparecem para suas clientes. Oculte as que não
          combinam com a sua loja ou adicione as suas.
        </p>
      </header>

      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
        <h2 className="font-semibold">Suas fontes</h2>
        {own.length > 0 ? (
          <ul className="flex flex-col divide-y" data-testid="own-fonts">
            {own.map((f) => (
              <li key={f.rowId} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <FontSample font={f.option} />
                  <span className="text-xs text-muted-foreground">
                    {f.option.family} ·{" "}
                    {f.source === "google" ? "Google Fonts" : "arquivo enviado"}
                  </span>
                </div>
                <RemoveFontButton rowId={f.rowId} family={f.option.family} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Você ainda não adicionou fontes próprias.
          </p>
        )}
        <div className="grid gap-6 md:grid-cols-2">
          <GoogleFontForm />
          <UploadFontForm />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-semibold">Fontes da plataforma</h2>
          <p className="text-sm text-muted-foreground">
            Todas têm acentos e cedilha e são livres para uso comercial.
          </p>
        </div>
        {groupByCategory(platform).map(([category, fonts]) => (
          <div key={category} className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {CATEGORY_LABELS[category] ?? category}
            </h3>
            <ul className="flex flex-col divide-y">
              {fonts.map((f) => (
                <li
                  key={f.rowId}
                  className="flex items-center gap-3 py-2"
                  data-hidden={f.hidden || undefined}
                >
                  <div
                    className={
                      f.hidden ? "min-w-0 flex-1 opacity-45" : "min-w-0 flex-1"
                    }
                  >
                    <FontSample font={f.option} />
                    <span className="text-xs text-muted-foreground">
                      {f.option.family}
                    </span>
                  </div>
                  <PlatformFontToggle
                    rowId={f.rowId}
                    hidden={f.hidden}
                    family={f.option.family}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
