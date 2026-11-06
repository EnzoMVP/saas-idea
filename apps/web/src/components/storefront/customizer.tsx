"use client";
// Tela de personalização: tamanho, opções, editor da capa (2D) + prévia 3D ao vivo, quantidade e carrinho.
// O editor e o 3D são carregados só aqui (next/dynamic, sem SSR).
import type { CoverDesign } from "@capaki/print-engine";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  PenLine,
  ShoppingBag,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { EditorWarning, ImageRef } from "@/components/editor/contract";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addEntry,
  clampQuantity,
  newLocalId,
  replaceEntry,
} from "@/lib/storefront/cart";
import {
  clearDraft,
  draftKey,
  loadDraft,
  readCart,
  saveDraft,
  useCart,
} from "@/lib/storefront/cart-store";
import {
  accessoriesFor,
  applyFixedOptions,
  backCoverFor,
  buildInitialDesign,
  changeDesignSize,
  defaultOptionIds,
  enforceReadyRules,
  FALLBACK_SPEC,
  insideLayersFor,
  optionSummary,
  pieceAspect,
  reconcileOptionIds,
  spreadImageFor,
  wireColorFor,
  wireSpecFor,
} from "@/lib/storefront/design";
import { formatBRL } from "@/lib/storefront/format";
import type {
  CartEntry,
  CoverChoiceView,
  CustomizeData,
} from "@/lib/storefront/types";
import { uploadCustomerBackground } from "@/lib/storefront/upload";
import { cn } from "@/lib/utils";
import {
  FixedOptionRow,
  OptionGroupPicker,
  QuantityStepper,
  Section,
  SizePicker,
} from "./customize-controls";
import { DiyCoverPicker } from "./diy-cover-picker";
import { useStore } from "./store-context";

const editorFallback = () => (
  <Skeleton className="mx-auto aspect-[3/4] w-full max-w-[420px] rounded-xl" />
);
const CoverEditor = dynamic(
  () => import("@/components/editor").then((m) => m.CoverEditor),
  {
    ssr: false,
    loading: editorFallback,
  },
);
const Preview3D = dynamic(
  () => import("@/components/preview3d").then((m) => m.Preview3D),
  {
    ssr: false,
    loading: editorFallback,
  },
);

const DRAFT_TOAST_ID = "draft-restored";

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desktop;
}

interface State {
  sizeId: string;
  optionIds: Record<string, string>;
  design: CoverDesign;
  quantity: number;
  uploads: Record<string, ImageRef>;
}

export function Customizer({
  data,
  editItemId,
}: {
  data: CustomizeData;
  /** Editando um item do carrinho (localId). */
  editItemId: string | null;
}) {
  const store = useStore();
  const router = useRouter();
  const { update } = useCart(store.id);
  const isDesktop = useIsDesktop();
  const mode = data.design ? "ready_design" : "diy";
  const key = draftKey(store.id, data.product.id, data.design?.id ?? null);

  const specOf = useCallback(
    (sizeId: string) =>
      (data.sizes.find((s) => s.id === sizeId) ?? data.sizes[0])?.spec ??
      FALLBACK_SPEC,
    [data.sizes],
  );

  const defaults = useCallback((): State => {
    const sizeId = data.layoutSizeId || data.sizes[0]?.id || "";
    // Modelo pronto: grupos fixos pelas regras do produto já vêm no padrão da vendedora.
    const optionIds = applyFixedOptions(
      data.groups,
      defaultOptionIds(data.groups, data.design?.themeIds),
      data.design?.rules.fixedGroupIds ?? [],
    );
    const spec = specOf(sizeId);
    const layoutSpec = specOf(data.layoutSizeId);
    const art = data.design ? data.images[data.design.artId] : undefined;
    const design = buildInitialDesign({
      art:
        data.design && art
          ? { artId: data.design.artId, pixelSize: art.pixelSize }
          : null,
      textLayout: data.design?.textLayout ?? data.productTextLayout,
      layoutSpec,
      spec,
      adjust: data.design?.adjustBySize[sizeId],
      backCover: backCoverFor(data.groups, optionIds),
    });
    return { sizeId, optionIds, design, quantity: 1, uploads: {} };
  }, [data, specOf]);

  const [state, setState] = useState<State | null>(null);
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  const [view, setView] = useState<"edit" | "3d">("edit");
  const [added, setAdded] = useState(false);
  const restoredToast = useRef(false);

  // Modelo pronto: o que vem de fora (carrinho, rascunho) passa pelas regras do produto; fora delas, recomeça.
  const withRules = useCallback(
    (s: State): State | null => {
      if (!data.design) return s;
      const r = enforceReadyRules(
        data.design,
        data.groups,
        s,
        s.sizeId,
        specOf(s.sizeId),
        specOf(data.layoutSizeId),
      );
      return r ? { ...s, ...r } : null;
    },
    [data.design, data.groups, data.layoutSizeId, specOf],
  );

  // Estado inicial: item do carrinho (edição) > rascunho salvo > padrões da vendedora.
  useEffect(() => {
    const base = defaults();
    if (editItemId) {
      const found = readCart(store.id).entries.find(
        (e) => e.item.localId === editItemId,
      );
      if (found) {
        const it = found.item;
        const fromCart = withRules({
          sizeId: data.sizes.some((s) => s.id === it.productSizeId)
            ? it.productSizeId
            : base.sizeId,
          optionIds: reconcileOptionIds(
            data.groups,
            it.optionIds,
            data.design?.themeIds,
          ),
          design: it.design,
          quantity: it.quantity,
          uploads: found.display.images,
        });
        if (fromCart) {
          setState(fromCart);
          return;
        }
      }
    }
    const draft = loadDraft(key);
    const sameArt =
      !draft ||
      mode === "diy" ||
      (draft.design.background.kind === "art" &&
        draft.design.background.artId === data.design?.artId);
    const restored =
      draft && sameArt && data.sizes.some((s) => s.id === draft.sizeId)
        ? withRules({
            sizeId: draft.sizeId,
            optionIds: reconcileOptionIds(
              data.groups,
              draft.optionIds,
              data.design?.themeIds,
            ),
            design: draft.design,
            quantity: clampQuantity(draft.quantity),
            uploads: draft.images ?? {},
          })
        : null;
    if (restored) {
      setState(restored);
      if (!restoredToast.current) {
        restoredToast.current = true;
        toast("Continuamos de onde você parou", {
          id: DRAFT_TOAST_ID,
          duration: 6000,
          action: {
            label: "Recomeçar",
            onClick: () => {
              clearDraft(key);
              setState(defaults());
            },
          },
        });
      }
      return;
    }
    setState(base);
  }, [
    defaults,
    withRules,
    editItemId,
    key,
    mode,
    data.design?.artId,
    data.groups,
    data.sizes,
    store.id,
    data.design?.themeIds,
  ]);

  // Rascunho automático (não ao editar item do carrinho).
  useEffect(() => {
    if (!state || editItemId || added) return;
    const t = setTimeout(
      () =>
        saveDraft(key, {
          sizeId: state.sizeId,
          optionIds: state.optionIds,
          design: state.design,
          quantity: state.quantity,
          images: state.uploads,
        }),
      400,
    );
    return () => clearTimeout(t);
  }, [state, key, editItemId, added]);

  const images = useMemo(
    () => ({ ...data.images, ...state?.uploads }),
    [data.images, state?.uploads],
  );
  const imageUrl = useCallback(
    (id: string) => (images as Record<string, ImageRef | undefined>)[id]?.url,
    [images],
  );
  const bg = state?.design.background;
  const frontUrl =
    bg?.kind === "art"
      ? imageUrl(bg.artId)
      : bg?.kind === "upload"
        ? imageUrl(bg.uploadId)
        : undefined;
  const onWarnings = useCallback((w: EditorWarning[]) => setWarnings(w), []);

  const onUpload = useCallback(
    async (file: File) => {
      // O editor só deixa escolher a foto depois da caixa "Tenho direito de usar esta imagem"
      // (spec §4.3); erros do envio aparecem no próprio editor.
      const r = await uploadCustomerBackground(file, {
        storeSlug: store.slug,
        rightsConfirmed: true,
      });
      setState((s) =>
        s ? { ...s, uploads: { ...s.uploads, [r.uploadId]: r.image } } : s,
      );
      return r;
    },
    [store.slug],
  );

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 pt-4">
        <Skeleton className="mx-auto aspect-[3/4] w-full max-w-[420px] rounded-xl" />
        <Skeleton className="mt-6 h-16 w-full rounded-xl" />
      </div>
    );
  }

  const size = data.sizes.find((s) => s.id === state.sizeId) ?? data.sizes[0];
  if (!size) return null;
  const spec = size.spec;
  const wireColorHex = wireColorFor(data.groups, state.optionIds);
  const lowDpi = warnings.find((w) => w.kind === "low_dpi");
  const overflow = warnings.some((w) => w.kind === "text_overflow");
  const missingGlyphs = warnings.some((w) => w.kind === "missing_glyphs");
  // Faça você mesmo: a capa é uma das capas da loja ou a foto da cliente; sem uma delas, não segue.
  const needsCover = mode === "diy" && state.design.background.kind === "solid";
  const total = size.priceCents * state.quantity;

  function pickCover(cover: CoverChoiceView) {
    setState((s) =>
      s
        ? {
            ...s,
            uploads: { ...s.uploads, [cover.artId]: cover.image },
            design: {
              ...s.design,
              background: {
                kind: "art",
                artId: cover.artId,
                pixelSize: cover.image.pixelSize,
              },
            },
          }
        : s,
    );
  }

  function setDesign(design: CoverDesign) {
    setState((s) => (s ? { ...s, design } : s));
  }

  function changeSize(id: string) {
    setState((s) => {
      if (!s || s.sizeId === id) return s;
      const from = specOf(s.sizeId);
      const to = specOf(id);
      if (!from || !to) return s;
      const design = changeDesignSize(
        s.design,
        from,
        to,
        data.design?.adjustBySize[id],
      );
      return { ...s, sizeId: id, design };
    });
  }

  function changeOption(groupId: string, optionId: string) {
    setState((s) => {
      if (!s) return s;
      const optionIds = { ...s.optionIds, [groupId]: optionId };
      const group = data.groups.find((g) => g.id === groupId);
      const design =
        group?.kind === "back_cover"
          ? { ...s.design, backCover: backCoverFor(data.groups, optionIds) }
          : s.design;
      return { ...s, optionIds, design };
    });
  }

  function addToCart() {
    if (!state || !size) return;
    if (needsCover) {
      toast.error(
        "Escolha uma capa da loja ou envie a sua foto para continuar.",
      );
      return;
    }
    const usedIds = new Set<string>();
    const bg = state.design.background;
    if (bg.kind === "art") usedIds.add(bg.artId);
    if (bg.kind === "upload") usedIds.add(bg.uploadId);
    if (state.design.backCover.kind === "art")
      usedIds.add(state.design.backCover.artId);
    const entry: CartEntry = {
      item: {
        localId: editItemId ?? newLocalId(),
        productId: data.product.id,
        productSizeId: size.id,
        mode,
        ...(data.design ? { designId: data.design.id } : {}),
        design: state.design,
        optionIds: state.optionIds,
        quantity: clampQuantity(state.quantity),
      },
      display: {
        productName: data.product.name,
        sizeLabel: size.label,
        unitPriceCents: size.priceCents,
        spec,
        images: Object.fromEntries(
          [...usedIds].flatMap((id) => (images[id] ? [[id, images[id]]] : [])),
        ),
        options: optionSummary(data.groups, state.optionIds),
        ...(data.design ? { designName: data.design.name } : {}),
      },
      addedAt: Date.now(),
    };
    update((s) =>
      editItemId ? replaceEntry(s, editItemId, entry) : addEntry(s, entry),
    );
    clearDraft(key);
    toast.dismiss(DRAFT_TOAST_ID);
    if (editItemId) {
      toast.success("Item atualizado");
      router.push(`/${store.slug}/carrinho`);
      return;
    }
    setAdded(true);
  }

  const editor = (
    <CoverEditor
      spec={spec}
      value={state.design}
      onChange={setDesign}
      fonts={data.fonts}
      images={images}
      mode="customer"
      textOnly={data.design?.rules.texts === "words"}
      lockedTextIds={data.design?.lockedTextIds}
      allowBackgroundAdjust={data.design?.rules.coverAdjust ?? true}
      allowBackgroundUpload={mode === "diy"}
      onUploadBackground={onUpload}
      onWarningsChange={onWarnings}
      productKind={data.product.kind}
    />
  );
  const preview3d = (
    <Preview3D
      spec={spec}
      design={state.design}
      fonts={data.fonts}
      images={images}
      backCover={state.design.backCover}
      wireColorHex={wireColorHex}
      wire={wireSpecFor(data.groups, state.optionIds)}
      accessories={accessoriesFor(data.groups, state.optionIds)}
      spreadImageUrl={spreadImageFor(data.groups, state.optionIds)}
      insideLayers={insideLayersFor(data.groups, state.optionIds)}
      productKind={data.product.kind}
      className="aspect-square w-full"
    />
  );

  // O que este modelo deixa mudar (regras do produto).
  const rules = data.design?.rules;
  const someFixed =
    (data.design?.lockedTextIds.length ?? 0) > 0 ||
    (rules?.fixedGroupIds.length ?? 0) > 0;
  const readyHint =
    rules?.texts === "words"
      ? "Neste modelo você troca as palavras dos textos e escolhe as opções."
      : someFixed
        ? "Mude textos, fontes, cores e posição e escolha as opções; o que está marcado como fixo é da loja."
        : "Mude o que quiser: textos, fontes, cores, posição, arame, miolo, envelope.";

  // No celular a dica vai para baixo da prévia: o alternador Editar/3D ocupa o lugar e a capa sobe.
  const hint = (
    <p
      className={cn(
        "rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground",
        isDesktop ? "mb-3" : "mt-3",
      )}
    >
      {mode === "ready_design" ? (
        <>
          {readyHint} Só a capa é da loja; para usar a sua imagem,{" "}
          <Link
            href={`/${store.slug}/${data.product.id}/personalizar?modo=diy`}
            className="font-medium text-foreground underline underline-offset-4"
          >
            faça você mesmo
          </Link>
          .
        </>
      ) : (
        "Escolha qualquer capa da loja ou envie a sua foto, e mude o que quiser: textos, fontes, cores, posição, arame, miolo, envelope."
      )}
    </p>
  );

  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-4 pt-3 pb-32 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
        <div className="lg:sticky lg:top-18 lg:self-start">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold">
                {data.product.name}
              </h1>
              <p className="truncate text-sm text-muted-foreground">
                {data.design ? data.design.name : "Faça você mesmo"}
              </p>
            </div>
          </div>
          {isDesktop && hint}

          {!isDesktop && <ViewSwitch view={view} onChange={setView} />}

          <div
            className={cn(
              "rounded-2xl bg-background p-3 ring-1 ring-foreground/5",
              !isDesktop && view !== "edit" && "hidden",
            )}
          >
            {editor}
          </div>
          {!isDesktop && view === "3d" && (
            <div className="rounded-2xl bg-gradient-to-b from-background to-muted ring-1 ring-foreground/5">
              {preview3d}
            </div>
          )}

          {!isDesktop && hint}

          <div className="mt-3 space-y-2" aria-live="polite">
            {needsCover && (
              <p className="rounded-xl bg-accent px-3.5 py-2.5 text-sm text-accent-foreground">
                Escolha uma capa da loja ou envie a sua foto para o fundo da
                capa (JPG, PNG ou HEIC até 25 MB, confirmando que tem direito de
                usar a imagem).
              </p>
            )}
            {lowDpi && (
              <p
                className="flex gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200"
                data-testid="low-dpi-warning"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>
                  Esta imagem tem pouca resolução para este tamanho (~
                  {Math.round(lowDpi.dpi)} DPI) e pode sair borrada na
                  impressão. Você pode continuar mesmo assim ou escolher uma
                  foto maior.
                </span>
              </p>
            )}
            {overflow && (
              <p className="flex gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                Algum texto está grande demais para caber. Tente um texto mais
                curto.
              </p>
            )}
            {missingGlyphs && (
              <p className="flex gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                Alguns caracteres não existem nesta fonte. Escolha outra fonte
                ou remova-os.
              </p>
            )}
          </div>
        </div>

        <div className="divide-y divide-foreground/5 lg:pt-0">
          {isDesktop && (
            <div className="mb-2 overflow-hidden rounded-2xl bg-gradient-to-b from-background to-muted ring-1 ring-foreground/5">
              {preview3d}
            </div>
          )}
          {mode === "diy" && (
            <Section title="Capa">
              <DiyCoverPicker
                storeSlug={store.slug}
                productId={data.product.id}
                aspect={pieceAspect(spec)}
                selectedArtId={
                  state.design.background.kind === "art"
                    ? state.design.background.artId
                    : null
                }
                onPick={pickCover}
              />
            </Section>
          )}
          {data.sizes.length > 1 ? (
            <Section title="Tamanho">
              <SizePicker
                sizes={data.sizes}
                value={state.sizeId}
                onChange={changeSize}
              />
            </Section>
          ) : (
            <Section
              title="Tamanho"
              aside={`${size.label} · ${formatBRL(size.priceCents)}`}
            >
              {null}
            </Section>
          )}
          {data.groups.map((g) =>
            data.design?.rules.fixedGroupIds.includes(g.id) ? (
              <FixedOptionRow
                key={g.id}
                group={g}
                value={state.optionIds[g.id]}
              />
            ) : (
              <OptionGroupPicker
                key={g.id}
                group={g}
                value={state.optionIds[g.id]}
                onChange={(id) => changeOption(g.id, id)}
                themeIds={data.design?.themeIds}
                imageUrl={imageUrl}
                frontUrl={frontUrl}
              />
            ),
          )}
          <Section
            title="Quantidade"
            aside={`${formatBRL(size.priceCents)} cada`}
          >
            <QuantityStepper
              value={state.quantity}
              onChange={(n) =>
                setState((s) => (s ? { ...s, quantity: clampQuantity(n) } : s))
              }
            />
          </Section>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-foreground/5 bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              {state.quantity} × {formatBRL(size.priceCents)}
            </p>
            <p
              className="text-lg font-bold tabular-nums"
              data-testid="customize-total"
            >
              {formatBRL(total)}
            </p>
          </div>
          <Button
            className="h-12 rounded-xl px-5 text-base font-semibold"
            onClick={addToCart}
            data-testid="add-to-cart"
          >
            <ShoppingBag className="size-5" />
            {editItemId ? "Salvar alterações" : "Adicionar ao carrinho"}
          </Button>
        </div>
      </div>

      <Dialog open={added} onOpenChange={setAdded}>
        <DialogContent
          className="max-w-[calc(100%-2rem)] gap-5 rounded-3xl p-6 sm:max-w-sm"
          showCloseButton={false}
        >
          <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
          <div className="text-center">
            <DialogTitle className="text-lg font-semibold">
              Adicionado ao carrinho!
            </DialogTitle>
            <DialogDescription className="mt-1">
              {state.quantity}× {data.product.name} ({size.label})
            </DialogDescription>
          </div>
          <div className="grid gap-2">
            <Link
              href={`/${store.slug}/carrinho`}
              className={cn(buttonVariants(), "h-12 rounded-xl text-base")}
            >
              Ver carrinho e finalizar
            </Link>
            <Link
              href={`/${store.slug}`}
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "h-11 rounded-xl",
              )}
            >
              Continuar comprando
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Celular: alternador grande Editar × 3D logo acima da prévia, preso no topo (abaixo do cabeçalho da loja)
 * enquanto a cliente rola pelo editor. O lado "Ver em 3D" fica destacado na cor da marca para ser notado.
 */
function ViewSwitch({
  view,
  onChange,
}: {
  view: "edit" | "3d";
  onChange: (v: "edit" | "3d") => void;
}) {
  return (
    <div className="sticky top-16 z-20 mb-3">
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 shadow-md shadow-foreground/5 ring-1 ring-foreground/5"
        role="tablist"
        aria-label="Visualização"
        data-testid="view-switch"
      >
        {(
          [
            ["edit", "Editar capa", PenLine],
            ["3d", "Ver em 3D", Box],
          ] as const
        ).map(([v, label, Icon]) => {
          const active = view === v;
          return (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(v)}
              data-testid={`view-${v}`}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-xl text-[0.95rem] font-semibold transition active:scale-[0.98]",
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : v === "3d"
                    ? "bg-background text-primary ring-1 ring-primary/30"
                    : "text-muted-foreground",
              )}
            >
              <Icon className="size-5" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
