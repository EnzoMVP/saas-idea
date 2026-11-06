"use client";
// Cena 3D do caderno wire-o (carregada sob demanda). frameloop="demand": só redesenha ao interagir,
// animar ou trocar textura. Unidade da cena: 1 = 100 mm.
// Cada clique avança um passo: abre a capa, vira cada folha especial (envelope, contracapa, calendário)
// até o miolo e, no fim, fecha o livro e volta a câmera para a capa.

import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
} from "@react-three/drei";
import {
  Canvas,
  type ThreeEvent,
  useFrame,
  useThree,
} from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { InsideLayer, Preview3DProps } from "@/components/editor/contract";
import {
  type BookDims,
  bookDims,
  bookmarkDims,
  easeInOut,
  elasticDims,
  elasticWrapped,
  envelopeDims,
  flippedSheetLift,
  OPEN_ANGLE,
  SHEET_GAP_MM,
  sheetFlipped,
  sheetProfile,
  sheetRestZ,
} from "./book-geometry";
import {
  layerTexture,
  pageEdgeTexture,
  useCoverTexture,
  useEnvelopeTexture,
  useSpreadTextures,
} from "./textures";

const U = 0.01; // mm → unidades da cena
/** Segmentos da folha ao longo da largura (curva da virada). */
const SHEET_SEGMENTS = 24;
/** Duração (s) de abrir/fechar a capa e de virar uma folha. */
const COVER_SECONDS = 0.8;
const SHEET_SECONDS = 0.9;
/** Quanto a ponta da folha vai à frente da base no meio da virada (rad). */
const CURL = 1.1;

export interface SceneProps extends Preview3DProps {
  /** 0 fechado, 1 capa aberta, 1 + k com k folhas especiais viradas. */
  step: number;
  onAdvance: () => void;
  maxTexturePx: number;
}

/** Progresso (0..1, já suavizado) da capa abrindo, escrito pelo livro e lido pela câmera. */
type Progress = { current: number };

function Rings({ dims, color }: { dims: BookDims; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  // Wire-o: dois fios por laço; espiral: um fio por volta, inclinado.
  const strands = useMemo(
    () => (dims.wireStyle === "spiral" ? [0] : [-1, 1]),
    [dims.wireStyle],
  );
  const count = dims.loops.length * strands.length;
  const geometry = useMemo(() => {
    // Um laço (anel fechado) no plano xz, perpendicular à lombada.
    const g = new THREE.TorusGeometry(
      dims.ringRadius * U,
      dims.wireRadius * U,
      8,
      40,
    );
    g.rotateX(Math.PI / 2);
    return g;
  }, [dims]);
  // Material fixo; a cor muda no lugar. Trocar o material recriaria a malha sem as posições dos anéis.
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.28 }),
    [],
  );
  useEffect(() => {
    material.color.set(color);
    invalidate();
  }, [material, color, invalidate]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a malha é recriada quando geometry/count mudam.
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    let i = 0;
    for (const y of dims.loops) {
      for (const s of strands) {
        m.makeRotationX(dims.coilTilt);
        m.setPosition(
          dims.ringCenterX * U,
          (y + (s * dims.strandGap) / 2) * U,
          0,
        );
        mesh.setMatrixAt(i++, m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [dims, strands, geometry, count, invalidate]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, count]}
      castShadow={false}
    />
  );
}

/** Frente e verso de uma folha: o verso divide as posições/normais e tem o u espelhado. */
function sheetGeometries(dims: BookDims) {
  const front = new THREE.PlaneGeometry(
    dims.blockP * U,
    dims.blockL * U,
    SHEET_SEGMENTS,
    1,
  );
  const back = new THREE.BufferGeometry();
  back.setIndex(front.index);
  back.setAttribute("position", front.getAttribute("position"));
  back.setAttribute("normal", front.getAttribute("normal"));
  const uv = (front.getAttribute("uv") as THREE.BufferAttribute).clone();
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  back.setAttribute("uv", uv);
  return { front, back };
}

function bendSheet(
  geometry: THREE.BufferGeometry,
  dims: BookDims,
  restZ: number,
  angle: number,
  curl: number,
) {
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
  const profile = sheetProfile(dims, restZ, angle, curl, SHEET_SEGMENTS);
  const halfL = (dims.blockL / 2) * U;
  profile.forEach(([x, z], ix) => {
    pos.setXYZ(ix, x * U, halfL, z * U);
    pos.setXYZ(SHEET_SEGMENTS + 1 + ix, x * U, -halfL, z * U);
  });
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

/** Aproxima de `target` a passo constante. */
function approach(value: number, target: number, step: number): number {
  return value < target
    ? Math.min(target, value + step)
    : Math.max(target, value - step);
}

/** Material simples de cor sólida (descartado ao trocar a cor). */
function useColorMaterial(
  color: string | null | undefined,
  params: THREE.MeshStandardMaterialParameters,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: params são constantes de cada acessório.
  const material = useMemo(
    () =>
      color
        ? new THREE.MeshStandardMaterial({
            ...params,
            color: new THREE.Color(color),
          })
        : null,
    [color],
  );
  useEffect(() => () => material?.dispose(), [material]);
  return material;
}

/**
 * Envelope canguru por dentro da capa da frente: bolso com a borda de cima marcada. Estampado: a arte
 * da vendedora vai na face que a cliente vê ao abrir (-z, a de dentro da capa).
 */
function Envelope({
  dims,
  color,
  art,
}: {
  dims: BookDims;
  color: string;
  art: THREE.Texture | null;
}) {
  const e = envelopeDims(dims);
  const pocket = useColorMaterial(color, {
    roughness: 0.25,
    metalness: 0,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 0.5,
  });
  const lip = useColorMaterial(color, { roughness: 0.5 });
  const printed = useMemo(
    () =>
      art ? new THREE.MeshStandardMaterial({ map: art, roughness: 0.6 }) : null,
    [art],
  );
  useEffect(() => () => printed?.dispose(), [printed]);
  // Ordem das faces do BoxGeometry: +x, -x, +y, -y, +z, -z.
  const faces = useMemo(
    () =>
      printed && lip ? [lip, lip, lip, lip, lip, printed] : (pocket ?? null),
    [printed, lip, pocket],
  );
  if (!faces || !lip) return null;
  // Coordenadas da capa da frente; a face de dentro fica em -z.
  const z = (dims.frontZ - dims.board / 2 - e.thickness / 2) * U;
  return (
    <group position={[e.x * U, e.y * U, z]}>
      <mesh material={faces}>
        <boxGeometry args={[e.width * U, e.height * U, e.thickness * U]} />
      </mesh>
      <mesh
        position={[0, (e.height / 2 - 1) * U, -e.lipInset * U]}
        material={lip}
      >
        <boxGeometry args={[e.width * U, 2 * U, e.lipThickness * U]} />
      </mesh>
    </group>
  );
}

/**
 * Elástico paralelo à lombada: a faixa de trás fica sempre na contracapa; a da frente e as dobras
 * (`wrapRef`) só aparecem com a capa fechada — o livro mostra/esconde a cada quadro (`elasticWrapped`).
 */
function Elastic({
  dims,
  color,
  wrapRef,
}: {
  dims: BookDims;
  color: string;
  wrapRef: React.RefObject<THREE.Group | null>;
}) {
  const e = elasticDims(dims);
  const material = useColorMaterial(color, { roughness: 0.75 });
  if (!material) return null;
  const strip: [number, number, number] = [
    e.width * U,
    e.length * U,
    e.thickness * U,
  ];
  const edge: [number, number, number] = [
    e.width * U,
    e.thickness * U,
    e.edgeHeight * U,
  ];
  const edgeY = (e.length / 2 - e.thickness / 2) * U;
  return (
    <group position={[e.x * U, 0, 0]}>
      <mesh position={[0, 0, -e.z * U]} material={material}>
        <boxGeometry args={strip} />
      </mesh>
      <group ref={wrapRef}>
        <mesh position={[0, 0, e.z * U]} material={material}>
          <boxGeometry args={strip} />
        </mesh>
        <mesh position={[0, edgeY, 0]} material={material}>
          <boxGeometry args={edge} />
        </mesh>
        <mesh position={[0, -edgeY, 0]} material={material}>
          <boxGeometry args={edge} />
        </mesh>
      </group>
    </group>
  );
}

/** Marca-página: fita de cetim saindo por baixo do miolo até a mesa. */
function Bookmark({ dims, color }: { dims: BookDims; color: string }) {
  const b = bookmarkDims(dims);
  const material = useColorMaterial(color, {
    roughness: 0.35,
    envMapIntensity: 0.6,
  });
  if (!material) return null;
  return (
    <mesh
      position={[b.x * U, b.y * U, b.z * U]}
      rotation={[b.tilt, 0, 0]}
      material={material}
    >
      <boxGeometry args={[b.width * U, b.length * U, b.thickness * U]} />
    </mesh>
  );
}

function Book(props: SceneProps & { opened: Progress }) {
  const { spec, step } = props;
  const invalidate = useThree((s) => s.invalidate);
  const dims = useMemo(() => bookDims(spec, props.wire), [spec, props.wire]);
  const accessories = props.accessories;
  const top = spec.bindingSide === "top";
  const onUpdate = useCallback(() => invalidate(), [invalidate]);
  // A lista chega nova a cada render da tela; a chave evita refazer texturas à toa.
  const layersKey = JSON.stringify(props.insideLayers ?? []);
  const layers = useMemo(
    () => JSON.parse(layersKey) as InsideLayer[],
    [layersKey],
  );
  const hasLayers = layers.length > 0;
  const front = useCoverTexture({
    ...props,
    side: "front",
    dims,
    maxPx: props.maxTexturePx,
    onUpdate,
  });
  const design = useMemo(
    () =>
      props.backCover
        ? { ...props.design, backCover: props.backCover }
        : props.design,
    [props.design, props.backCover],
  );
  const back = useCoverTexture({
    ...props,
    design,
    side: "back",
    dims,
    maxPx: props.maxTexturePx,
    onUpdate,
  });
  // Contracapa como folha de dentro: mesma arte, lombada à esquerda.
  const backPage = useCoverTexture({
    ...props,
    design,
    side: "back",
    mount: "front",
    enabled: layers.some((l) => l.kind === "back_cover"),
    dims,
    maxPx: props.maxTexturePx,
    onUpdate,
  });
  const spread = useSpreadTextures(
    props.spreadImageUrl,
    dims,
    top,
    props.maxTexturePx,
    onUpdate,
  );
  const envelopeArt = useEnvelopeTexture(
    props.accessories?.envelopeImageUrl,
    top,
    onUpdate,
  );
  const edges = useMemo(
    () => ({ v: pageEdgeTexture(true), h: pageEdgeTexture(false) }),
    [],
  );
  useEffect(
    () => () => {
      edges.v.dispose();
      edges.h.dispose();
    },
    [edges],
  );
  const drawn = useMemo(
    () =>
      layers.map((l) =>
        l.kind === "back_cover"
          ? null
          : layerTexture(l.kind, dims, top, props.maxTexturePx),
      ),
    [layers, dims, top, props.maxTexturePx],
  );
  useEffect(
    () => () => {
      for (const t of drawn) t?.dispose();
    },
    [drawn],
  );

  const coverEdge = spec.coverType === "flexible" ? "#e9e4dc" : "#d8cfc2";
  const frontMaterials = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({
      color: coverEdge,
      roughness: 0.8,
      envMapIntensity: 0.2,
    });
    return [
      side,
      side,
      side,
      side,
      new THREE.MeshStandardMaterial({
        map: front,
        roughness: 0.6,
        envMapIntensity: 0.2,
        color: front ? "#ffffff" : "#eeeeee",
      }),
      // Com folhas especiais, a página da esquerda do miolo fica no verso da última folha.
      new THREE.MeshStandardMaterial({
        map: hasLayers ? null : (spread?.left ?? null),
        color: hasLayers ? "#f4f1ea" : "#ffffff",
        roughness: 0.9,
        envMapIntensity: 0.2,
      }),
    ];
  }, [front, spread, coverEdge, hasLayers]);
  const backMaterials = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({
      color: coverEdge,
      roughness: 0.8,
      envMapIntensity: 0.2,
    });
    return [
      side,
      side,
      side,
      side,
      new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.9 }),
      new THREE.MeshStandardMaterial({
        map: back,
        roughness: 0.6,
        envMapIntensity: 0.2,
        color: back ? "#ffffff" : "#eeeeee",
      }),
    ];
  }, [back, coverEdge]);
  const blockMaterials = useMemo(() => {
    const sideX = new THREE.MeshStandardMaterial({
      map: edges.v,
      roughness: 0.95,
      envMapIntensity: 0.2,
    });
    const sideY = new THREE.MeshStandardMaterial({
      map: edges.h,
      roughness: 0.95,
      envMapIntensity: 0.2,
    });
    return [
      sideX,
      sideX,
      sideY,
      sideY,
      new THREE.MeshStandardMaterial({
        map: spread?.right ?? null,
        color: "#ffffff",
        roughness: 0.9,
        envMapIntensity: 0.2,
      }),
      new THREE.MeshStandardMaterial({
        color: "#fbf8f1",
        roughness: 0.95,
        envMapIntensity: 0.2,
      }),
    ];
  }, [edges, spread]);
  const sheetMaterials = useMemo(
    () =>
      layers.map((l, i) => {
        const map = l.kind === "back_cover" ? backPage : (drawn[i] ?? null);
        const last = i === layers.length - 1;
        return {
          front: new THREE.MeshStandardMaterial({
            map,
            color: map ? "#ffffff" : "#eeeeee",
            roughness: 0.85,
            envMapIntensity: 0.2,
            side: THREE.FrontSide,
          }),
          back: new THREE.MeshStandardMaterial({
            map: last ? (spread?.left ?? null) : null,
            color: last ? "#ffffff" : "#fbf8f1",
            roughness: 0.9,
            envMapIntensity: 0.2,
            side: THREE.BackSide,
          }),
        };
      }),
    [layers, drawn, backPage, spread],
  );
  useEffect(
    () => () => {
      for (const m of [
        ...frontMaterials,
        ...backMaterials,
        ...blockMaterials,
        ...sheetMaterials.flatMap((s) => [s.front, s.back]),
      ])
        m.dispose();
    },
    [frontMaterials, backMaterials, blockMaterials, sheetMaterials],
  );

  const sheets = useMemo(
    () => layers.map(() => sheetGeometries(dims)),
    [layers, dims],
  );
  useEffect(
    () => () => {
      for (const s of sheets) {
        s.front.dispose();
        s.back.dispose();
      }
    },
    [sheets],
  );

  // Progresso (0..1) da capa e de cada folha; a forma é refeita só quando muda.
  const coverF = useRef(0);
  const sheetF = useRef<number[]>([]);
  const drawnState = useRef<string[]>([]);
  const reducedMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  // Geometria nova (troca de tamanho ou de folhas): redesenha na próxima volta.
  // biome-ignore lint/correctness/useExhaustiveDependencies: dispara só quando as folhas são refeitas.
  useEffect(() => {
    drawnState.current = [];
    invalidate();
  }, [sheets, invalidate]);

  const pivot = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const elasticWrap = useRef<THREE.Group>(null);
  useFrame((_, rawDelta) => {
    const p = pivot.current;
    const b = body.current;
    if (!p || !b) return;
    const delta = Math.min(rawDelta, 0.1) * (reducedMotion ? 6 : 1);
    let moving = false;

    const coverTarget = step >= 1 ? 1 : 0;
    coverF.current = approach(
      coverF.current,
      coverTarget,
      delta / COVER_SECONDS,
    );
    if (coverF.current !== coverTarget) moving = true;
    const coverEase = easeInOut(coverF.current);
    props.opened.current = coverEase;
    p.rotation.y = OPEN_ANGLE * coverEase;
    b.position.x = (dims.P / 2) * U * coverEase;
    // Elástico: solta no início da abertura; volta a abraçar só com a capa já fechada.
    if (elasticWrap.current)
      elasticWrap.current.visible = elasticWrapped(
        coverF.current,
        coverTarget === 1,
      );

    const f = sheetF.current;
    f.length = layers.length;
    // Com envelope na capa da frente, as folhas viradas deitam por cima dele (não atravessam).
    const lift = flippedSheetLift(dims, Boolean(accessories?.envelopeHex));
    for (let i = 0; i < layers.length; i++) {
      const cur = f[i] ?? 0;
      let next: number;
      let curl: number;
      if (step === 0) {
        // Fechando: as folhas viradas vão junto com a capa, retas.
        next = Math.min(cur, coverF.current);
        curl = 0;
      } else {
        const target = sheetFlipped(i, step) ? 1 : 0;
        // Uma por vez: a capa já aberta e a anterior passando da metade.
        const free =
          target === 0 ||
          (coverF.current > 0.95 && (i === 0 || (f[i - 1] ?? 0) > 0.55));
        next = free ? approach(cur, target, delta / SHEET_SECONDS) : cur;
        curl = CURL * Math.sin(Math.PI * next);
        if (next !== target) moving = true;
      }
      f[i] = next;
      const restZ = sheetRestZ(dims, i, next, lift);
      const angle = OPEN_ANGLE * easeInOut(next);
      const key = `${angle.toFixed(5)}:${curl.toFixed(5)}:${lift}`;
      const sheet = sheets[i];
      if (sheet && drawnState.current[i] !== key) {
        drawnState.current[i] = key;
        bendSheet(sheet.front, dims, restZ, angle, curl);
      }
    }
    if (moving) invalidate();
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    // Clique de verdade (não fim de giro).
    if (e.delta > 6) return;
    e.stopPropagation();
    props.onAdvance();
  };

  const coverSize: [number, number, number] = [
    dims.P * U,
    dims.L * U,
    dims.board * U,
  ];
  const bookRotationZ = top ? -Math.PI / 2 : 0;
  const bottom = -(dims.block / 2 + dims.board) * U;
  // As folhas especiais ocupam o topo do miolo (não podem ficar acima, onde a capa fecha).
  const layersMm = layers.length * SHEET_GAP_MM;

  return (
    <>
      {/* Livro deitado na mesa: z local (espessura) vira y (para cima). */}
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <group rotation={[0, 0, bookRotationZ]}>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: objeto 3D (R3F), não elemento DOM. */}
          <group ref={body} onClick={onClick}>
            <mesh position={[0, 0, dims.backZ * U]} material={backMaterials}>
              <boxGeometry args={coverSize} />
            </mesh>
            <mesh
              position={[(1.5 / 2) * U, 0, (-layersMm / 2) * U]}
              material={blockMaterials}
            >
              <boxGeometry
                args={[
                  dims.blockP * U,
                  dims.blockL * U,
                  (dims.block - layersMm) * U,
                ]}
              />
            </mesh>
            {sheets.map((s, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: folhas na ordem fixa da lista.
              <group key={i}>
                <mesh
                  geometry={s.front}
                  material={sheetMaterials[i]?.front}
                  frustumCulled={false}
                />
                <mesh
                  geometry={s.back}
                  material={sheetMaterials[i]?.back}
                  frustumCulled={false}
                />
              </group>
            ))}
            <group ref={pivot} position={[dims.ringCenterX * U, 0, 0]}>
              <mesh
                position={[-dims.ringCenterX * U, 0, dims.frontZ * U]}
                material={frontMaterials}
              >
                <boxGeometry args={coverSize} />
              </mesh>
              {accessories?.envelopeHex ? (
                <group position={[-dims.ringCenterX * U, 0, 0]}>
                  <Envelope
                    dims={dims}
                    color={accessories.envelopeHex}
                    art={envelopeArt}
                  />
                </group>
              ) : null}
            </group>
            <Rings dims={dims} color={props.wireColorHex} />
            {accessories?.elasticHex ? (
              <Elastic
                dims={dims}
                color={accessories.elasticHex}
                wrapRef={elasticWrap}
              />
            ) : null}
            {accessories?.bookmarkHex ? (
              <Bookmark dims={dims} color={accessories.bookmarkHex} />
            ) : null}
          </group>
        </group>
      </group>
      <ContactShadows
        position={[0, bottom - 0.002, 0]}
        scale={Math.max(dims.P, dims.L) * U * 3.2}
        blur={2.6}
        opacity={0.42}
        far={1}
        resolution={256}
      />
    </>
  );
}

/** Direção inicial da câmera (de frente para a capa, um pouco de cima). */
const HOME_DIR = new THREE.Vector3(0, 0.78, 0.62).normalize();

/**
 * Aproxima/afasta a câmera conforme o livro abre (o aberto tem o dobro da largura) e, ao fechar,
 * volta a câmera para a capa (a menos que a cliente comece a girar).
 */
function CameraRig({
  open,
  opened,
  width,
  depth,
  top,
}: {
  open: boolean;
  /** O enquadramento acompanha a capa (fechando, só aproxima quando o livro fecha). */
  opened: Progress;
  /** Arame no topo: a capa abre para trás (a profundidade dobra). */
  top: boolean;
  /** Largura (x) e profundidade (z) do livro na mesa, fechado, em unidades da cena. */
  width: number;
  depth: number;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as THREE.EventDispatcher<{
    start: object;
  }> | null;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);
  const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  // Distância que enquadra o livro (aberto: largura dobra) com folga.
  const distance = (k: number) => {
    const w = top ? width : width * (1 + 1.15 * k);
    const d = top ? depth * (1 + 1.15 * k) : depth;
    return Math.max(w / 2 / Math.tan(hHalf), d / 2 / Math.tan(vHalf)) * 1.32;
  };
  const initial = distance(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: posição inicial, só na montagem.
  useEffect(() => {
    camera.position.set(0, initial * 0.78, initial * 0.62);
    camera.lookAt(0, 0, 0);
    invalidate();
  }, [camera]);

  const goingHome = useRef(false);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) {
      goingHome.current = true;
      invalidate();
    }
    wasOpen.current = open;
  }, [open, invalidate]);
  useEffect(() => {
    if (!controls) return;
    const stop = () => {
      goingHome.current = false;
    };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);

  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    // Abrindo, já afasta para o livro aberto; fechando, segue a capa.
    const target = distance(open ? 1 : opened.current);
    const len = camera.position.length();
    const next = THREE.MathUtils.damp(len, target, 4, delta);
    let moving = Math.abs(next - len) > 1e-4;
    if (goingHome.current) {
      dir.copy(camera.position).normalize();
      dir.lerp(HOME_DIR, 1 - Math.exp(-3.5 * delta)).normalize();
      if (dir.angleTo(HOME_DIR) < 1e-3) {
        dir.copy(HOME_DIR);
        goingHome.current = false;
      }
      camera.position.copy(dir);
      camera.lookAt(0, 0, 0);
      moving = true;
    }
    if (moving) {
      camera.position.setLength(next);
      invalidate();
    }
  });
  return null;
}

export default function Scene(props: SceneProps) {
  const opened = useRef(0);
  const size = Math.max(props.spec.trimWidth, props.spec.trimHeight) * U;
  const top = props.spec.bindingSide === "top";
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: 35, near: 0.05, far: 50, position: [0, 3, 2.4] }}
      gl={{ antialias: true, preserveDrawingBuffer: false }}
      flat
      data-testid="preview3d-canvas"
    >
      <color attach="background" args={["#f6f2ee"]} />
      <ambientLight intensity={0.75} />
      <hemisphereLight args={["#ffffff", "#d9cfc4", 0.35]} />
      <directionalLight position={[1.5, 5, 2.5]} intensity={1.05} />
      <directionalLight position={[-3, 2, -2]} intensity={0.25} />
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.2} position={[0, 4, 2]} scale={[6, 2, 1]} />
        <Lightformer intensity={1.2} position={[-4, 1, -2]} scale={[3, 3, 1]} />
        <Lightformer intensity={0.8} position={[4, 1, 2]} scale={[3, 3, 1]} />
      </Environment>
      <Book {...props} opened={opened} />
      <CameraRig
        open={props.step >= 1}
        opened={opened}
        width={props.spec.trimWidth * U}
        depth={props.spec.trimHeight * U}
        top={top}
      />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping={false}
        minDistance={size * 1.1}
        maxDistance={size * 6}
        minPolarAngle={0.05}
        maxPolarAngle={Math.PI / 2 - 0.08}
        rotateSpeed={0.8}
      />
    </Canvas>
  );
}
