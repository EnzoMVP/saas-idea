"use client";
// Cena 3D do caderno wire-o (carregada sob demanda). frameloop="demand": só redesenha ao interagir,
// animar ou trocar textura. Unidade da cena: 1 = 100 mm.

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
import type { Preview3DProps } from "@/components/editor/contract";
import {
  type BookDims,
  bookDims,
  bookmarkDims,
  elasticDims,
  envelopeDims,
  OPEN_ANGLE,
} from "./book-geometry";
import {
  pageEdgeTexture,
  useCoverTexture,
  useSpreadTextures,
} from "./textures";

const U = 0.01; // mm → unidades da cena

export interface SceneProps extends Preview3DProps {
  open: boolean;
  onToggle: () => void;
  maxTexturePx: number;
}

function Rings({
  dims,
  color,
}: {
  dims: ReturnType<typeof bookDims>;
  color: string;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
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
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        metalness: 0.85,
        roughness: 0.28,
      }),
    [color],
  );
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
  }, [dims, strands]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, count]}
      castShadow={false}
    />
  );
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

/** Envelope canguru por dentro da capa da frente: bolso com a borda de cima marcada. */
function Envelope({ dims, color }: { dims: BookDims; color: string }) {
  const e = envelopeDims(dims);
  const pocket = useColorMaterial(color, {
    roughness: 0.25,
    metalness: 0,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 0.5,
  });
  const lip = useColorMaterial(color, { roughness: 0.5 });
  if (!pocket || !lip) return null;
  // Coordenadas da capa da frente; a face de dentro fica em -z.
  const z = (dims.frontZ - dims.board / 2 - e.thickness / 2) * U;
  return (
    <group position={[e.x * U, e.y * U, z]}>
      <mesh material={pocket}>
        <boxGeometry args={[e.width * U, e.height * U, e.thickness * U]} />
      </mesh>
      <mesh position={[0, (e.height / 2 - 1) * U, -0.3 * U]} material={lip}>
        <boxGeometry args={[e.width * U, 2 * U, (e.thickness + 0.6) * U]} />
      </mesh>
    </group>
  );
}

/** Elástico paralelo à lombada: fechado abraça o caderno; aberto fica só na contracapa. */
function Elastic({
  dims,
  color,
  open,
}: {
  dims: BookDims;
  color: string;
  open: boolean;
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
      {open ? null : (
        <>
          <mesh position={[0, 0, e.z * U]} material={material}>
            <boxGeometry args={strip} />
          </mesh>
          <mesh position={[0, edgeY, 0]} material={material}>
            <boxGeometry args={edge} />
          </mesh>
          <mesh position={[0, -edgeY, 0]} material={material}>
            <boxGeometry args={edge} />
          </mesh>
        </>
      )}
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

function Book(props: SceneProps) {
  const { spec } = props;
  const invalidate = useThree((s) => s.invalidate);
  const dims = useMemo(() => bookDims(spec, props.wire), [spec, props.wire]);
  const accessories = props.accessories;
  const onUpdate = useCallback(() => invalidate(), [invalidate]);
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
  const spread = useSpreadTextures(
    props.spreadImageUrl,
    dims,
    spec.bindingSide === "top",
    props.maxTexturePx,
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
      new THREE.MeshStandardMaterial({
        map: spread?.left ?? null,
        color: "#ffffff",
        roughness: 0.9,
        envMapIntensity: 0.2,
      }),
    ];
  }, [front, spread, coverEdge]);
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
  useEffect(
    () => () => {
      for (const m of [...frontMaterials, ...backMaterials, ...blockMaterials])
        m.dispose();
    },
    [frontMaterials, backMaterials, blockMaterials],
  );

  // Animação de abrir: giro da capa em volta do eixo dos anéis + livro recentralizado.
  const pivot = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const p = pivot.current;
    const b = body.current;
    if (!p || !b) return;
    const targetAngle = props.open ? OPEN_ANGLE : 0;
    const targetShift = props.open ? (dims.P / 2) * U : 0;
    p.rotation.y = THREE.MathUtils.damp(p.rotation.y, targetAngle, 5, delta);
    b.position.x = THREE.MathUtils.damp(b.position.x, targetShift, 5, delta);
    if (
      Math.abs(p.rotation.y - targetAngle) > 1e-3 ||
      Math.abs(b.position.x - targetShift) > 1e-4
    )
      invalidate();
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    // Clique de verdade (não fim de giro).
    if (e.delta > 6) return;
    e.stopPropagation();
    props.onToggle();
  };

  const coverSize: [number, number, number] = [
    dims.P * U,
    dims.L * U,
    dims.board * U,
  ];
  const bookRotationZ = spec.bindingSide === "top" ? -Math.PI / 2 : 0;
  const bottom = -(dims.block / 2 + dims.board) * U;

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
            <mesh position={[(1.5 / 2) * U, 0, 0]} material={blockMaterials}>
              <boxGeometry
                args={[dims.blockP * U, dims.blockL * U, dims.block * U]}
              />
            </mesh>
            <group ref={pivot} position={[dims.ringCenterX * U, 0, 0]}>
              <mesh
                position={[-dims.ringCenterX * U, 0, dims.frontZ * U]}
                material={frontMaterials}
              >
                <boxGeometry args={coverSize} />
              </mesh>
              {accessories?.envelopeHex ? (
                <group position={[-dims.ringCenterX * U, 0, 0]}>
                  <Envelope dims={dims} color={accessories.envelopeHex} />
                </group>
              ) : null}
            </group>
            <Rings dims={dims} color={props.wireColorHex} />
            {accessories?.elasticHex ? (
              <Elastic
                dims={dims}
                color={accessories.elasticHex}
                open={props.open}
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
        frames={1}
        resolution={256}
      />
    </>
  );
}

/** Aproxima/afasta a câmera conforme o livro abre (o aberto tem o dobro da largura). */
function CameraRig({
  open,
  width,
  depth,
  top,
}: {
  open: boolean;
  /** Arame no topo: a capa abre para trás (a profundidade dobra). */
  top: boolean;
  /** Largura (x) e profundidade (z) do livro na mesa, fechado, em unidades da cena. */
  width: number;
  depth: number;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);
  // Distância que enquadra o livro (aberto: largura dobra) com folga.
  const w = open && !top ? width * 2.15 : width;
  const d = open && top ? depth * 2.15 : depth;
  const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  const target =
    Math.max(w / 2 / Math.tan(hHalf), d / 2 / Math.tan(vHalf)) * 1.32;
  // biome-ignore lint/correctness/useExhaustiveDependencies: posição inicial, só na montagem.
  useEffect(() => {
    camera.position.set(0, target * 0.78, target * 0.62);
    camera.lookAt(0, 0, 0);
    invalidate();
  }, [camera]);
  useFrame((_, delta) => {
    const len = camera.position.length();
    const next = THREE.MathUtils.damp(len, target, 4, delta);
    if (Math.abs(next - len) > 1e-4) {
      camera.position.setLength(next);
      invalidate();
    }
  });
  return null;
}

export default function Scene(props: SceneProps) {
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
      <Book {...props} />
      <CameraRig
        open={props.open}
        width={props.spec.trimWidth * U}
        depth={props.spec.trimHeight * U}
        top={top}
      />
      <OrbitControls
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
