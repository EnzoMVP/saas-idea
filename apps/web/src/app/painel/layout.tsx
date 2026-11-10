// Casca do painel da vendedora: barra lateral no computador; barra superior + abas inferiores no celular.
import { accountDeletionDueAt } from "@capaki/domain";
import { CoinsIcon, TriangleAlertIcon } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/panel/brand-mark";
import { OnboardingBanner } from "@/components/panel/onboarding-banner";
import { HelpMenu } from "@/components/panel/shell/help-menu";
import { BottomTabs, SidebarNav } from "@/components/panel/shell/nav";
import { UserMenu } from "@/components/panel/shell/user-menu";
import { PanelTour } from "@/components/panel/tour/panel-tour";
import { HomeScreenSync } from "@/components/pwa/home-screen";
import { getSellerSession } from "@/lib/auth/session";
import { BRAND_NAME } from "@/lib/brand";
import {
  firstPendingStep,
  isOnboardingComplete,
  onboardingDoneCount,
} from "@/lib/panel/onboarding";
import {
  availableCredits,
  getOnboardingState,
  imageUrl,
  orderCounts,
} from "@/lib/panel/store-data";
import { isTourActive, parseTourState } from "@/lib/panel/tour";
import { getTourStatus } from "@/lib/panel/tour-server";
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/pwa/install-script";
import { storeIconUrl, storeManifestUrl } from "@/lib/pwa/store-app";

const BASE_METADATA: Metadata = {
  title: { default: "Painel", template: `%s · Painel · ${BRAND_NAME}` },
  robots: { index: false, follow: false },
};

// Na tela inicial do celular, o painel vira o app da loja: nome e foto dela (§6.1).
export async function generateMetadata(): Promise<Metadata> {
  const store = (await getSellerSession())?.store;
  if (!store) return BASE_METADATA;
  return {
    ...BASE_METADATA,
    manifest: storeManifestUrl(store),
    appleWebApp: {
      capable: true,
      title: store.name,
      statusBarStyle: "default",
    },
    icons: { apple: [{ url: storeIconUrl(store, 180), sizes: "180x180" }] },
  };
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  viewportFit: "cover",
};

function CreditsChip({ available }: { available: number }) {
  return (
    <Link
      href="/painel/creditos"
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
      aria-label={`${available} créditos disponíveis`}
    >
      <CoinsIcon className="size-4 text-amber-600" />
      {available}
      <span className="font-normal text-amber-800/80">
        {available === 1 ? "crédito" : "créditos"}
      </span>
    </Link>
  );
}

export default async function PanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSellerSession();
  if (!session) redirect("/entrar");

  // Ainda sem loja: só o primeiro uso (/painel/comecar), sem navegação.
  if (!session.store) {
    return (
      <div className="flex min-h-dvh flex-1 flex-col bg-muted/40">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur">
          <BrandMark />
          <UserMenu
            storeName={session.name}
            storeSlug={null}
            email={session.email}
            avatarUrl={null}
            compact
          />
        </header>
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
          {children}
        </main>
      </div>
    );
  }

  const store = session.store;
  // Tutorial guiado (§6.2.1): só lojas criadas com ele e enquanto não concluído; loja encerrada não tem.
  const tourOn = isTourActive(parseTourState(store.tour)) && !store.closedAt;
  const [onboarding, avatarUrl, counts, tour] = await Promise.all([
    getOnboardingState(store),
    imageUrl(store.avatarKey),
    orderCounts(store.id, ["awaiting_approval"]),
    tourOn ? getTourStatus(store.id) : null,
  ]);
  const credits = availableCredits(store);
  const badges = { "/painel/pedidos": counts.awaiting_approval ?? 0 };
  const showBanner = !isOnboardingComplete(onboarding) && !tour;

  return (
    <div className="flex min-h-dvh flex-1 bg-muted/40">
      {/* Computador: barra lateral */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-background px-3 py-4 md:flex">
        <Link href="/painel" className="mb-6 px-2">
          <BrandMark />
        </Link>
        <SidebarNav badges={badges} />
        <div className="mt-auto grid gap-3">
          <HelpMenu />
          <CreditsChip available={credits} />
          <UserMenu
            storeName={store.name}
            storeSlug={store.slug}
            email={session.email}
            avatarUrl={avatarUrl}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Celular: barra superior */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-backdrop-filter:bg-background/85 md:hidden">
          <UserMenu
            storeName={store.name}
            storeSlug={store.slug}
            email={session.email}
            avatarUrl={avatarUrl}
            compact
          />
          <p className="min-w-0 flex-1 truncate text-base font-semibold">
            {store.name}
          </p>
          <CreditsChip available={credits} />
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-8 md:pb-12">
          {store.status === "suspended" ? (
            <div className="mb-4 flex gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <TriangleAlertIcon className="size-5 shrink-0" />
              <p>
                <strong>Sua loja está fora do ar.</strong>{" "}
                {store.suspendedReason ??
                  "Fale com o suporte para entender o motivo."}{" "}
                Nada foi apagado.
              </p>
            </div>
          ) : null}
          {store.closedAt ? (
            <div className="mb-4 flex gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <TriangleAlertIcon className="size-5 shrink-0" />
              <p>
                <strong>Conta encerrada: sua loja está fora do ar.</strong> Tudo
                será apagado em{" "}
                {new Intl.DateTimeFormat("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                }).format(accountDeletionDueAt(store.closedAt))}
                .{" "}
                <Link href="/painel/conta" className="font-semibold underline">
                  Reabrir conta
                </Link>
              </p>
            </div>
          ) : null}
          {showBanner && !store.closedAt ? (
            <div className="mb-4 empty:hidden">
              <OnboardingBanner
                done={onboardingDoneCount(onboarding)}
                nextStep={firstPendingStep(onboarding)}
              />
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <BottomTabs badges={badges} />
      {/* Guarda o convite de instalação do Chrome antes do React (ele pode chegar antes da hidratação). */}
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: script fixo, sem dado de usuária
        dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }}
      />
      <HomeScreenSync added={!!store.homeScreenAt} />
      {tourOn ? (
        <PanelTour
          initial={tour}
          app={{ storeName: store.name, iconUrl: storeIconUrl(store, 192) }}
        />
      ) : null}
    </div>
  );
}
