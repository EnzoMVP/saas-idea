// Minha loja: nome, WhatsApp, mensagem do "Chamar no WhatsApp", foto, banner e link (troca 1x a cada 30 dias). Mostra como a loja aparece.
import {
  ExternalLinkIcon,
  GraduationCapIcon,
  TypeIcon,
  UserCogIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShareActions } from "@/components/panel/share-actions";
import { requireSeller } from "@/lib/auth/session";
import { APP_URL } from "@/lib/brand";
import { initials } from "@/lib/panel/initials";
import { nextSlugChangeAt } from "@/lib/panel/slug";
import { imageUrl } from "@/lib/panel/store-data";
import { StoreImagesForm } from "../comecar/_steps/store-step";
import { restartTourAction } from "../tour-actions";
import { ContactMessageForm } from "./contact-message-form";
import { ProfileForm, SlugForm } from "./store-settings";

export const metadata: Metadata = { title: "Minha loja" };

const host = `${APP_URL.replace(/^https?:\/\//, "")}/`;

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? (
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function StoreSettingsPage() {
  const { store } = await requireSeller();
  const [avatarUrl, bannerUrl] = await Promise.all([
    imageUrl(store.avatarKey),
    imageUrl(store.bannerKey),
  ]);
  const publicUrl = `${APP_URL}/${store.slug}`;
  const nextChange = nextSlugChangeAt(store.slugChangedAt);

  return (
    <div className="grid grid-cols-1 gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Minha loja</h1>
        <p className="text-sm text-muted-foreground">
          Como as clientes veem sua loja e como falam com você.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="grid grid-cols-1 gap-5">
          <Card title="Dados da loja">
            <ProfileForm name={store.name} whatsapp={store.whatsapp} />
          </Card>
          <Card
            title="Mensagem do WhatsApp"
            description="O texto que já vem escrito quando você toca em “Chamar no WhatsApp” num pedido."
          >
            <ContactMessageForm
              template={store.customerContactTemplate}
              storeName={store.name}
              exampleTrackingUrl={`${APP_URL}/pedido/exemplo`}
            />
          </Card>
          <Card
            title="Foto e banner"
            description="Aparecem no topo da sua loja. Use imagens claras e bonitas."
          >
            <div data-tour="store-images">
              <StoreImagesForm avatarUrl={avatarUrl} bannerUrl={bannerUrl} />
            </div>
          </Card>
          <Card title="Link da loja">
            <SlugForm
              currentSlug={store.slug}
              host={host}
              nextChangeAt={nextChange?.toISOString() ?? null}
            />
          </Card>
        </div>

        <aside className="grid grid-cols-1 gap-5 lg:sticky lg:top-8">
          <Card title="Prévia">
            <div className="overflow-hidden rounded-2xl ring-1 ring-foreground/10">
              <div className="aspect-[3/1] bg-gradient-to-br from-primary/25 to-amber-100">
                {bannerUrl ? (
                  // biome-ignore lint/performance/noImgElement: URL assinada temporária
                  <img
                    src={bannerUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : null}
              </div>
              <div className="-mt-8 flex flex-col items-center px-4 pb-4 text-center">
                <span className="flex size-16 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-primary/15 text-lg font-bold text-primary">
                  {avatarUrl ? (
                    // biome-ignore lint/performance/noImgElement: URL assinada temporária
                    <img
                      src={avatarUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    initials(store.name)
                  )}
                </span>
                <p className="mt-2 font-semibold">{store.name}</p>
                <p className="text-xs text-muted-foreground">
                  Monte sua capa personalizada
                </p>
              </div>
            </div>
            <a
              href={`/${store.slug}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex h-10 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <ExternalLinkIcon className="size-4" />
              Abrir minha loja
            </a>
          </Card>
          <Card title="Divulgar">
            <ShareActions storeName={store.name} url={publicUrl} />
          </Card>
          <Card
            title="Fontes"
            description="A plataforma já traz as fontes mais usadas. Adicione as suas ou esconda as que não combinam com a loja."
          >
            <Link
              href="/painel/loja/fontes"
              className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <TypeIcon className="size-4" />
              Ver e adicionar fontes
            </Link>
          </Card>
          <Card
            title="Conta e dados"
            description="Exportar pedidos em planilha, apagar dados de clientes e encerrar a conta."
          >
            <Link
              href="/painel/conta"
              className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <UserCogIcon className="size-4" />
              Abrir conta e dados
            </Link>
          </Card>
          <Card
            title="Ajuda"
            description="Reveja o passo a passo do painel quando quiser. Dá para sair a qualquer momento."
          >
            <form action={restartTourAction}>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
                data-testid="tour-restart"
              >
                <GraduationCapIcon className="size-4" />
                Rever tutorial
              </button>
            </form>
          </Card>
        </aside>
      </div>
    </div>
  );
}
