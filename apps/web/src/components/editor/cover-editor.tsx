"use client";
// Editor de capa (frente). Controlado: `value` é a verdade; toda mudança sai por `onChange`.
// Palco Konva (mm) + painel HTML (abaixo no celular, ao lado no computador).

import {
  type BackgroundAdjust,
  type CoverDesign,
  MAX_TEXT_BOXES,
  pieceGeometry,
  pieceSize,
  type TextBox,
} from "@capaki/print-engine";
import { cn } from "cn";
import {
  AlertTriangle,
  ImageIcon,
  Lock,
  Plus,
  Redo2,
  Type,
  Undo2,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BackgroundAdjustPanel,
  BackgroundUpload,
  MAX_UPLOAD_BYTES,
  MAX_ZOOM,
} from "./background-panel";
import type { CoverEditorProps, EditorWarning, ImageRef } from "./contract";
import {
  CUSTOMER_GUIDE_COLORS,
  customerGuideLabels,
  GUIDE_COLORS,
  guideShapes,
} from "./guides";
import { useImages } from "./images";
import {
  buildCoverModel,
  collectWarnings,
  sameWarnings,
  warningMessage,
} from "./model";
import { productWords } from "./product-words";
import { designImageKeys } from "./render";
import {
  type EditAction,
  type EditContext,
  editDesign,
  type History,
  initHistory,
  newTextBox,
  pushHistory,
  redo,
  type TextBoxPatch,
  undo,
} from "./state";
import { TextPanel } from "./text-panel";
import { usePrintFonts } from "./use-print-fonts";

const CoverCanvas = dynamic(() => import("./cover-canvas"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-md" />,
});

function newId(): string {
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Mede a largura disponível e calcula px por mm (limitado pela altura da tela). */
function useStageScale(printW: number, printH: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const desktop = window.matchMedia("(min-width: 768px)").matches;
      const maxH = window.innerHeight * (desktop ? 0.78 : 0.56);
      setScale(Math.max(0.5, Math.min(w / printW, maxH / printH)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [printW, printH]);
  return { ref, scale };
}

export function CoverEditor({
  spec,
  value,
  onChange,
  fonts,
  images,
  mode: editorMode,
  textOnly = false,
  lockedTextIds,
  allowBackgroundAdjust = true,
  lockControl,
  allowBackgroundUpload = false,
  onUploadBackground,
  onWarningsChange,
  productKind,
  className,
}: CoverEditorProps) {
  const geometry = useMemo(() => pieceGeometry(spec, "front"), [spec]);
  // Caixas que a cliente não mexe (só na loja; no painel a vendedora edita tudo e marca as fixas).
  const fixedIds = useMemo(
    () => new Set(editorMode === "customer" ? (lockedTextIds ?? []) : []),
    [editorMode, lockedTextIds],
  );
  const inheritedLocks = useMemo(
    () => new Set(lockControl?.inheritedIds ?? []),
    [lockControl],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"text" | "background">("text");
  const [blocked, setBlocked] = useState(false);
  const [uploaded, setUploaded] = useState<Record<string, ImageRef>>({});
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const allImages = useMemo(
    () => ({ ...images, ...uploaded }),
    [images, uploaded],
  );
  const {
    fontFor,
    loading: fontsLoading,
    version,
  } = usePrintFonts(
    fonts,
    value.textBoxes.map((b) => b.fontId),
  );
  const loadedImages = useImages(allImages, designImageKeys(value));

  const model = useMemo(
    () => buildCoverModel(spec, value, "front", fontFor),
    [spec, value, fontFor],
  );
  const warnings = useMemo(() => {
    const back = buildCoverModel(spec, value, "back", fontFor);
    return collectWarnings(model, back);
  }, [model, spec, value, fontFor]);

  // ── estado e histórico ────────────────────────────────────────────────────
  const valueRef = useRef(value);
  valueRef.current = value;
  const ctxRef = useRef<EditContext>({ geometry, fontFor });
  ctxRef.current = { geometry, fontFor };
  const [history, setHistoryState] = useState<History<CoverDesign>>(() =>
    initHistory(value),
  );
  const historyRef = useRef(history);
  const setHistory = useCallback((h: History<CoverDesign>) => {
    historyRef.current = h;
    setHistoryState(h);
  }, []);
  const emitted = useRef(value);
  // Valor trocado por fora (outro modelo, rascunho): recomeça o histórico.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setHistory(initHistory(value));
    }
  }, [value, setHistory]);

  const emit = useCallback(
    (next: CoverDesign) => {
      emitted.current = next;
      valueRef.current = next;
      onChange(next);
    },
    [onChange],
  );

  const dispatch = useCallback(
    (action: EditAction, key: string | null = null) => {
      const current = valueRef.current;
      const next = editDesign(current, action, ctxRef.current);
      if (action.type === "update" && action.patch.text !== undefined) {
        const before = current.textBoxes.find((b) => b.id === action.id);
        setBlocked(
          next === current &&
            before !== undefined &&
            action.patch.text.length > before.text.length,
        );
      }
      if (next === current) return;
      setHistory(pushHistory(historyRef.current, next, key));
      emit(next);
    },
    [emit, setHistory],
  );

  const travel = useCallback(
    (fn: typeof undo) => {
      const h = historyRef.current;
      const n = fn(h);
      if (n === h) return;
      setHistory(n);
      emit(n.present);
    },
    [emit, setHistory],
  );
  const doUndo = useCallback(() => travel(undo), [travel]);
  const doRedo = useCallback(() => travel(redo), [travel]);

  // Fontes que chegaram depois: reaplica a trava da área segura com a altura real.
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda quando uma fonte carrega.
  useEffect(() => {
    const current = valueRef.current;
    let next = current;
    for (const b of current.textBoxes)
      next = editDesign(
        next,
        { type: "move", id: b.id, x: b.x, y: b.y },
        ctxRef.current,
      );
    if (next !== current) {
      setHistory({ ...historyRef.current, present: next });
      emit(next);
    }
  }, [version, geometry]);

  // Avisos para a tela de fora.
  const lastWarnings = useRef<EditorWarning[] | null>(null);
  useEffect(() => {
    if (fontsLoading) return;
    if (lastWarnings.current && sameWarnings(lastWarnings.current, warnings))
      return;
    lastWarnings.current = warnings;
    onWarningsChange?.(warnings);
  }, [warnings, fontsLoading, onWarningsChange]);

  // Seleção some se a caixa for apagada (desfazer etc.).
  useEffect(() => {
    if (selectedId && !value.textBoxes.some((b) => b.id === selectedId))
      setSelectedId(null);
  }, [value.textBoxes, selectedId]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: zera o aviso ao trocar de caixa.
  useEffect(() => setBlocked(false), [selectedId]);

  // Atalhos no computador.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        doRedo();
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedId &&
        !textOnly &&
        !fixedIds.has(selectedId)
      ) {
        e.preventDefault();
        dispatch({ type: "remove", id: selectedId });
      } else if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doUndo, doRedo, dispatch, selectedId, textOnly, fixedIds]);

  // ── ações ────────────────────────────────────────────────────────────────
  const visibleFonts = fonts.filter((f) => !f.hidden);
  const addText = () => {
    const last = value.textBoxes.at(-1);
    const fontId = last?.fontId ?? visibleFonts[0]?.id ?? fonts[0]?.id;
    if (!fontId) return;
    const box = newTextBox(value, ctxRef.current, { id: newId(), fontId });
    dispatch({ type: "add", box });
    setMode("text");
    setSelectedId(box.id);
  };
  const patchSelected = (patch: TextBoxPatch, key?: string) => {
    if (selectedId)
      dispatch({ type: "update", id: selectedId, patch }, key ?? null);
  };

  const bg = value.background;
  const adjust: BackgroundAdjust | null =
    bg.kind === "solid"
      ? null
      : (bg.adjust ?? { zoom: 1, offsetX: 0, offsetY: 0 });

  async function handleUpload(file: File) {
    if (!onUploadBackground) return;
    setUploadError(null);
    if (
      !/^image\/(jpeg|png|heic|heif)$/.test(file.type) &&
      !/\.(jpe?g|png|hei[cf])$/i.test(file.name)
    ) {
      setUploadError("Envie uma foto JPG, PNG ou HEIC.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("A foto passa de 25 MB. Escolha uma menor.");
      return;
    }
    setUploading(true);
    try {
      const { uploadId, image } = await onUploadBackground(file);
      setUploaded((u) => ({ ...u, [uploadId]: image }));
      dispatch({
        type: "background-set",
        background: { kind: "upload", uploadId, pixelSize: image.pixelSize },
      });
      setSelectedId(null);
      setMode("background");
    } catch (err) {
      // Quem envia (loja/painel) lança Error com a mensagem para a pessoa (ex.: falta marcar a caixa de direitos).
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : "Não conseguimos enviar a foto. Tente de novo.",
      );
    } finally {
      setUploading(false);
    }
  }

  // ── layout ──────────────────────────────────────────────────────────────
  const print = pieceSize(spec);
  const customerLabels = customerGuideLabels(
    spec,
    productWords(productKind).ofThe,
  );
  const { ref: wrapRef, scale } = useStageScale(print.width, print.height);
  const selected = value.textBoxes.find((b) => b.id === selectedId) ?? null;
  const problemIds = useMemo(
    () =>
      new Set(warnings.flatMap((w) => ("textBoxId" in w ? [w.textBoxId] : []))),
    [warnings],
  );
  const boxText = (id: string) =>
    value.textBoxes.find((b) => b.id === id)?.text ?? "";
  const shownWarnings = fontsLoading
    ? warnings.filter((w) => w.kind === "low_dpi")
    : warnings;
  const uploadControl =
    allowBackgroundUpload && onUploadBackground ? (
      <BackgroundUpload
        onFile={handleUpload}
        uploading={uploading}
        error={uploadError}
      />
    ) : null;

  return (
    <div className={cn("@container w-full", className)}>
      <div
        className="flex w-full flex-col gap-3 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_340px] @3xl:items-start @3xl:gap-5"
        data-testid="cover-editor"
        data-mode={editorMode}
        data-text-only={textOnly || undefined}
      >
        <div className="flex min-w-0 flex-col items-center gap-2">
          <div ref={wrapRef} className="relative w-full">
            <div
              className="relative mx-auto"
              style={{
                width: scale ? print.width * scale : "100%",
                aspectRatio: `${print.width} / ${print.height}`,
                maxHeight: scale ? undefined : "56vh",
              }}
            >
              {scale > 0 ? (
                <CoverCanvas
                  spec={spec}
                  model={model}
                  images={loadedImages}
                  fontFor={fontFor}
                  scale={scale}
                  selectedId={selectedId}
                  onSelect={(id) => {
                    setSelectedId(id);
                    if (id) setMode("text");
                  }}
                  dispatch={dispatch}
                  locked={textOnly}
                  lockedIds={fixedIds}
                  mode={mode}
                  backgroundAdjust={adjust}
                  problemIds={problemIds}
                  guideStyle={
                    editorMode === "customer" ? "simple" : "technical"
                  }
                />
              ) : (
                <Skeleton className="size-full rounded-md" />
              )}
              {scale > 0 && editorMode === "seller" ? (
                <GuideLabels spec={spec} geometry={geometry} scale={scale} />
              ) : null}
              {scale > 0 && editorMode === "customer" ? (
                <CustomerGuideLabels
                  spec={spec}
                  geometry={geometry}
                  scale={scale}
                  labels={customerLabels}
                />
              ) : null}
              {fontsLoading ? (
                <div className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-background/90 px-3 py-1 text-xs font-medium shadow-sm">
                  Carregando fontes…
                </div>
              ) : null}
              <div className="absolute top-2 right-2 flex gap-1">
                <Button
                  variant="secondary"
                  size="icon"
                  className="size-9 bg-background/90 shadow-sm"
                  aria-label="Desfazer"
                  disabled={history.past.length === 0}
                  onClick={doUndo}
                >
                  <Undo2 />
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  className="size-9 bg-background/90 shadow-sm"
                  aria-label="Refazer"
                  disabled={history.future.length === 0}
                  onClick={doRedo}
                >
                  <Redo2 />
                </Button>
              </div>
            </div>
          </div>
          {editorMode === "seller" ? (
            <GuideLegend spec={spec} />
          ) : (
            <CustomerGuideLegend labels={customerLabels} />
          )}
          {shownWarnings.length > 0 ? (
            <ul
              className="flex w-full flex-col gap-1.5"
              data-testid="editor-warnings"
            >
              {shownWarnings.map((w) => (
                <li
                  key={`${w.kind}:${"textBoxId" in w ? w.textBoxId : ""}`}
                  className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{warningMessage(w, boxText)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="rounded-2xl border bg-card p-3 shadow-xs @3xl:sticky @3xl:top-4 @3xl:p-4">
          {mode === "background" && adjust ? (
            <BackgroundAdjustPanel
              zoom={adjust.zoom}
              onZoom={(zoom) =>
                dispatch(
                  {
                    type: "background-adjust",
                    adjust: { ...adjust, zoom: Math.min(MAX_ZOOM, zoom) },
                  },
                  "background",
                )
              }
              onReset={() =>
                dispatch({
                  type: "background-adjust",
                  adjust: { zoom: 1, offsetX: 0, offsetY: 0 },
                })
              }
              onDone={() => setMode("text")}
              upload={uploadControl}
            />
          ) : selected ? (
            <TextPanel
              key={selected.id}
              box={selected}
              fonts={fonts}
              blocked={blocked}
              textOnly={textOnly}
              fixed={fixedIds.has(selected.id)}
              lock={
                lockControl
                  ? {
                      inherited: inheritedLocks.has(selected.id),
                      locked: !!selected.locked,
                    }
                  : undefined
              }
              onPatch={patchSelected}
              onDelete={() => dispatch({ type: "remove", id: selected.id })}
              onDone={() => setSelectedId(null)}
            />
          ) : (
            <Overview
              boxes={value.textBoxes}
              isLocked={(b) =>
                fixedIds.has(b.id) ||
                (!!lockControl && (!!b.locked || inheritedLocks.has(b.id)))
              }
              onSelect={(id) => {
                setMode("text");
                setSelectedId(id);
              }}
              onAdd={textOnly ? null : addText}
              canAdjust={adjust !== null && allowBackgroundAdjust}
              onAdjust={() => {
                setSelectedId(null);
                setMode("background");
              }}
              upload={adjust === null ? uploadControl : null}
              showUploadInAdjust={uploadControl !== null && adjust !== null}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Overview({
  boxes,
  isLocked,
  onSelect,
  onAdd,
  canAdjust,
  onAdjust,
  upload,
  showUploadInAdjust,
}: {
  boxes: TextBox[];
  /** Texto fixo da vendedora (cadeado na lista). */
  isLocked: (box: TextBox) => boolean;
  onSelect: (id: string) => void;
  /** null = modelo pronto: sem textos novos. */
  onAdd: (() => void) | null;
  canAdjust: boolean;
  onAdjust: () => void;
  upload: React.ReactNode;
  showUploadInAdjust: boolean;
}) {
  const full = boxes.length >= MAX_TEXT_BOXES;
  return (
    <div className="flex flex-col gap-3" data-testid="editor-overview">
      <p className="text-sm text-muted-foreground">
        {onAdd
          ? "Toque num texto da capa para editar, ou arraste para mudar de lugar."
          : "Toque num texto para escrever o seu. O resto da capa fica como a loja criou."}
      </p>
      {boxes.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {boxes.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => onSelect(b.id)}
                className="flex h-11 w-full items-center gap-2 rounded-xl border bg-background px-3 text-left text-sm hover:bg-muted"
              >
                <Type className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  {b.text || "(vazio)"}
                </span>
                {isLocked(b) ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="size-3.5" aria-hidden />
                    Fixo
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {onAdd ? (
        <Button
          size="lg"
          className="h-11"
          onClick={onAdd}
          disabled={full}
          data-testid="add-text"
        >
          <Plus />
          {full
            ? `Máximo de ${MAX_TEXT_BOXES} textos`
            : `Adicionar texto (${boxes.length}/${MAX_TEXT_BOXES})`}
        </Button>
      ) : null}
      {canAdjust ? (
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          onClick={onAdjust}
          data-testid="adjust-background"
        >
          <ImageIcon />
          {showUploadInAdjust
            ? "Ajustar ou trocar a imagem"
            : "Ajustar a imagem"}
        </Button>
      ) : null}
      {upload}
    </div>
  );
}

/**
 * Rótulos da cliente sobre as áreas restritas: o arame (vertical quando lateral) e a faixa de baixo
 * (dobra/sangria), só quando a faixa tem altura para o texto — a legenda abaixo sempre explica.
 */
function CustomerGuideLabels({
  spec,
  geometry,
  scale,
  labels,
}: {
  spec: CoverEditorProps["spec"];
  geometry: ReturnType<typeof pieceGeometry>;
  scale: number;
  labels: { binding: string; excess: string };
}) {
  const g = guideShapes(spec, geometry);
  const b = g.binding;
  const bottom = g.excessBands[1];
  const bindingThick = (g.bindingVertical ? b.width : b.height) * scale;
  const bottomPx = (bottom?.height ?? 0) * scale;
  const chip = "rounded bg-white/85 px-1 leading-tight text-slate-900";
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden text-[10px] font-semibold"
      data-testid="customer-guide-labels"
    >
      {bindingThick >= 12 ? (
        <span
          className="absolute flex items-center justify-center whitespace-nowrap"
          style={{
            left: b.x * scale,
            top: b.y * scale,
            width: b.width * scale,
            height: b.height * scale,
          }}
        >
          <span
            className={chip}
            style={
              g.bindingVertical ? { transform: "rotate(-90deg)" } : undefined
            }
          >
            {labels.binding}
          </span>
        </span>
      ) : null}
      {bottom && bottomPx >= 12 ? (
        <span
          className="absolute flex items-center justify-center whitespace-nowrap"
          style={{
            left: geometry.trimBox.x * scale,
            top: bottom.y * scale,
            width: geometry.trimBox.width * scale,
            height: bottomPx,
          }}
        >
          <span className={chip}>{labels.excess}</span>
        </span>
      ) : null}
    </div>
  );
}

function CustomerGuideLegend({
  labels,
}: {
  labels: { binding: string; excess: string };
}) {
  const item = "flex items-center gap-1.5";
  return (
    <div
      className="flex flex-col items-center gap-1 text-[11px] text-muted-foreground"
      data-testid="customer-guide-legend"
    >
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        <span className={item}>
          <span
            className="size-3 rounded-sm border border-dashed border-slate-400"
            style={{ background: CUSTOMER_GUIDE_COLORS.binding }}
          />
          {labels.binding}
        </span>
        <span className={item}>
          <span
            className="size-3 rounded-sm"
            style={{ background: CUSTOMER_GUIDE_COLORS.excess }}
          />
          {labels.excess}
        </span>
      </div>
      <p>O que fica nessas áreas não aparece na frente do produto pronto.</p>
    </div>
  );
}

/** Rótulos HTML sobre o palco (a interface pode usar texto do navegador; a capa, não). */
function GuideLabels({
  spec,
  geometry,
  scale,
}: {
  spec: CoverEditorProps["spec"];
  geometry: ReturnType<typeof pieceGeometry>;
  scale: number;
}) {
  const g = guideShapes(spec, geometry);
  const b = g.binding;
  const top = g.excessBands[0];
  const bandPx = (top?.height ?? 0) * scale;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden text-[10px] font-semibold tracking-wide uppercase">
      <span
        className="absolute flex items-center justify-center whitespace-nowrap"
        style={{
          left: b.x * scale,
          top: b.y * scale,
          width: b.width * scale,
          height: b.height * scale,
          color: GUIDE_COLORS.label,
        }}
      >
        <span
          className="rounded bg-white/70 px-1"
          style={
            g.bindingVertical ? { transform: "rotate(-90deg)" } : undefined
          }
        >
          área do arame
        </span>
      </span>
      {bandPx >= 14 && top ? (
        <span
          className="absolute flex items-center justify-center"
          style={{
            left:
              (geometry.trimBox.x + geometry.trimBox.width / 2) * scale - 40,
            top: 0,
            width: 80,
            height: bandPx,
            color: GUIDE_COLORS.label,
          }}
        >
          {g.excessLabel}
        </span>
      ) : null}
    </div>
  );
}

function GuideLegend({ spec }: { spec: CoverEditorProps["spec"] }) {
  const excess = spec.coverType === "hard_wrap" ? "Dobra" : "Sangria";
  const item = "flex items-center gap-1.5";
  return (
    <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      <span className={item}>
        <span className="h-0 w-4 border-t border-slate-900/75" /> Corte
      </span>
      <span className={item}>
        <span className="h-0 w-4 border-t border-dashed border-rose-600" /> Área
        segura
      </span>
      <span className={item}>
        <span className="size-3 rounded-sm bg-slate-600/30" /> Área do arame
      </span>
      <span className={item}>
        <span className="size-3 rounded-sm border bg-white/60" /> {excess}{" "}
        {spec.coverType === "hard_wrap"
          ? "(vai para trás do papelão)"
          : "(é cortada fora)"}
      </span>
    </div>
  );
}
