"use client";
// Carrinho + finalização (só nome e WhatsApp) + tela de sucesso.
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import {
  AlertCircle,
  ArrowRight,
  Info,
  Loader2,
  Pencil,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { FontOption } from "@/components/editor/contract";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  CartItem,
  SubmitOrderInput,
  SubmitOrderResult,
} from "@/lib/orders/contract";
import {
  addEntry,
  cartTotals,
  lineTotalCents,
  removeEntry,
  setQuantity,
  toSubmitItems,
} from "@/lib/storefront/cart";
import {
  clearCart,
  clearLastOrder,
  loadLastOrder,
  type SentOrder,
  saveLastOrder,
  useCart,
} from "@/lib/storefront/cart-store";
import {
  type CheckoutFieldErrors,
  type FriendlyError,
  friendlySubmitError,
  validateCheckout,
} from "@/lib/storefront/checkout";
import { DEMO_SIGNUP_HREF } from "@/lib/storefront/demo";
import { formatBRL, pluralize } from "@/lib/storefront/format";
import { rememberOrder } from "@/lib/storefront/my-orders-store";
import type { CartEntry, CartEntryDisplay } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";
import {
  buildStoreContactMessage,
  maskBrazilPhoneInput,
  waMeLink,
} from "@/lib/whatsapp";
import { CoverThumb } from "./cover-thumb";
import { QuantityStepper } from "./customize-controls";
import { OrderSuccess } from "./order-success";
import { useStore } from "./store-context";
import { WhatsappButton } from "./whatsapp-button";

type RefreshFn = (
  slug: string,
  items: CartItem[],
) => Promise<{
  displays: (CartEntryDisplay | null)[];
  fonts: FontOption[];
} | null>;
type SubmitFn = (input: SubmitOrderInput) => Promise<SubmitOrderResult>;

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

function editHref(slug: string, e: CartEntry): string {
  const q = e.item.designId ? `modelo=${e.item.designId}` : "modo=diy";
  return `/${slug}/${e.item.productId}/personalizar?${q}&item=${e.item.localId}`;
}

function CartLine({
  entry,
  fonts,
  slug,
  onQuantity,
  onRemove,
}: {
  entry: CartEntry;
  fonts: FontOption[];
  slug: string;
  onQuantity: (n: number) => void;
  onRemove: () => void;
}) {
  const d = entry.display;
  return (
    <li
      className={cn("flex gap-3.5 py-4", d.unavailable && "opacity-60")}
      data-testid="cart-line"
    >
      <CoverThumb
        spec={d.spec}
        design={entry.item.design}
        images={d.images}
        fonts={fonts}
        width={76}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">
              {d.productName}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              {d.sizeLabel}
              {d.designName ? ` · ${d.designName}` : " · Faça você mesmo"}
            </p>
          </div>
          <p className="shrink-0 text-[15px] font-semibold tabular-nums">
            {formatBRL(lineTotalCents(entry))}
          </p>
        </div>
        {d.options.length > 0 && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {d.options.map((o) => (
              <span
                key={o.groupName}
                className="inline-flex items-center gap-1"
              >
                {o.colorHex && (
                  <span
                    className="size-2.5 rounded-full ring-1 ring-foreground/10"
                    style={{ background: o.colorHex }}
                  />
                )}
                {o.optionName}
              </span>
            ))}
          </p>
        )}
        {d.unavailable ? (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-destructive">
            <AlertCircle className="size-4" /> Não está mais disponível
          </p>
        ) : null}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {d.unavailable ? (
            <span />
          ) : (
            <QuantityStepper
              size="sm"
              value={entry.item.quantity}
              onChange={onQuantity}
            />
          )}
          <div className="flex items-center gap-1">
            {!d.unavailable && (
              <Link
                href={editHref(slug, entry)}
                className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                aria-label="Editar item"
              >
                <Pencil className="size-4" />
              </Link>
            )}
            <button
              type="button"
              onClick={onRemove}
              aria-label="Remover item"
              className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

export function CartView({
  refreshCart,
  submit,
}: {
  refreshCart: RefreshFn;
  submit: SubmitFn;
}) {
  const store = useStore();
  const { cart, update } = useCart(store.id);
  const [fonts, setFonts] = useState<FontOption[]>([]);
  const [sent, setSent] = useState<SentOrder | null>(null);
  const [checkedSent, setCheckedSent] = useState(false);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [submitError, setSubmitError] = useState<FriendlyError | null>(null);
  const [sending, setSending] = useState(false);
  const turnstile = useRef<TurnstileInstance>(null);
  const token = useRef<string | null>(null);
  const refreshed = useRef(false);

  useEffect(() => {
    setSent(loadLastOrder(store.id));
    setCheckedSent(true);
  }, [store.id]);

  async function doRefresh(items: CartItem[]) {
    const r = await refreshCart(store.slug, items).catch(() => null);
    if (!r) return;
    setFonts(r.fonts);
    update((s) => ({
      ...s,
      entries: s.entries.map((e) => {
        const i = items.findIndex((x) => x.localId === e.item.localId);
        if (i < 0) return e;
        const fresh = r.displays[i];
        if (!fresh)
          return { ...e, display: { ...e.display, unavailable: true } };
        const { unavailable, ...rest } = fresh;
        return {
          ...e,
          display: {
            ...e.display,
            ...rest,
            images: { ...e.display.images, ...fresh.images },
            designName: e.display.designName,
            ...(unavailable ? { unavailable } : { unavailable: undefined }),
          },
        };
      }),
    }));
  }

  // Revalida preços/disponibilidade uma vez ao abrir o carrinho.
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda uma vez, quando o carrinho é lido do navegador
  useEffect(() => {
    if (!cart || refreshed.current || cart.entries.length === 0) return;
    refreshed.current = true;
    void doRefresh(cart.entries.map((e) => e.item));
  }, [cart]);

  if (!cart || !checkedSent) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-3 px-4 pt-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (sent && cart.entries.length === 0) {
    return (
      <OrderSuccess
        order={sent}
        onDone={() => {
          clearLastOrder(store.id);
        }}
      />
    );
  }

  const totals = cartTotals(cart.entries);

  if (cart.entries.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-6 pt-16 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-muted">
          <ShoppingBag className="size-7 text-muted-foreground" />
        </div>
        <h1 className="mt-5 text-xl font-semibold">Seu carrinho está vazio</h1>
        <p className="mt-1.5 text-[15px] text-muted-foreground">
          Escolha um produto e personalize a capa.
        </p>
        <Link
          href={`/${store.slug}`}
          className={cn(
            buttonVariants(),
            "mt-6 h-12 rounded-xl px-6 text-base",
          )}
        >
          Ver produtos
        </Link>
      </div>
    );
  }

  function remove(entry: CartEntry) {
    update((s) => removeEntry(s, entry.item.localId));
    toast("Item removido", {
      action: {
        label: "Desfazer",
        onClick: () => update((s) => addEntry(s, entry)),
      },
    });
  }

  async function getToken(): Promise<string> {
    if (token.current) return token.current;
    try {
      const t = await turnstile.current?.getResponsePromise(20_000);
      if (t) return t;
    } catch {
      // sem token: o servidor decide (em dev o stub aceita)
    }
    return process.env.NODE_ENV === "production" ? "" : "dev-sem-turnstile";
  }

  async function onSubmit(e: React.FormEvent) {
    if (store.demo) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (sending || !cart) return;
    setSubmitError(null);
    const errors = validateCheckout({
      customerName: name,
      customerWhatsapp: whatsapp,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    const items = toSubmitItems(cart.entries);
    if (items.length === 0) return;
    setSending(true);
    try {
      const result = await submit({
        storeSlug: store.slug,
        items,
        customerName: name.trim(),
        customerWhatsapp: whatsapp,
        turnstileToken: await getToken(),
      });
      if (result.ok) {
        saveLastOrder(store.id, result);
        rememberOrder(store.id, {
          token: result.trackingToken,
          number: result.orderNumber,
          submittedAt: new Date().toISOString(),
          totalCents: result.totalCents,
        });
        setSent(result);
        clearCart(store.id);
        window.scrollTo({ top: 0 });
        return;
      }
      const friendly = friendlySubmitError(result.error);
      setSubmitError(friendly);
      if (friendly.refreshCart)
        await doRefresh(cart.entries.map((x) => x.item));
    } catch {
      setSubmitError(friendlySubmitError("network"));
    } finally {
      token.current = null;
      turnstile.current?.reset();
      setSending(false);
    }
  }

  const contactLink = waMeLink(
    store.whatsapp,
    buildStoreContactMessage({ storeName: store.name }),
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5 pb-10 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
      <section>
        <h1 className="text-2xl font-bold tracking-tight">Seu carrinho</h1>
        <p className="text-sm text-muted-foreground">
          {pluralize(totals.items, "item", "itens")}
        </p>
        <ul className="mt-2 divide-y divide-foreground/5">
          {cart.entries.map((e) => (
            <CartLine
              key={e.item.localId}
              entry={e}
              fonts={fonts}
              slug={store.slug}
              onQuantity={(n) =>
                update((s) => setQuantity(s, e.item.localId, n))
              }
              onRemove={() => remove(e)}
            />
          ))}
        </ul>
        <Link
          href={`/${store.slug}`}
          className="mt-1 inline-flex h-10 items-center text-sm font-semibold text-primary"
        >
          + Adicionar mais produtos
        </Link>
      </section>

      <form
        onSubmit={onSubmit}
        noValidate
        className="mt-4 h-fit space-y-4 rounded-3xl bg-background p-5 ring-1 ring-foreground/5 lg:sticky lg:top-18 lg:mt-0"
      >
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] text-muted-foreground">Total</span>
          <span
            className="text-2xl font-bold tabular-nums"
            data-testid="cart-total"
          >
            {formatBRL(totals.totalCents)}
          </span>
        </div>

        {store.demo ? (
          <DemoCheckout />
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="customer-name">Seu nome</Label>
              <Input
                id="customer-name"
                autoComplete="name"
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((f) => ({ ...f, customerName: undefined }));
                }}
                aria-invalid={!!fieldErrors.customerName}
                className="h-12 rounded-xl text-base"
                placeholder="Como a vendedora vai te chamar"
              />
              {fieldErrors.customerName && (
                <p className="text-sm text-destructive">
                  {fieldErrors.customerName}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customer-whatsapp">Seu WhatsApp</Label>
              <Input
                id="customer-whatsapp"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={whatsapp}
                onChange={(e) => {
                  setWhatsapp(maskBrazilPhoneInput(e.target.value));
                  setFieldErrors((f) => ({
                    ...f,
                    customerWhatsapp: undefined,
                  }));
                }}
                aria-invalid={!!fieldErrors.customerWhatsapp}
                className="h-12 rounded-xl text-base"
                placeholder="(11) 99999-8888"
              />
              {fieldErrors.customerWhatsapp && (
                <p className="text-sm text-destructive">
                  {fieldErrors.customerWhatsapp}
                </p>
              )}
            </div>

            <p className="flex gap-2.5 rounded-xl bg-accent/70 p-3.5 text-sm text-accent-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />O pagamento e a entrega
              são combinados diretamente com a vendedora.
            </p>

            {submitError && (
              <div
                role="alert"
                className="space-y-3 rounded-xl bg-destructive/10 p-4 text-sm"
                data-testid="submit-error"
              >
                <p className="font-semibold text-destructive">
                  {submitError.title}
                </p>
                <p className="text-foreground/80">{submitError.description}</p>
                {submitError.showSellerWhatsapp && (
                  <WhatsappButton
                    href={contactLink}
                    size="md"
                    className="w-full"
                  >
                    Falar com a vendedora
                  </WhatsappButton>
                )}
              </div>
            )}

            {TURNSTILE_SITE_KEY && (
              <Turnstile
                ref={turnstile}
                siteKey={TURNSTILE_SITE_KEY}
                onSuccess={(t) => {
                  token.current = t;
                }}
                onExpire={() => {
                  token.current = null;
                }}
                options={{
                  action: "checkout",
                  appearance: "interaction-only",
                  size: "flexible",
                  language: "pt-br",
                }}
              />
            )}

            <button
              type="submit"
              disabled={sending || totals.items === 0}
              className={cn(
                buttonVariants(),
                "h-13 w-full rounded-xl text-base font-semibold",
              )}
              data-testid="submit-order"
            >
              {sending ? <Loader2 className="size-5 animate-spin" /> : null}
              {sending
                ? "Enviando…"
                : `Enviar pedido · ${formatBRL(totals.totalCents)}`}
            </button>
          </>
        )}
      </form>
    </div>
  );
}

/** Loja de demonstração (§4.8): no lugar do envio, o convite para criar a loja de verdade. */
function DemoCheckout() {
  return (
    <div
      className="space-y-3 rounded-2xl bg-primary/8 p-4"
      data-testid="demo-checkout"
    >
      <p className="text-[15px] font-semibold">
        Aqui a sua cliente enviaria o pedido
      </p>
      <p className="text-sm text-foreground/75">
        Esta é a loja de demonstração da Capricha, então nada é enviado. Na sua
        loja, o pedido chega no seu painel com a arte pronta e o PDF no tamanho
        certo para imprimir.
      </p>
      <Link
        href={DEMO_SIGNUP_HREF}
        className={cn(
          buttonVariants(),
          "h-13 w-full rounded-xl text-base font-semibold",
        )}
        data-testid="demo-signup"
      >
        Quero minha loja assim
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
