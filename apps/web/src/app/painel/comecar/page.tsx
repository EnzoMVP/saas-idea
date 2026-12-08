// Primeiro uso guiado (spec §6.2). Sem loja: primeiro o plano pago (§5.4.1). Tutorial de ponta a ponta, etapas que podem ser puladas. ?passo=N escolhe a etapa.
import { schema, withStore } from "@capaki/db";
import {
  normalizeCouponCode,
  storeCreationGate,
  TRIAL_CREDITS,
  TRIAL_DAYS,
} from "@capaki/domain";
import {
  checkCouponForUser,
  claimTrialInvite,
  getUserSubscription,
  listUnclaimedPayments,
  openTrialInviteForUser,
  refreshSubscription,
  winbackOfferForUser,
} from "@capaki/orders";
import { formatMm } from "@capaki/print-engine";
import { cn } from "cn";
import { asc, eq } from "drizzle-orm";
import {
  ArrowLeftIcon,
  CheckIcon,
  DownloadIcon,
  GiftIcon,
  ImagesIcon,
  PackageIcon,
  PartyPopperIcon,
  PencilLineIcon,
  TypeIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { getSellerSession } from "@/lib/auth/session";
import { planPackView } from "@/lib/billing/subscription";
import { APP_URL } from "@/lib/brand";
import {
  chosenPackHref,
  parseChosenPack,
  readChosenPack,
} from "@/lib/credits/chosen-pack";
import { listFontsForPanel } from "@/lib/fonts/server";
import { claimLead } from "@/lib/leads";
import { MATERIAL_SECTIONS } from "@/lib/panel/materials";
import { loadMaterials } from "@/lib/panel/materials-server";
import {
  LAST_STEP,
  ONBOARDING_STEPS,
  onboardingDoneCount,
  onboardingStepNumber,
  resolveStep,
} from "@/lib/panel/onboarding";
import { COVER_TYPE_OPTIONS } from "@/lib/panel/size-spec";
import {
  getOnboardingState,
  imageUrl,
  signupWhatsapp,
} from "@/lib/panel/store-data";
import { readInviteToken } from "@/lib/trial/invite-cookie";
import { MaterialsProductForm } from "../produtos/novo/materials-product-form";
import { Explain, HowItWorks, TextSwapExample } from "./_steps/explain";
import {
  AwaitingPayment,
  ChoosePack,
  PurchaseNotice,
  PurchaseSteps,
} from "./_steps/first-purchase";
import { MarkDoneButton, PublishStep } from "./_steps/simple-steps";
import { CreateStoreForm, StoreImagesForm } from "./_steps/store-step";

export const metadata: Metadata = { title: "Primeiros passos" };

const host = `${APP_URL.replace(/^https?:\/\//, "")}/`;

function Stepper({
  current,
  done,
}: {
  current: number;
  done: Record<string, boolean | undefined>;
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

const linkButton = (variant: "default" | "outline" = "default") =>
  cn(buttonVariants({ variant }), "h-12 rounded-xl text-base font-semibold");

export default async function OnboardingPage({
  searchParams,
}: PageProps<"/painel/comecar">) {
  const session = await getSellerSession();
  if (!session) redirect("/entrar");
  const { passo, pacote } = await searchParams;
  const store = session.store;
  // Veio da landing com um pacote e já tem loja (entrou numa conta antiga): compra pelos créditos.
  const packFromLanding = parseChosenPack(
    Array.isArray(pacote) ? pacote[0] : pacote,
  );
  if (store && packFromLanding) redirect(chosenPackHref(packFromLanding.key));

  // Sem loja: primeiro o plano pago (§5.4.1), depois a etapa 1 (criar a loja).
  if (!store) {
    const sp = await searchParams;
    // Conta criada: o contato deixado antes (§5.4.1) deixa de ser só um contato.
    await claimLead(session.userId, session.email).catch(() => {});
    // Assinatura aguardando a primeira cobrança: confere no Mercado Pago (no máximo a cada 15 s), caso o
    // webhook ainda não tenha chegado.
    let subscription = await getUserSubscription(session.userId);
    if (subscription && subscription.status !== "cancelled") {
      await refreshSubscription(subscription.id).catch((err) =>
        console.error("[assinatura] conferência na tela de espera", err),
      );
      subscription = await getUserSubscription(session.userId);
    }
    const purchases = await listUnclaimedPayments(session.userId);
    const gate = storeCreationGate(purchases);
    // Convite de mês grátis (§5.4.4) aberto neste navegador: liga à conta (uso único) e libera a loja sem pagar.
    const inviteToken = await readInviteToken();
    const inviteClaim = inviteToken
      ? await claimTrialInvite({ userId: session.userId, token: inviteToken })
      : null;
    const invite =
      gate.state === "ready"
        ? null
        : await openTrialInviteForUser(session.userId);
    const result = typeof sp.pagamento === "string" ? sp.pagamento : null;
    const greeting = (
      <div>
        {session.isAdmin ? (
          <Link
            href="/admin"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "mb-4",
            )}
          >
            Ir para o painel de admin
          </Link>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Olá, {session.name.split(" ")[0]}! 👋
        </p>
        <p className="text-lg font-semibold">
          {gate.state === "ready"
            ? "Pagamento aprovado. Agora é a sua loja!"
            : "Vamos montar sua loja juntas, passo a passo."}
        </p>
      </div>
    );

    if (gate.state === "ready")
      return (
        <div className="mx-auto grid max-w-2xl grid-cols-1 gap-5">
          {greeting}
          <PurchaseSteps current={3} />
          <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-7">
            <h1 className="text-2xl font-bold tracking-tight">Sua loja</h1>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              Escolha o nome e o link que você vai mandar para as clientes.
            </p>
            <div className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
              <CheckIcon className="size-5 shrink-0" />
              <p data-testid="credits-waiting">
                <strong>{gate.credits.toLocaleString("pt-BR")} créditos</strong>{" "}
                vão entrar na sua loja assim que você criar
                {gate.bonusCredits > 0
                  ? ` (com ${gate.bonusCredits} de bônus do cupom)`
                  : ""}
                .
              </p>
            </div>
            <CreateStoreForm
              host={host}
              defaultWhatsapp={await signupWhatsapp(session.userId)}
            />
          </section>
          <HowItWorks />
        </div>
      );

    if (invite && (!subscription || subscription.status === "cancelled"))
      return (
        <div className="mx-auto grid max-w-2xl grid-cols-1 gap-5">
          {greeting}
          <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-7">
            <h1 className="text-2xl font-bold tracking-tight">Sua loja</h1>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              Escolha o nome e o link que você vai mandar para as clientes.
            </p>
            <div
              className="mb-6 flex items-center gap-3 rounded-2xl bg-primary/10 p-3 text-sm"
              data-testid="trial-invite"
            >
              <GiftIcon className="size-5 shrink-0 text-primary" />
              <p>
                <strong>Convite de {TRIAL_DAYS} dias grátis</strong>, sem
                cartão. Os {TRIAL_CREDITS} créditos entram quando a loja ficar
                pronta (quando você terminar o passo a passo, com um produto),
                até{" "}
                {invite.expiresAt.toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  timeZone: "America/Sao_Paulo",
                })}
                .
              </p>
            </div>
            <CreateStoreForm
              host={host}
              defaultWhatsapp={await signupWhatsapp(session.userId)}
            />
          </section>
          <HowItWorks />
        </div>
      );

    const processing =
      subscription &&
      (subscription.status === "pending" ||
        subscription.status === "authorized")
        ? subscription
        : null;
    const refused =
      !processing &&
      (gate.state === "failed" ||
        subscription?.cancelReason === "first_charge_failed");
    const chosen = await readChosenPack(sp.pacote);
    // Cupom de criadora (§5.4.2): pelo link (?cupom=) ou devolvido pelo pagamento com o motivo da recusa.
    const couponRaw = typeof sp.cupom === "string" ? sp.cupom.slice(0, 40) : "";
    const couponCheck =
      couponRaw && sp.cupomErro === "1"
        ? await checkCouponForUser(session.userId, couponRaw)
        : null;
    const coupon = {
      code: couponRaw ? normalizeCouponCode(couponRaw) : "",
      error: couponCheck && !couponCheck.ok ? couponCheck.message : null,
    };
    return (
      <div className="mx-auto grid max-w-2xl grid-cols-1 gap-5">
        {greeting}
        <PurchaseSteps current={processing ? 2 : 1} />
        {inviteClaim && !inviteClaim.ok ? (
          <PurchaseNotice tone="error">{inviteClaim.message}</PurchaseNotice>
        ) : null}
        {result === "erro" ? (
          <PurchaseNotice tone="error">
            Não conseguimos abrir o pagamento agora. Tente de novo em instantes.
          </PurchaseNotice>
        ) : refused ? (
          <PurchaseNotice tone="error">
            <strong>O cartão foi recusado.</strong> Nenhum valor foi cobrado.
            Escolha o plano e tente de novo (confira os dados ou use outro
            cartão).
          </PurchaseNotice>
        ) : null}
        {processing ? (
          <AwaitingPayment
            pack={planPackView(processing.packKey)}
            bonusCredits={processing.couponBonusCredits}
          />
        ) : (
          <ChoosePack
            chosenKey={chosen?.key ?? subscription?.packKey ?? null}
            coupon={coupon}
            email={session.email}
            offer={await winbackOfferForUser(session.userId, session.email)}
          />
        )}
        <HowItWorks />
      </div>
    );
  }

  // Convite novo (o anterior venceu) aberto por quem já tem loja: liga à loja e começa se ela já estiver pronta.
  const storeInviteToken = await readInviteToken();
  if (storeInviteToken)
    await claimTrialInvite({ userId: session.userId, token: storeInviteToken });
  const state = await getOnboardingState(store);
  const step = resolveStep(passo, state);
  const next = (n: number) => `/painel/comecar?passo=${n}`;
  /** Link para a etapa pela chave (a ordem segue a do tutorial guiado). */
  const go = (key: Parameters<typeof onboardingStepNumber>[0]) =>
    next(onboardingStepNumber(key));
  const info = ONBOARDING_STEPS[step - 1] ?? ONBOARDING_STEPS[0];
  if (!info) return null;
  const done = onboardingDoneCount(state);

  const [firstProduct, materials, fonts] = await Promise.all([
    withStore(store.id, async (tx) => {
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
      const size = sizes.find((s) => s.isDefault) ?? sizes[0] ?? null;
      return { product, size };
    }),
    loadMaterials(store.id),
    info.key === "fontsDone" ? listFontsForPanel(store.id) : null,
  ]);
  const hasBaseMaterials =
    materials.some((m) => m.kind === "size") &&
    materials.some((m) => m.kind === "cover_type");

  let body: React.ReactNode;
  let skipHref: string | undefined =
    step < LAST_STEP ? next(step + 1) : undefined;

  switch (info.key) {
    case "storeDone":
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
            continueHref={go("materialsDone")}
          />
        </div>
      );
      skipHref = undefined;
      break;
    case "materialsDone": {
      const counts = MATERIAL_SECTIONS.map((sec) => ({
        ...sec,
        n: materials.filter((m) => m.kind === sec.kind).length,
      })).filter((c) => c.n > 0);
      body = (
        <div className="grid gap-4">
          <Explain
            tone="important"
            title="Importante"
            items={[
              "Seus produtos só podem ser montados com os materiais que você cadastrar aqui.",
              "Para criar um produto, você precisa de pelo menos um tamanho e um tipo de capa.",
              "Arames, envelopes, marca-páginas e elásticos com as cores que você tem viram as opções que a cliente escolhe (e aparecem no 3D).",
            ]}
          />
          {counts.length > 0 ? (
            <ul className="flex flex-wrap gap-2 text-sm">
              {counts.map((c) => (
                <li
                  key={c.kind}
                  className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-900"
                >
                  {c.title}: {c.n}
                </li>
              ))}
            </ul>
          ) : null}
          <Link
            href="/painel/materiais"
            className={linkButton(hasBaseMaterials ? "outline" : "default")}
          >
            <PackageIcon />
            {counts.length > 0
              ? "Cadastrar mais materiais"
              : "Cadastrar meus materiais"}
          </Link>
          {hasBaseMaterials ? (
            <MarkDoneButton
              step="materialsDone"
              next={go("coversDone")}
              label="Continuar"
            />
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              Depois de cadastrar, volte aqui pela faixa “Sua loja está pronta”
              no topo do painel.
            </p>
          )}
        </div>
      );
      if (hasBaseMaterials) skipHref = undefined;
      break;
    }
    case "productDone": {
      const explain = (
        <Explain
          items={[
            "Você dá um nome, marca os tamanhos (cada um com seu preço) e os materiais e cores que o produto leva.",
            "Só aparecem os materiais que você cadastrou. Faltou algo? Cadastre em “Meus materiais” e volte.",
            "Cada tamanho vira uma escolha para a cliente; cada material com cores vira uma opção (ex.: cor do arame).",
          ]}
        />
      );
      if (firstProduct) {
        body = (
          <AlreadyDone
            text={`Você já criou “${firstProduct.product.name}”.`}
            next={go("layoutDone")}
            extra={
              <Link
                href="/painel/produtos/novo"
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Criar outro produto
              </Link>
            }
          />
        );
        skipHref = undefined;
      } else if (!hasBaseMaterials) {
        body = (
          <div className="grid gap-4">
            {explain}
            <AlreadyDone
              text="Para montar um produto, cadastre antes pelo menos um tamanho e um tipo de capa em “Meus materiais”."
              next={go("materialsDone")}
              cta="Voltar para os materiais"
              muted
            />
          </div>
        );
      } else {
        body = (
          <div className="grid gap-6">
            {explain}
            <MaterialsProductForm
              materials={materials}
              nextHref={go("layoutDone")}
            />
          </div>
        );
      }
      break;
    }
    case "coversDone":
      body = (
        <div className="grid gap-4">
          <Explain
            items={[
              "Suba as artes de capa sem texto: os textos entram depois, no modelo pronto.",
              "Dá para enviar várias de uma vez, até um arquivo .zip.",
              "Organize em categorias (ex.: “Ursinhos”, “Flores”): é assim que a cliente navega na loja.",
              "Cada capa aparece em todos os seus produtos; se quiser, você escolhe em quais.",
            ]}
          />
          <Link href="/painel/capas" className={linkButton()}>
            <ImagesIcon />
            Ir para Capas
          </Link>
          <MarkDoneButton
            step="coversDone"
            next={go("productDone")}
            label="Já subi minhas capas"
            variant="outline"
          />
        </div>
      );
      break;
    case "layoutDone":
      body = (
        <div className="grid gap-4">
          <TextSwapExample />
          <Explain
            tone="important"
            title="Modelo pronto × Faça você mesmo"
            items={[
              "Em cada produto, “Criar novo modelo” monta um modelo pronto: nome, categoria, capa, arame e as caixas de texto (ex.: “Seu nome aqui” e “2027”). É o ponto de partida que a cliente vê, em 3D.",
              "No modelo pronto, a cliente pode mudar tudo: trocar e mover os textos, adicionar textos, mudar fonte, cor e tamanho, escolher o arame, o miolo, o envelope...",
              "No “Faça você mesmo” (ou em “Explorar todas as capas da categoria”) ela monta do zero: escolhe qualquer capa sua ou sobe a própria imagem.",
              "Por isso você não precisa montar um modelo para cada capa: suba todas as capas e crie modelos só para as que quiser destacar.",
            ]}
          />
          <Explain
            items={[
              "Os textos que você colocar valem para todas as capas do produto.",
              "Se uma capa precisar do nome em outro lugar, ajuste só aquele modelo em Capas, abrindo a capa.",
            ]}
          />
          {firstProduct ? (
            <>
              <Link
                href={`/painel/produtos/${firstProduct.product.id}`}
                className={linkButton(state.layoutDone ? "outline" : "default")}
              >
                <PencilLineIcon />
                {state.layoutDone
                  ? `Ver os modelos de “${firstProduct.product.name}”`
                  : `Criar o primeiro modelo de “${firstProduct.product.name}”`}
              </Link>
              {state.layoutDone ? (
                <MarkDoneButton
                  step="layoutDone"
                  next={go("fontsDone")}
                  label="Continuar"
                />
              ) : (
                <p className="text-center text-xs text-muted-foreground">
                  No produto, toque em “Criar novo modelo”. Assim que o primeiro
                  modelo for criado, esta etapa fica feita.
                </p>
              )}
            </>
          ) : (
            <AlreadyDone
              text="O modelo pronto é montado num produto. Crie o primeiro produto antes."
              next={go("productDone")}
              cta="Criar produto"
              muted
            />
          )}
        </div>
      );
      break;
    case "fontsDone": {
      const platformCount = fonts?.platform.filter((f) => !f.hidden).length;
      body = (
        <div className="grid gap-4">
          <Explain
            items={[
              <>
                A plataforma já tem{" "}
                <strong>
                  {platformCount ? `${platformCount} fontes` : "as fontes"}
                </strong>{" "}
                mais usadas em papelaria (manuscritas, delicadas, divertidas,
                elegantes e modernas), todas com acentos e cedilha e livres para
                uso comercial.
              </>,
              "Se elas te atendem, você não precisa fazer nada aqui.",
              "Tem uma fonte que é a cara da sua loja? Adicione pelo nome do Google Fonts ou envie o arquivo (.ttf ou .otf). Ela fica só na sua loja.",
              "Você também pode esconder as fontes que não combinam com você.",
            ]}
          />
          <MarkDoneButton
            step="fontsDone"
            next={go("testSheetDone")}
            label="As fontes da plataforma me atendem"
          />
          <Link href="/painel/loja/fontes" className={linkButton("outline")}>
            <TypeIcon />
            Ver fontes e adicionar as minhas
          </Link>
        </div>
      );
      skipHref = undefined;
      break;
    }
    case "testSheetDone":
      body = firstProduct?.size ? (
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
            className={linkButton()}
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
            next={go("publishedDone")}
            label="Imprimi e as medidas bateram"
            variant="outline"
          />
        </div>
      ) : (
        <AlreadyDone
          text="A folha de teste usa as medidas de um produto. Crie o primeiro produto antes."
          next={go("productDone")}
          cta="Criar produto"
          muted
        />
      );
      break;
    default:
      body = (
        <div className="grid grid-cols-1 gap-5">
          {done >= LAST_STEP - 1 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-primary/10 p-4 text-sm">
              <PartyPopperIcon className="size-6 shrink-0 text-primary" />
              <p>
                Tudo pronto! Mande o link para as clientes e espere os pedidos
                chegarem.
              </p>
            </div>
          ) : null}
          <Explain
            title="Quando chegar um pedido"
            items={[
              "Você recebe um aviso e o pedido aparece em Pedidos, com a prévia e o arquivo de impressão.",
              "Cada produto personalizado usa 1 crédito. Todo mês entram os créditos do seu plano; se acabarem antes, o pedido fica em espera até chegarem os créditos do mês seguinte ou você subir de plano (a diferença entra na hora).",
              "Pagamento e entrega você combina com a cliente pelo WhatsApp (o botão já abre a conversa).",
            ]}
          />
          <PublishStep
            storeName={store.name}
            url={`${APP_URL}/${store.slug}`}
          />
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
      <HowItWorks />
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
      <Link href={next} className={linkButton()}>
        {cta}
      </Link>
      {extra ? <div className="text-center">{extra}</div> : null}
    </div>
  );
}
