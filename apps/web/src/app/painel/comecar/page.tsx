// Primeiro uso guiado (spec §6.2): 6 etapas que podem ser puladas. ?passo=N escolhe a etapa.
import { schema, withStore } from "@capaki/db";
import { formatMm } from "@capaki/print-engine";
import { cn } from "cn";
import {
  ArrowLeftIcon,
  CheckIcon,
  DownloadIcon,
  ImagesIcon,
  PartyPopperIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { getSellerSession } from "@/lib/auth/session";
import { APP_URL } from "@/lib/brand";
import {
  EMPTY_ONBOARDING,
  ONBOARDING_STEPS,
  onboardingDoneCount,
  resolveStep,
} from "@/lib/panel/onboarding";
import { suggestedGroups } from "@/lib/panel/option-suggestions";
import { COVER_TYPE_OPTIONS } from "@/lib/panel/size-spec";
import {
  getOnboardingState,
  imageUrl,
  signupWhatsapp,
} from "@/lib/panel/store-data";
import { OptionsSuggestionsForm } from "./_steps/options-step";
import { FirstProductForm } from "./_steps/product-step";
import { MarkDoneButton, PublishStep } from "./_steps/simple-steps";
import { CreateStoreForm, StoreImagesForm } from "./_steps/store-step";
import { asc, eq } from "drizzle-orm";

export const metadata: Metadata = { title: "Primeiros passos" };

const host = `${APP_URL.replace(/^https?:\/\//, "")}/`;

function Stepper({
  current,
  done,
}: {
  current: number;
  done: Record<string, boolean>;
}) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Etapas">
      {ONBOARDING_STEPS.map((step) => {
        const isDone = done[step.key];
        const isCurrent = step.number === current;
        return (
          <li key={step.key} className="flex-1">
            <Link
              href={`/painel/comecar?passo=${step.number}`}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`Etapa ${step.number}: ${step.title}${isDone ? " (feita)" : ""}`}
              className={cn(
                "block h-2 rounded-full bg-muted-foreground/15 transition",
                isDone && "bg-primary/50",
                isCurrent && "bg-primary ring-2 ring-primary/25",
              )}
            />
          </li>
        );
      })}
    </ol>
  );
}

function StepShell({
  number,
  title,
  description,
  children,
  skipHref,
}: {
  number: number;
  title: string;
  description: string;
  children: React.ReactNode;
  skipHref?: string;
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-7">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">
        Etapa {number} de {ONBOARDING_STEPS.length}
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{description}</p>
      {children}
      {skipHref ? (
        <div className="mt-4 text-center">
          <Link
            href={skipHref}
            className="inline-flex h-11 items-center px-4 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Pular por enquanto
          </Link>
        </div>
      ) : null}
    </section>
  );
}

export default async function OnboardingPage({
  searchParams,
}: PageProps<"/painel/comecar">) {
  const session = await getSellerSession();
  if (!session) redirect("/entrar");
  const { passo } = await searchParams;
  const store = session.store;

  // Sem loja: a etapa 1 é obrigatória.
  if (!store) {
    return (
      <div className="grid gap-5">
        <div>
          <p className="text-sm text-muted-foreground">
            Olá, {session.name.split(" ")[0]}! 👋
          </p>
          <p className="text-lg font-semibold">
            Vamos deixar sua loja pronta em poucos minutos.
          </p>
        </div>
        <Stepper current={1} done={{ ...EMPTY_ONBOARDING }} />
        <StepShell
          number={1}
          title="Sua loja"
          description="Escolha o nome e o link que você vai mandar para as clientes."
        >
          <CreateStoreForm
            host={host}
            defaultWhatsapp={await signupWhatsapp(session.userId)}
          />
        </StepShell>
      </div>
    );
  }

  const state = await getOnboardingState(store);
  const step = resolveStep(passo, state);
  const next = (n: number) => `/painel/comecar?passo=${n}`;
  const info = ONBOARDING_STEPS[step - 1] ?? ONBOARDING_STEPS[0];
  if (!info) return null;
  const done = onboardingDoneCount(state);

  const firstProduct = await withStore(store.id, async (tx) => {
    const [product] = await tx
      .select()
      .from(schema.products)
      .orderBy(asc(schema.products.position), asc(schema.products.createdAt))
      .limit(1);
    if (!product) return null;
    const sizes = await tx
      .select()
      .from(schema.productSizes)
      .where(eq(schema.productSizes.productId, product.id))
      .orderBy(asc(schema.productSizes.position));
    const groups = await tx
      .select({ id: schema.optionGroups.id, name: schema.optionGroups.name })
      .from(schema.optionGroups)
      .where(eq(schema.optionGroups.productId, product.id));
    const size = sizes.find((s) => s.isDefault) ?? sizes[0] ?? null;
    return { product, size, groups };
  });

  let body: React.ReactNode;
  let skipHref: string | undefined = step < 6 ? next(step + 1) : undefined;

  switch (step) {
    case 1:
      body = (
        <div className="grid gap-6">
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
            <CheckIcon className="size-5 shrink-0" />
            <p>
              <strong>{store.name}</strong> criada em{" "}
              <span className="font-mono">
                {host}
                {store.slug}
              </span>
              . Agora coloque sua foto e um banner (opcional).
            </p>
          </div>
          <StoreImagesForm
            avatarUrl={await imageUrl(store.avatarKey)}
            bannerUrl={await imageUrl(store.bannerKey)}
            continueHref={next(2)}
          />
        </div>
      );
      skipHref = undefined;
      break;
    case 2:
      body = firstProduct ? (
        <AlreadyDone
          text={`Você já criou “${firstProduct.product.name}”.`}
          next={next(3)}
          extra={
            <Link
              href="/painel/produtos/novo"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Criar outro produto
            </Link>
          }
        />
      ) : (
        <FirstProductForm />
      );
      if (firstProduct) skipHref = undefined;
      break;
    case 3:
      if (!firstProduct) {
        body = (
          <AlreadyDone
            text="Crie o primeiro produto antes de configurar as opções."
            next={next(2)}
            cta="Criar produto"
            muted
          />
        );
      } else if (firstProduct.groups.length > 0) {
        body = (
          <AlreadyDone
            text={`“${firstProduct.product.name}” já tem opções: ${firstProduct.groups.map((g) => g.name).join(", ")}.`}
            next={next(4)}
            extra={
              <Link
                href={`/painel/produtos/${firstProduct.product.id}`}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Editar opções
              </Link>
            }
          />
        );
        skipHref = undefined;
      } else {
        body = (
          <OptionsSuggestionsForm
            productId={firstProduct.product.id}
            productName={firstProduct.product.name}
            suggestions={suggestedGroups(firstProduct.product.kind)}
          />
        );
      }
      break;
    case 4:
      body = (
        <div className="grid gap-4">
          <div className="flex gap-3 rounded-2xl border bg-muted/30 p-4 text-sm">
            <ImagesIcon className="size-5 shrink-0 text-primary" />
            <p>
              Suba as artes de capa (sem texto) e organize em temas, como
              “Ursinhos” ou “Flores”. Dá para enviar várias de uma vez, até um
              arquivo .zip.
            </p>
          </div>
          <Link
            href="/painel/capas"
            className={cn(
              buttonVariants(),
              "h-12 rounded-xl text-base font-semibold",
            )}
          >
            <ImagesIcon />
            Ir para Capas
          </Link>
          <MarkDoneButton
            step="coversDone"
            next={next(5)}
            label="Já subi minhas capas"
            variant="outline"
          />
        </div>
      );
      break;
    case 5:
      body =
        firstProduct?.size ? (
          <div className="grid gap-4">
            <ol className="grid gap-2 text-sm">
              {[
                "Baixe a folha de teste e imprima na impressora que você usa.",
                "Na janela de impressão, escolha tamanho real (100%) e desligue “Ajustar à página”.",
                "Meça a régua com uma régua de verdade: ela deve ter exatamente 100 mm.",
                `Confira o retângulo do corte: ${formatMm(firstProduct.size.printSpec.trimWidth)} × ${formatMm(firstProduct.size.printSpec.trimHeight)} mm (${COVER_TYPE_OPTIONS[firstProduct.size.printSpec.coverType].label.toLowerCase()}).`,
              ].map((text, i) => (
                <li key={text} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{text}</span>
                </li>
              ))}
            </ol>
            <a
              href={`/painel/produtos/${firstProduct.product.id}/tamanhos/${firstProduct.size.id}/folha-de-teste`}
              className={cn(
                buttonVariants(),
                "h-12 rounded-xl text-base font-semibold",
              )}
              target="_blank"
              rel="noreferrer"
            >
              <DownloadIcon />
              Baixar folha de teste ({firstProduct.size.label})
            </a>
            <p className="text-xs text-muted-foreground">
              Se a régua sair menor ou maior, a impressora está ajustando o
              tamanho: revise a configuração antes de imprimir pedidos.
            </p>
            <MarkDoneButton
              step="testSheetDone"
              next={next(6)}
              label="Imprimi e as medidas bateram"
              variant="outline"
            />
          </div>
        ) : (
          <AlreadyDone
            text="A folha de teste usa as medidas de um produto. Crie o primeiro produto antes."
            next={next(2)}
            cta="Criar produto"
            muted
          />
        );
      break;
    default:
      body = (
        <div className="grid grid-cols-1 gap-5">
          {done >= 5 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-primary/10 p-4 text-sm">
              <PartyPopperIcon className="size-6 shrink-0 text-primary" />
              <p>
                Tudo pronto! Mande o link para as clientes e espere os pedidos
                chegarem.
              </p>
            </div>
          ) : null}
          <PublishStep storeName={store.name} url={`${APP_URL}/${store.slug}`} />
        </div>
      );
  }

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-1 gap-5">
      <div className="flex items-center justify-between gap-3">
        {step > 1 ? (
          <Link
            href={next(step - 1)}
            className="inline-flex h-10 items-center gap-1 rounded-xl pr-3 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeftIcon className="size-4" />
            Voltar
          </Link>
        ) : (
          <span />
        )}
        <span className="text-sm font-medium text-muted-foreground">
          Sua loja está {done}/{ONBOARDING_STEPS.length} pronta
        </span>
      </div>
      <Stepper current={step} done={{ ...state }} />
      <StepShell
        number={step}
        title={info.title}
        description={info.description}
        skipHref={skipHref}
      >
        {body}
      </StepShell>
    </div>
  );
}

function AlreadyDone({
  text,
  next,
  cta = "Continuar",
  extra,
  muted = false,
}: {
  text: string;
  next: string;
  cta?: string;
  extra?: React.ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="grid gap-4">
      <div
        className={cn(
          "flex items-center gap-3 rounded-2xl p-3 text-sm",
          muted ? "bg-muted/50" : "bg-emerald-50 text-emerald-900",
        )}
      >
        {muted ? null : <CheckIcon className="size-5 shrink-0" />}
        <p>{text}</p>
      </div>
      <Link
        href={next}
        className={cn(buttonVariants(), "h-12 rounded-xl text-base font-semibold")}
      >
        {cta}
      </Link>
      {extra ? <div className="text-center">{extra}</div> : null}
    </div>
  );
}
