"use client";

// "Criar novo modelo" (§6.6): a vendedora monta um modelo pronto do produto — nome, categoria, capa,
// arame e onde ficam os textos (nome da cliente, ano...) — vendo o mini 3D que a cliente verá na loja.
// O que a cliente muda vem do produto (§6.6): textos fixos do produto ficam travados aqui, e "Testar como
// a cliente" abre o editor da loja com as regras.
import { lockedTextIds } from "@capaki/domain";
import type {
  BackgroundAdjust,
  CoverDesign,
  TextBox,
} from "@capaki/print-engine";
import {
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  ImageIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { createTheme } from "@/app/painel/capas/actions";
import {
  deleteModel,
  loadModelCovers,
  saveModel,
  setModelActive,
} from "@/app/painel/produtos/[productId]/modelos/actions";
import {
  CoverEditor,
  type EditorWarning,
  warningMessage,
} from "@/components/editor";
import { ModelMockup } from "@/components/storefront/model-mockup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ModelEditorData } from "@/lib/storefront/catalog";
import type { CoverChoiceView, DesignMockupView } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";
import { InheritedRules } from "./inherited-rules";

/** Fundo enquanto a capa não foi escolhida. */
const PLACEHOLDER = { kind: "solid", colorHex: "#f3e8ea" } as const;

function designFor(
  cover: CoverChoiceView | null,
  textBoxes: TextBox[],
  adjust?: BackgroundAdjust,
): CoverDesign {
  return {
    background: cover
      ? {
          kind: "art",
          artId: cover.artId,
          pixelSize: cover.image.pixelSize,
          ...(adjust ? { adjust } : {}),
        }
      : PLACEHOLDER,
    textBoxes,
    backCover: { kind: "same_as_front" },
  };
}

function Step({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
          {n}
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function ModelEditor({ data }: { data: ModelEditorData }) {
  const router = useRouter();
  const m = data.model;
  const wg = data.wireGroup;
  const [name, setName] = useState(m?.name ?? "");
  const [themes, setThemes] = useState(data.themes);
  const [themeId, setThemeId] = useState<string | null>(m?.themeId ?? null);
  const [newTheme, setNewTheme] = useState<string | null>(null);
  const [cover, setCover] = useState<CoverChoiceView | null>(m?.cover ?? null);
  const [wireOptionId, setWireOptionId] = useState<string | null>(
    m?.wireOptionId ?? wg?.defaultOptionId ?? wg?.options[0]?.id ?? null,
  );
  const [design, setDesign] = useState<CoverDesign>(() =>
    designFor(m?.cover ?? null, m?.textBoxes ?? data.defaultLayout, m?.adjust),
  );
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  // Regras herdadas do produto: textos fixos no produto não destravam aqui.
  const lockControl = useMemo(
    () => ({
      inheritedIds: data.defaultLayout.filter((b) => b.locked).map((b) => b.id),
    }),
    [data.defaultLayout],
  );
  const [asCustomer, setAsCustomer] = useState<CoverDesign | null>(null);
  const customerLocked = useMemo(
    () => [...lockedTextIds(design.textBoxes, data.defaultLayout)],
    [design.textBoxes, data.defaultLayout],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, start] = useTransition();

  // Capas ainda em preparo no servidor: atualiza sozinho até ficarem prontas (o resto da tela fica como está).
  const preparing = data.preparingCovers > 0;
  useEffect(() => {
    if (!preparing) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 3000);
    return () => clearInterval(t);
  }, [preparing, router]);

  const images = useMemo(
    () => (cover ? { [cover.artId]: cover.image } : {}),
    [cover],
  );
  const wireOpt = wg?.options.find((o) => o.id === wireOptionId) ?? null;
  const mockup: DesignMockupView | null = cover
    ? {
        spec: data.spec,
        artId: cover.artId,
        image: cover.image,
        ...(design.background.kind === "art" && design.background.adjust
          ? { adjust: design.background.adjust }
          : {}),
        textBoxes: design.textBoxes,
        wireHex: wireOpt?.colorHex ?? null,
        wire: wireOpt?.wire ?? null,
      }
    : null;

  const pickCover = (c: CoverChoiceView) => {
    setCover(c);
    setDesign((d) => designFor(c, d.textBoxes));
    setPickerOpen(false);
  };

  const addTheme = () =>
    start(async () => {
      const n = newTheme?.trim();
      if (!n) return;
      const r = await createTheme({ name: n });
      if (!r.ok || !r.themeId) {
        toast.error(r.ok ? "Não foi possível criar." : r.message);
        return;
      }
      setThemes((t) => [...t, { id: r.themeId as string, name: n }]);
      setThemeId(r.themeId);
      setNewTheme(null);
    });

  const save = () =>
    start(async () => {
      if (!cover) {
        toast.error("Escolha a capa do modelo.");
        return;
      }
      const r = await saveModel({
        productId: data.product.id,
        designId: m?.id ?? null,
        name,
        themeId,
        coverArtId: cover.artId,
        wireOptionId,
        textBoxes: design.textBoxes,
      });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(m ? "Modelo salvo." : "Modelo criado. Já aparece na loja.");
      if (m) router.refresh();
      else router.push(`/painel/produtos/${data.product.id}#modelos`);
    });

  const toggleActive = () =>
    start(async () => {
      if (!m) return;
      const r = await setModelActive({
        productId: data.product.id,
        designId: m.id,
        active: !m.active,
      });
      if (!r.ok) toast.error(r.message);
      else {
        toast.success(m.active ? "Modelo fora da loja." : "Modelo na loja.");
        router.refresh();
      }
    });

  const remove = () =>
    start(async () => {
      if (!m || !confirm("Apagar este modelo? Pedidos já feitos não mudam."))
        return;
      const r = await deleteModel({
        productId: data.product.id,
        designId: m.id,
      });
      if (!r.ok) toast.error(r.message);
      else {
        toast.success("Modelo apagado.");
        router.push(`/painel/produtos/${data.product.id}#modelos`);
      }
    });

  const boxText = (id: string) =>
    design.textBoxes.find((b) => b.id === id)?.text ?? "";

  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
      data-tour="model-editor"
    >
      <div className="grid min-w-0 gap-4">
        <Step
          n={1}
          title="Nome e categoria"
          hint="É assim que a cliente encontra o modelo na loja."
        >
          <div className="grid gap-1.5">
            <Label htmlFor="model-name">Nome do modelo</Label>
            <Input
              id="model-name"
              value={name}
              maxLength={60}
              placeholder="Ex.: Ursinhos rosa"
              onChange={(e) => setName(e.target.value)}
              className="h-11"
            />
          </div>
          <p className="mt-4 mb-2 text-sm font-medium">Categoria</p>
          <div className="flex flex-wrap gap-2">
            {[{ id: null, name: "Sem categoria" }, ...themes].map((t) => (
              <button
                key={t.id ?? "none"}
                type="button"
                aria-pressed={themeId === t.id}
                onClick={() => setThemeId(t.id)}
                className={cn(
                  "h-9 rounded-full px-3.5 text-sm font-medium transition active:scale-95",
                  themeId === t.id
                    ? "bg-foreground text-background"
                    : "bg-background ring-1 ring-foreground/10 hover:bg-muted",
                )}
              >
                {t.name}
              </button>
            ))}
            {newTheme === null ? (
              <button
                type="button"
                onClick={() => setNewTheme("")}
                className="inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-sm font-medium text-primary ring-1 ring-primary/30 ring-dashed hover:bg-primary/5"
              >
                <PlusIcon className="size-4" />
                Nova categoria
              </button>
            ) : (
              <div className="flex w-full gap-2 sm:w-auto">
                <Input
                  autoFocus
                  value={newTheme}
                  maxLength={40}
                  placeholder="Ex.: Minimalista"
                  aria-label="Nome da nova categoria"
                  onChange={(e) => setNewTheme(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTheme();
                    }
                  }}
                  className="h-9"
                />
                <Button
                  size="sm"
                  className="h-9"
                  disabled={pending || !newTheme.trim()}
                  onClick={addTheme}
                >
                  Criar
                </Button>
              </div>
            )}
          </div>
        </Step>

        <Step
          n={2}
          title="Capa do modelo"
          hint={
            data.totalCovers > 0
              ? `Uma das ${data.totalCovers} capas da sua biblioteca disponíveis neste produto.`
              : "Uma capa da sua biblioteca disponível neste produto."
          }
        >
          <div className="flex items-center gap-3">
            <div
              className="relative w-20 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-foreground/10"
              style={{
                aspectRatio: data.spec.trimWidth / data.spec.trimHeight,
              }}
            >
              {cover ? (
                <Image
                  src={cover.thumbUrl}
                  alt=""
                  fill
                  unoptimized
                  sizes="80px"
                  className="object-cover"
                />
              ) : (
                <ImageIcon className="absolute inset-0 m-auto size-6 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {cover ? cover.name : "Nenhuma capa escolhida"}
              </p>
              <Button
                variant={cover ? "outline" : "default"}
                className="mt-2 h-10"
                onClick={() => setPickerOpen(true)}
                disabled={data.totalCovers === 0}
              >
                {cover ? "Trocar capa" : "Escolher capa"}
              </Button>
            </div>
          </div>
          {data.preparingCovers > 0 ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-2xl bg-sky-50 p-3 text-sm text-sky-950"
              data-testid="model-covers-preparing"
            >
              <Loader2Icon className="mt-0.5 size-4 shrink-0 animate-spin" />
              <span>
                {data.totalCovers === 0
                  ? "Sua capa está sendo preparada… Leva alguns segundos e ela aparece aqui sozinha."
                  : data.preparingCovers === 1
                    ? "Mais 1 capa está sendo preparada… Ela aparece aqui sozinha quando ficar pronta."
                    : `Mais ${data.preparingCovers} capas estão sendo preparadas… Elas aparecem aqui sozinhas quando ficarem prontas.`}
              </span>
            </p>
          ) : data.totalCovers === 0 ? (
            <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
              {data.failedCovers > 0 ? (
                <>
                  Não conseguimos preparar sua capa. Veja o motivo e envie de
                  novo em{" "}
                  <Link href="/painel/capas" className="font-medium underline">
                    Capas
                  </Link>
                  .
                </>
              ) : (
                "Envie capas na Biblioteca de capas para montar modelos."
              )}
            </p>
          ) : null}
        </Step>

        {wg && wg.options.length > 0 && (
          <Step
            n={3}
            title="Arame"
            hint="Já vem escolhido para a cliente (ela ainda pode trocar)."
          >
            <div className="flex flex-wrap gap-2">
              {wg.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={wireOptionId === o.id}
                  onClick={() => setWireOptionId(o.id)}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full pr-3.5 pl-1.5 text-sm font-medium transition active:scale-95",
                    wireOptionId === o.id
                      ? "bg-foreground text-background"
                      : "bg-background ring-1 ring-foreground/10 hover:bg-muted",
                  )}
                >
                  <span
                    className="flex size-7 items-center justify-center rounded-full ring-1 ring-black/10"
                    style={{ background: o.colorHex ?? "#c0c0c0" }}
                  >
                    {wireOptionId === o.id && (
                      <CheckIcon className="size-4 text-white mix-blend-difference" />
                    )}
                  </span>
                  {o.name}
                </button>
              ))}
            </div>
          </Step>
        )}

        <Step
          n={wg && wg.options.length > 0 ? 4 : 3}
          title="Onde ficam os textos"
          hint={`Toque num texto para editar e arraste para posicionar: o nome da cliente, o ano e o que mais quiser. Mostrando no tamanho ${data.sizeLabel}; nos outros tamanhos os textos se ajustam sozinhos.`}
        >
          <div
            role="tablist"
            aria-label="Modo do editor"
            className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:max-w-sm"
          >
            {(
              [
                [false, "Montar o modelo"],
                [true, "Testar como a cliente"],
              ] as const
            ).map(([customer, label]) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={(asCustomer !== null) === customer}
                onClick={() => setAsCustomer(customer ? design : null)}
                className={cn(
                  "h-10 rounded-lg text-sm font-medium transition-colors",
                  (asCustomer !== null) === customer
                    ? "bg-background shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
                data-testid={`design-view-${customer ? "customer" : "edit"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {asCustomer ? (
            <>
              <p className="mb-3 rounded-2xl bg-sky-50 px-3 py-2 text-sm text-sky-950">
                Assim a cliente personaliza este modelo na loja, com as regras
                do produto. Teste à vontade: nada daqui é salvo.
              </p>
              <CoverEditor
                spec={data.spec}
                value={asCustomer}
                onChange={(next) =>
                  setAsCustomer({ ...next, background: asCustomer.background })
                }
                fonts={data.fonts}
                images={images}
                mode="customer"
                textOnly={data.rules.texts === "words"}
                lockedTextIds={customerLocked}
                allowBackgroundAdjust={data.rules.coverAdjust}
              />
            </>
          ) : (
            <CoverEditor
              spec={data.spec}
              value={design}
              onChange={(next) =>
                // O fundo é sempre a capa escolhida (só o enquadramento muda, para conferir).
                setDesign({
                  ...next,
                  background:
                    cover && next.background.kind === "art"
                      ? next.background
                      : design.background,
                })
              }
              fonts={data.fonts}
              images={images}
              mode="seller"
              lockControl={lockControl}
              onWarningsChange={setWarnings}
            />
          )}
          {warnings.length > 0 && (
            <ul className="mt-3 grid gap-1 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
              {warnings.map((w) => (
                <li key={`${w.kind}-${"textBoxId" in w ? w.textBoxId : ""}`}>
                  {warningMessage(w, boxText)}
                </li>
              ))}
            </ul>
          )}
        </Step>
      </div>

      <aside className="grid gap-4 lg:sticky lg:top-4">
        <InheritedRules
          productId={data.product.id}
          rules={data.rules}
          fixedGroupNames={data.fixedGroupNames}
        />
        <section className="rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5">
          <h2 className="text-base font-semibold">Como a cliente vê</h2>
          <p className="text-sm text-muted-foreground">
            Assim o modelo aparece na loja.
          </p>
          <div className="mx-auto mt-3 aspect-[4/5] w-full max-w-[260px] overflow-hidden rounded-2xl bg-[radial-gradient(120%_90%_at_50%_15%,#fff_0%,oklch(0.95_0.012_40)_70%)] ring-1 ring-foreground/5">
            {mockup ? (
              <ModelMockup
                key={cover?.artId}
                mockup={mockup}
                fonts={data.fonts}
                thumbUrl={cover?.thumbUrl}
                className="size-full px-[10%] pt-[6%] pb-[12%]"
              />
            ) : (
              <p className="flex size-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                Escolha a capa para ver o modelo.
              </p>
            )}
          </div>
          <p className="mt-2 truncate text-center text-sm font-semibold">
            {name.trim() || "Nome do modelo"}
          </p>
        </section>
        {m && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <Button
              variant="outline"
              className="h-11"
              disabled={pending}
              onClick={toggleActive}
            >
              {m.active ? <EyeOffIcon /> : <EyeIcon />}
              {m.active ? "Tirar da loja" : "Pôr na loja"}
            </Button>
            <Button
              variant="ghost"
              className="h-11 text-destructive hover:text-destructive"
              disabled={pending}
              onClick={remove}
            >
              <Trash2Icon />
              Apagar modelo
            </Button>
          </div>
        )}
      </aside>

      {/* No celular fica acima das abas do painel (h-16 + área segura). */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex justify-end gap-2 bg-background/95 py-3 backdrop-blur md:bottom-0 lg:col-span-2">
        <Button
          className="h-11 w-full px-6 sm:w-auto"
          disabled={pending}
          onClick={save}
        >
          {pending && <Loader2Icon className="animate-spin" />}
          {m ? "Salvar modelo" : "Criar modelo"}
        </Button>
      </div>

      <CoverPickerSheet
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        productId={data.product.id}
        themes={themes}
        initialThemeId={themeId}
        aspect={data.spec.trimWidth / data.spec.trimHeight}
        selectedArtId={cover?.artId ?? null}
        onPick={pickCover}
      />
    </div>
  );
}

/** Escolha da capa: biblioteca do produto, filtrável por categoria, página a página. */
function CoverPickerSheet({
  open,
  onOpenChange,
  productId,
  themes,
  initialThemeId,
  aspect,
  selectedArtId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: string;
  themes: { id: string; name: string }[];
  initialThemeId: string | null;
  aspect: number;
  selectedArtId: string | null;
  onPick: (c: CoverChoiceView) => void;
}) {
  const [themeId, setThemeId] = useState<string | null>(null);
  const [covers, setCovers] = useState<CoverChoiceView[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [loading, start] = useTransition();

  const load = (tid: string | null, offset: number) =>
    start(async () => {
      try {
        const r = await loadModelCovers({ productId, themeId: tid, offset });
        setCovers((c) => [...(offset === 0 ? [] : (c ?? [])), ...r.covers]);
        setNext(r.nextOffset);
      } catch {
        toast.error("Não foi possível carregar as capas.");
        setCovers((c) => c ?? []);
      }
    });

  // Ao abrir: começa pela categoria do modelo (se houver).
  // biome-ignore lint/correctness/useExhaustiveDependencies: recarrega só ao abrir
  useEffect(() => {
    if (!open) return;
    setThemeId(initialThemeId);
    setCovers(null);
    load(initialThemeId, 0);
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto h-[88dvh] max-w-3xl gap-0 rounded-t-3xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="pb-2">
          <SheetTitle className="text-lg font-semibold">
            Escolha a capa do modelo
          </SheetTitle>
        </SheetHeader>
        <div className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
          {[{ id: null, name: "Todas" }, ...themes].map((t) => (
            <button
              key={t.id ?? "all"}
              type="button"
              aria-pressed={themeId === t.id}
              onClick={() => {
                setThemeId(t.id);
                setCovers(null);
                load(t.id, 0);
              }}
              className={cn(
                "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition active:scale-95",
                themeId === t.id
                  ? "bg-foreground text-background"
                  : "bg-background ring-1 ring-foreground/10",
              )}
            >
              {t.name}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {covers === null ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" /> Carregando capas…
            </p>
          ) : covers.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma capa nesta categoria.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
              {covers.map((c) => (
                <button
                  key={c.artId}
                  type="button"
                  aria-label={`Usar a capa ${c.name}`}
                  aria-pressed={c.artId === selectedArtId}
                  onClick={() => onPick(c)}
                  className="group min-w-0 text-left"
                >
                  <span
                    className={cn(
                      "relative block overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10 transition group-active:scale-[0.97]",
                      c.artId === selectedArtId && "ring-3 ring-primary",
                    )}
                    style={{ aspectRatio: aspect }}
                  >
                    <Image
                      src={c.thumbUrl}
                      alt=""
                      fill
                      unoptimized
                      loading="lazy"
                      sizes="(min-width: 640px) 140px, 30vw"
                      className="object-cover"
                    />
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {c.name}
                  </span>
                </button>
              ))}
            </div>
          )}
          {next !== null && (
            <Button
              variant="outline"
              className="mt-4 h-11 w-full"
              disabled={loading}
              onClick={() => load(themeId, next)}
            >
              {loading && <Loader2Icon className="animate-spin" />}
              Ver mais capas
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
