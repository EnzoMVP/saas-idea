"use client";
// Palco Konva da frente. Modelo em mm: a camada é escalada por `scale` (px por mm), então toda posição
// de nó é mm. Camadas: fundo → guias → textos (contornos do layoutTextBox) → seleção/alças → linhas-guia de
// centralização (só durante o arraste de uma caixa; nunca vão para o PDF).
// Tamanho do texto: direto na capa, pela bolinha do canto da caixa selecionada ou com pinça de dois dedos.
// Carregado só no navegador (next/dynamic, ssr: false).

import {
  type BackgroundAdjust,
  type PrintFont,
  type PrintSpec,
  type TextBox,
  type TextLayoutResult,
  textBoxHeight,
  textGradient,
} from "@capaki/print-engine";
import Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import {
  type PointerEvent,
  type RefObject,
  useCallback,
  useMemo,
  useRef,
  useState,
  type WheelEvent,
} from "react";
import {
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Path,
  Rect,
  Stage,
} from "react-konva";
import {
  CUSTOMER_GUIDE_COLORS,
  GUIDE_COLORS,
  guideShapes,
  SNAP_GUIDE_COLOR,
  SNAP_TOLERANCE_PX,
  type SnapLine,
  snapLines,
  snapToCenter,
} from "./guides";
import type { CoverModel, ModelText } from "./model";
import { type EditAction, scaleTextSize } from "./state";

if (typeof window !== "undefined")
  Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

export interface CoverCanvasProps {
  spec: PrintSpec;
  model: CoverModel;
  images: Record<string, HTMLImageElement>;
  fontFor: (fontId: string) => PrintFont | undefined;
  /** px por mm. */
  scale: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  dispatch: (action: EditAction, historyKey?: string | null) => void;
  mode: "text" | "background";
  /** Modelo pronto: caixas não se movem nem mudam de largura (só seleciona para trocar o texto). */
  locked?: boolean;
  /** Caixas fixas da vendedora (modelo pronto na loja): não se movem nem mudam de largura. */
  lockedIds?: ReadonlySet<string>;
  /** "simple" (loja): sem linhas de corte/área segura, só o leve escurecido do acabamento. */
  guideStyle?: "technical" | "simple";
  /** Ajuste atual do fundo (modo "background"). */
  backgroundAdjust: BackgroundAdjust | null;
  problemIds: Set<string>;
}

const SELECT_COLOR = "#e11d48";

const lineKey = (l: SnapLine) => `${l.axis}:${l.at}`;

export default function CoverCanvas(props: CoverCanvasProps) {
  const { model, scale, spec, mode } = props;
  const { printBox } = model.geometry;
  const guides = guideShapes(spec, model.geometry);
  const px = 1 / scale; // 1 px de tela em mm
  const width = Math.round(printBox.width * scale);
  const height = Math.round(printBox.height * scale);
  const stageRef = useRef<Konva.Stage>(null);
  const gesture = useBackgroundGesture(props);
  const pinch = useTextPinch(props, stageRef);
  const bg = model.background;
  const bgImage = bg.kind === "image" ? props.images[bg.imageKey] : undefined;
  const lines = useMemo(() => snapLines(model.geometry), [model.geometry]);
  const [activeLines, setActiveLines] = useState<SnapLine[]>([]);
  const shownLines = useRef<SnapLine[]>([]);
  // Chamado a cada movimento do arraste: só re-renderiza quando o conjunto de linhas muda.
  const showLines = useCallback((next: SnapLine[]) => {
    const prev = shownLines.current;
    const before = new Set(prev.map(lineKey));
    if (
      prev.length === next.length &&
      next.every((l) => before.has(lineKey(l)))
    )
      return;
    // Toque: vibração curta ao encostar numa linha nova (Android; no iOS não existe e é ignorado).
    if (next.some((l) => !before.has(lineKey(l)))) navigator.vibrate?.(8);
    shownLines.current = next;
    setActiveLines(next);
  }, []);

  function deselectOnEmpty(e: KonvaEventObject<Event>) {
    if (mode !== "text") return;
    // Segundo dedo de uma pinça: não tira a seleção do texto que está mudando de tamanho.
    if (
      typeof TouchEvent !== "undefined" &&
      e.evt instanceof TouchEvent &&
      e.evt.touches.length > 1
    )
      return;
    const target = e.target;
    if (target === target.getStage() || target.getLayer()?.name() === "bg")
      props.onSelect(null);
  }

  return (
    <div
      className="relative touch-none select-none"
      style={{ width, height }}
      onPointerDown={(e) => {
        gesture.onPointerDown(e);
        pinch.onPointerDown(e);
      }}
      onPointerMove={(e) => {
        gesture.onPointerMove(e);
        pinch.onPointerMove(e);
      }}
      onPointerUp={(e) => {
        gesture.onPointerUp(e);
        pinch.onPointerUp(e);
      }}
      onPointerCancel={(e) => {
        gesture.onPointerUp(e);
        pinch.onPointerUp(e);
      }}
      onWheel={gesture.onWheel}
      data-testid="cover-canvas"
      data-scale={scale}
    >
      <Stage
        ref={stageRef}
        width={width}
        height={height}
        onMouseDown={deselectOnEmpty}
        onTouchStart={deselectOnEmpty}
      >
        <Layer
          name="bg"
          scaleX={scale}
          scaleY={scale}
          listening={mode === "text"}
        >
          {bg.kind === "solid" ? (
            <Rect {...printBox} fill={bg.colorHex} />
          ) : bgImage ? (
            <KonvaImage image={bgImage} {...bg.drawRect} />
          ) : (
            <Rect {...printBox} fill="#efe9e1" />
          )}
        </Layer>
        <Layer scaleX={scale} scaleY={scale} listening={false}>
          {props.guideStyle === "simple" ? (
            <>
              {guides.excessBands.map((b, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 4 faixas fixas.
                <Rect key={i} {...b} fill={CUSTOMER_GUIDE_COLORS.excess} />
              ))}
              <Rect {...guides.binding} fill={CUSTOMER_GUIDE_COLORS.binding} />
              <Rect
                {...guides.binding}
                stroke={CUSTOMER_GUIDE_COLORS.edge}
                strokeWidth={px}
                dash={[4 * px, 3 * px]}
              />
              <Rect
                {...guides.trim}
                stroke={CUSTOMER_GUIDE_COLORS.edge}
                strokeWidth={px}
                dash={[4 * px, 3 * px]}
              />
            </>
          ) : (
            <>
              {guides.excessBands.map((b, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 4 faixas fixas.
                <Rect key={i} {...b} fill={GUIDE_COLORS.excess} />
              ))}
              <Rect {...guides.binding} fill={GUIDE_COLORS.binding} />
              <Rect
                {...guides.trim}
                stroke={GUIDE_COLORS.trim}
                strokeWidth={px}
              />
              <Rect
                {...guides.safe}
                stroke={GUIDE_COLORS.safe}
                strokeWidth={px}
                dash={[5 * px, 4 * px]}
              />
            </>
          )}
        </Layer>
        <Layer scaleX={scale} scaleY={scale} listening={mode === "text"}>
          {model.texts.map((t) => (
            <TextNode
              key={t.box.id}
              text={t}
              {...props}
              px={px}
              selected={props.selectedId === t.box.id && mode === "text"}
              problem={props.problemIds.has(t.box.id)}
              snapTo={lines}
              onSnapLines={showLines}
            />
          ))}
        </Layer>
        <Layer scaleX={scale} scaleY={scale} listening={false}>
          {activeLines.map((l) => (
            <Line
              key={lineKey(l)}
              name="snap-guide"
              points={
                l.axis === "x"
                  ? [l.at, l.from, l.at, l.to]
                  : [l.from, l.at, l.to, l.at]
              }
              stroke={SNAP_GUIDE_COLOR}
              strokeWidth={1.5 * px}
              dash={l.kind === "safe" ? [6 * px, 4 * px] : undefined}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
}

/** Preenchimento do texto no Konva: cor sólida ou o mesmo degradê do PDF (coordenadas da peça, mm). */
function textFillProps(box: TextBox, layout: TextLayoutResult) {
  const g = textGradient(box, layout.textRect);
  if (!g) return { fill: box.colorHex };
  return {
    fillPriority: "linear-gradient",
    fillLinearGradientStartPoint: { x: g.x1, y: g.y1 },
    fillLinearGradientEndPoint: { x: g.x2, y: g.y2 },
    fillLinearGradientColorStops: g.stops.flatMap((st) => [
      st.offset,
      st.colorHex,
    ]),
  };
}

function TextNode({
  text: t,
  selected,
  problem,
  px,
  scale,
  model,
  fontFor,
  onSelect,
  dispatch,
  locked: lockedAll = false,
  lockedIds,
  snapTo,
  onSnapLines,
}: CoverCanvasProps & {
  text: ModelText;
  selected: boolean;
  problem: boolean;
  px: number;
  snapTo: SnapLine[];
  onSnapLines: (lines: SnapLine[]) => void;
}) {
  const { box, layout } = t;
  const locked = lockedAll || !!lockedIds?.has(box.id);
  const groupRef = useRef<Konva.Group>(null);
  const font = fontFor(box.fontId);
  const height =
    layout?.box.height ??
    (font ? textBoxHeight(box, font) : box.fontSize * 1.3);

  // Posição absoluta (px) → mm, com imã nos centros da capa/área segura e presa na área segura.
  const bound = (pos: Konva.Vector2d): Konva.Vector2d => {
    const c = snapToCenter(
      { x: pos.x / scale, y: pos.y / scale, width: box.width, height },
      snapTo,
      SNAP_TOLERANCE_PX / scale,
      model.geometry.safeBox,
    );
    onSnapLines(c.lines);
    return { x: c.x * scale, y: c.y * scale };
  };

  const handleR = 9 * px;
  const select = () => onSelect(box.id);
  // Bolinha do tamanho: a proporção é a distância do dedo ao canto oposto (fixo no início do gesto).
  const sizeStart = useRef<{
    fontSize: number;
    width: number;
    ax: number;
    ay: number;
    dist: number;
  } | null>(null);
  const pointerMm = (e: KonvaEventObject<DragEvent>) => {
    const p = e.target.getStage()?.getPointerPosition();
    return p ? { x: p.x / scale, y: p.y / scale } : null;
  };

  return (
    <Group
      ref={groupRef}
      name="text-box"
      id={`text-${box.id}`}
      x={box.x}
      y={box.y}
      draggable={!locked}
      dragBoundFunc={bound}
      onMouseDown={select}
      onTouchStart={select}
      onDragEnd={(e) => {
        const g = groupRef.current;
        if (!g || e.target.name() !== "text-box") return;
        onSnapLines([]);
        dispatch({ type: "move", id: box.id, x: g.x(), y: g.y() });
      }}
    >
      {/* Área de toque da caixa inteira */}
      <Rect
        x={0}
        y={0}
        width={box.width}
        height={height}
        fill="rgba(0,0,0,0)"
      />
      {layout ? (
        // Mesmo recorte do PDF: tarja e texto só dentro da área segura.
        <Group
          x={-box.x}
          y={-box.y}
          listening={false}
          clipX={model.geometry.safeBox.x}
          clipY={model.geometry.safeBox.y}
          clipWidth={model.geometry.safeBox.width}
          clipHeight={model.geometry.safeBox.height}
        >
          {t.platePath && box.plate ? (
            <Path
              data={t.platePath}
              fill={box.plate.colorHex}
              opacity={Math.min(1, Math.max(0, box.plate.opacity))}
              perfectDrawEnabled={false}
            />
          ) : null}
          <Path
            data={layout.path}
            {...textFillProps(box, layout)}
            perfectDrawEnabled={false}
          />
        </Group>
      ) : (
        <Rect
          x={0}
          y={height * 0.2}
          width={box.width}
          height={height * 0.6}
          cornerRadius={height * 0.3}
          fill="rgba(255,255,255,0.6)"
          listening={false}
        />
      )}
      {selected || problem ? (
        <Rect
          x={0}
          y={0}
          width={box.width}
          height={height}
          stroke={problem ? "#f59e0b" : SELECT_COLOR}
          strokeWidth={(selected ? 1.5 : 1) * px}
          dash={selected ? [6 * px, 4 * px] : undefined}
          listening={false}
          cornerRadius={2 * px}
        />
      ) : null}
      {selected && !locked
        ? (["left", "right"] as const).map((edge) => (
            <Circle
              key={edge}
              name={`handle-${edge}`}
              x={edge === "left" ? 0 : box.width}
              y={height / 2}
              radius={handleR}
              fill="#ffffff"
              stroke={SELECT_COLOR}
              strokeWidth={2 * px}
              hitStrokeWidth={22 * px}
              shadowColor="rgba(0,0,0,0.25)"
              shadowBlur={4 * px}
              draggable
              // A alça não se move sozinha: a largura da caixa (estado) a reposiciona.
              dragBoundFunc={function (this: Konva.Node) {
                return this.absolutePosition();
              }}
              onDragMove={(e) => {
                const pointer = e.target.getStage()?.getPointerPosition();
                if (!pointer) return;
                dispatch(
                  { type: "resize", id: box.id, edge, at: pointer.x / scale },
                  `resize:${box.id}`,
                );
              }}
              onMouseDown={(e) => {
                e.cancelBubble = true;
              }}
              onTouchStart={(e) => {
                e.cancelBubble = true;
              }}
            />
          ))
        : null}
      {selected && !locked ? (
        <Group
          name="handle-size"
          // Um pouco para fora do canto: não encosta na alça da largura quando o texto é pequeno.
          x={box.width + 10 * px}
          y={height + 10 * px}
          scaleX={px}
          scaleY={px}
          draggable
          // Como as alças da largura: quem a reposiciona é o novo tamanho da caixa.
          dragBoundFunc={function (this: Konva.Node) {
            return this.absolutePosition();
          }}
          onDragStart={(e) => {
            const p = pointerMm(e);
            if (!p) return;
            sizeStart.current = {
              fontSize: box.fontSize,
              width: box.width,
              ax: box.x,
              ay: box.y,
              dist: Math.max(1, Math.hypot(p.x - box.x, p.y - box.y)),
            };
          }}
          onDragMove={(e) => {
            const s = sizeStart.current;
            const p = pointerMm(e);
            if (!s || !p) return;
            const ratio = Math.hypot(p.x - s.ax, p.y - s.ay) / s.dist;
            dispatch(
              {
                type: "update",
                id: box.id,
                patch: scaleTextSize(s, ratio, model.geometry.safeBox.width),
              },
              `size:${box.id}`,
            );
          }}
          onDragEnd={() => {
            sizeStart.current = null;
          }}
          onMouseDown={(e) => {
            e.cancelBubble = true;
          }}
          onTouchStart={(e) => {
            e.cancelBubble = true;
          }}
        >
          <Circle
            radius={11}
            fill={SELECT_COLOR}
            stroke="#ffffff"
            strokeWidth={2}
            hitStrokeWidth={22}
            shadowColor="rgba(0,0,0,0.25)"
            shadowBlur={4}
          />
          {/* Seta dupla na diagonal: puxar para fora aumenta, para dentro diminui. */}
          <Path
            data="M-4.5 -4.5L4.5 4.5M-4.5 -4.5h3.6M-4.5 -4.5v3.6M4.5 4.5h-3.6M4.5 4.5v-3.6"
            stroke="#ffffff"
            strokeWidth={1.8}
            lineCap="round"
            listening={false}
          />
        </Group>
      ) : null}
    </Group>
  );
}

/**
 * Pinça com dois dedos aumenta ou diminui o texto selecionado (letra e caixa juntas). O primeiro dedo
 * seleciona a caixa; o arraste dela é interrompido quando o segundo dedo encosta.
 */
function useTextPinch(
  props: CoverCanvasProps,
  stageRef: RefObject<Konva.Stage | null>,
) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{
    id: string;
    fontSize: number;
    width: number;
    dist: number;
  } | null>(null);
  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const target = () => {
    const id = props.selectedId;
    if (!id || props.locked || props.lockedIds?.has(id)) return null;
    return props.model.texts.find((t) => t.box.id === id)?.box ?? null;
  };

  return {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (props.mode !== "text") return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.current.size !== 2) return;
      const box = target();
      const dist = distance();
      if (!box || dist <= 0) return;
      for (const node of stageRef.current?.find(".text-box") ?? [])
        if (node.isDragging()) node.stopDrag();
      start.current = {
        id: box.id,
        fontSize: box.fontSize,
        width: box.width,
        dist,
      };
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const s = start.current;
      const dist = distance();
      if (!s || dist <= 0) return;
      props.dispatch(
        {
          type: "update",
          id: s.id,
          patch: scaleTextSize(
            s,
            dist / s.dist,
            props.model.geometry.safeBox.width,
          ),
        },
        `size:${s.id}`,
      );
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) start.current = null;
    },
  };
}

/** Arrastar (1 dedo/mouse) move o fundo; pinça (2 dedos) ou roda do mouse dá zoom. */
function useBackgroundGesture(props: CoverCanvasProps) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{
    adjust: BackgroundAdjust;
    cx: number;
    cy: number;
    dist: number;
  } | null>(null);
  const active = props.mode === "background" && props.backgroundAdjust;

  const snapshot = () => {
    const pts = [...pointers.current.values()];
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const [a, b] = pts;
    const dist = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    return { cx, cy, dist };
  };
  const restart = () => {
    if (!props.backgroundAdjust || pointers.current.size === 0) {
      start.current = null;
      return;
    }
    start.current = { adjust: props.backgroundAdjust, ...snapshot() };
  };

  return {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (!active) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      restart();
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      if (!active || !pointers.current.has(e.pointerId) || !start.current)
        return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = snapshot();
      const s = start.current;
      const zoom =
        s.dist > 0 && now.dist > 0
          ? s.adjust.zoom * (now.dist / s.dist)
          : s.adjust.zoom;
      props.dispatch(
        {
          type: "background-adjust",
          adjust: {
            zoom,
            offsetX: s.adjust.offsetX + (now.cx - s.cx) / props.scale,
            offsetY: s.adjust.offsetY + (now.cy - s.cy) / props.scale,
          },
        },
        "background",
      );
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      pointers.current.delete(e.pointerId);
      restart();
    },
    onWheel(e: WheelEvent<HTMLDivElement>) {
      if (!active || !props.backgroundAdjust) return;
      const a = props.backgroundAdjust;
      props.dispatch(
        {
          type: "background-adjust",
          adjust: { ...a, zoom: a.zoom * Math.exp(-e.deltaY * 0.0015) },
        },
        "background",
      );
    },
  };
}
