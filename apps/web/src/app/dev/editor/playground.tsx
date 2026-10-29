"use client";

import type {
  BackCover,
  CoverDesign,
  PrintSpec,
  TextBox,
} from "@capaki/print-engine";
import { useEffect, useMemo, useState } from "react";
import {
  CoverEditor,
  CoverPreview2D,
  type EditorWarning,
  type FontOption,
  type ImageRef,
  type InsideLayer,
} from "@/components/editor";
import { Preview3D } from "@/components/preview3d";
import { fakeUpload, generateSamples, SAMPLES } from "./samples";

const PLAYGROUND_LAYERS: InsideLayer[] = [
  { kind: "envelope" },
  { kind: "back_cover" },
  { kind: "calendar" },
];

export interface PlaygroundProduct {
  id: string;
  name: string;
  defaultTextLayout: TextBox[];
  sizes: { id: string; label: string; spec: PrintSpec }[];
  wires: { name: string; colorHex: string }[];
  backCovers: { name: string; backCover: BackCover }[];
}

const selectClass = "h-9 rounded-lg border bg-background px-2 text-sm min-w-0";

export function Playground({
  storeName,
  products,
  fonts,
}: {
  storeName: string;
  products: PlaygroundProduct[];
  fonts: FontOption[];
}) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((p) => p.id === productId) ?? products[0];
  const [sizeId, setSizeId] = useState(product?.sizes[0]?.id ?? "");
  const size = product?.sizes.find((s) => s.id === sizeId) ?? product?.sizes[0];
  const [binding, setBinding] = useState<"left" | "top">("left");
  const spec = useMemo<PrintSpec | null>(
    () => (size ? { ...size.spec, bindingSide: binding } : null),
    [size, binding],
  );
  const [wire, setWire] = useState(product?.wires[0]?.colorHex ?? "#c0c0c0");
  const [backIdx, setBackIdx] = useState(0);
  const [mode, setMode] = useState<"customer" | "seller">("customer");
  const [diy, setDiy] = useState(true);
  const [force2d, setForce2d] = useState(false);
  const [wireStyle, setWireStyle] = useState<"wire_o" | "spiral">("wire_o");
  const [extras, setExtras] = useState(false);
  const [samples, setSamples] = useState<Record<string, ImageRef>>({});
  const [art, setArt] = useState(SAMPLES[0]?.id ?? "");
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  const [design, setDesign] = useState<CoverDesign | null>(null);

  useEffect(() => {
    generateSamples().then(setSamples);
  }, []);

  // Novo design ao trocar produto ou arte de exemplo.
  useEffect(() => {
    const s = SAMPLES.find((x) => x.id === art);
    if (!product || !s) return;
    setDesign({
      background: {
        kind: "art",
        artId: s.id,
        pixelSize: { width: s.width, height: s.height },
      },
      textBoxes: product.defaultTextLayout,
      backCover: { kind: "same_as_front" },
    });
  }, [product, art]);

  const backCover = product?.backCovers[backIdx]?.backCover ?? {
    kind: "same_as_front" as const,
  };

  if (!product || !spec || !design)
    return <p className="text-sm">Carregando…</p>;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h1 className="text-lg font-semibold">
          Playground do editor · {storeName}
        </h1>
        <div
          className="flex flex-wrap gap-2 text-sm"
          data-testid="playground-controls"
        >
          <select
            aria-label="Produto"
            className={selectClass}
            value={product.id}
            onChange={(e) => {
              setProductId(e.target.value);
              const p = products.find((x) => x.id === e.target.value);
              setSizeId(p?.sizes[0]?.id ?? "");
            }}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Tamanho"
            className={selectClass}
            value={size?.id}
            onChange={(e) => setSizeId(e.target.value)}
          >
            {product.sizes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} · {s.spec.coverType}
              </option>
            ))}
          </select>
          <select
            aria-label="Arame"
            className={selectClass}
            value={binding}
            onChange={(e) => setBinding(e.target.value as "left" | "top")}
          >
            <option value="left">Arame à esquerda</option>
            <option value="top">Arame no topo</option>
          </select>
          <select
            aria-label="Arte"
            className={selectClass}
            value={art}
            onChange={(e) => setArt(e.target.value)}
          >
            {SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Cor do arame"
            className={selectClass}
            value={wire}
            onChange={(e) => setWire(e.target.value)}
          >
            {product.wires.map((w) => (
              <option key={w.colorHex} value={w.colorHex}>
                Arame {w.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Tipo de arame"
            className={selectClass}
            value={wireStyle}
            onChange={(e) =>
              setWireStyle(e.target.value as "wire_o" | "spiral")
            }
          >
            <option value="wire_o">Wire-o 1" (2:1)</option>
            <option value="spiral">Espiral 1/2" (4:1)</option>
          </select>
          <select
            aria-label="Contracapa"
            className={selectClass}
            value={backIdx}
            onChange={(e) => setBackIdx(Number(e.target.value))}
          >
            {product.backCovers.map((b, i) => (
              <option key={b.name} value={i}>
                Contracapa: {b.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Modo"
            className={selectClass}
            value={mode}
            onChange={(e) => setMode(e.target.value as "customer" | "seller")}
          >
            <option value="customer">Cliente</option>
            <option value="seller">Vendedora</option>
          </select>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={diy}
              onChange={(e) => setDiy(e.target.checked)}
            />
            Faça você mesmo
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={force2d}
              onChange={(e) => setForce2d(e.target.checked)}
            />
            Forçar 2D
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={extras}
              onChange={(e) => setExtras(e.target.checked)}
            />
            Envelope, marca-página e elástico
          </label>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <CoverEditor
          spec={spec}
          value={design}
          onChange={setDesign}
          fonts={fonts}
          images={samples}
          mode={mode}
          allowBackgroundUpload={diy}
          onUploadBackground={async (file) => {
            const r = await fakeUpload(file);
            setSamples((s) => ({ ...s, [r.uploadId]: r.image }));
            return r;
          }}
          onWarningsChange={setWarnings}
        />
        <div className="flex flex-col gap-4">
          <Preview3D
            spec={spec}
            design={design}
            fonts={fonts}
            images={samples}
            backCover={backCover}
            wireColorHex={wire}
            insideLayers={
              extras
                ? PLAYGROUND_LAYERS.filter((l) => l.kind !== "envelope")
                : PLAYGROUND_LAYERS
            }
            wire={
              wireStyle === "spiral"
                ? { style: "spiral", diameterMm: 12.7, pitchPerInch: 4 }
                : { style: "wire_o", diameterMm: 25.4, pitchPerInch: 2 }
            }
            accessories={
              extras
                ? {
                    envelopeHex: "#9cc3e6",
                    bookmarkHex: "#c8102e",
                    elasticHex: "#1f1f1f",
                  }
                : undefined
            }
            forceFallback={force2d}
          />
          <div className="flex items-end gap-3" data-testid="thumbnails">
            <CoverPreview2D
              spec={spec}
              design={design}
              fonts={fonts}
              images={samples}
              width={96}
            />
            <CoverPreview2D
              spec={spec}
              design={{ ...design, backCover }}
              fonts={fonts}
              images={samples}
              side="back"
              width={96}
            />
            <CoverPreview2D
              spec={spec}
              design={design}
              fonts={fonts}
              images={samples}
              width={120}
              showGuides
            />
          </div>
          <details className="rounded-lg border p-2 text-xs">
            <summary>Avisos ({warnings.length}) e design</summary>
            <pre
              className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap"
              data-testid="design-json"
            >
              {JSON.stringify({ warnings, design }, null, 2)}
            </pre>
          </details>
        </div>
      </div>
    </div>
  );
}
