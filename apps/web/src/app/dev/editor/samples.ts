// Fundos de exemplo gerados no navegador (PNG via canvas → blob URL): sem arquivos binários no repositório.
import type { ImageRef } from "@/components/editor";

export interface Sample {
  id: string;
  name: string;
  width: number;
  height: number;
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function flowers(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#fde2e4");
  g.addColorStop(0.5, "#fff1e6");
  g.addColorStop(1, "#e2ece9");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = rng(7);
  const palette = ["#f4a6b5", "#e98ca0", "#fbc4ab", "#b5d6c3", "#cdb4db"];
  for (let i = 0; i < 70; i++) {
    const x = r() * w;
    const y = r() * h;
    const size = (0.03 + r() * 0.06) * w;
    const color = palette[i % palette.length] ?? "#f4a6b5";
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + r();
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.ellipse(
        x + Math.cos(a) * size * 0.6,
        y + Math.sin(a) * size * 0.6,
        size * 0.55,
        size * 0.32,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.fillStyle = "#f6d365";
    ctx.arc(x, y, size * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function watercolor(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f7f3ee";
  ctx.fillRect(0, 0, w, h);
  const r = rng(42);
  const colors = ["#a8dadc", "#457b9d", "#f1c0e8", "#cfbaf0", "#90dbf4"];
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = (0.15 + r() * 0.3) * w;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `${colors[i % colors.length]}aa`);
    g.addColorStop(1, `${colors[i % colors.length]}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}

function bears(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#cfe8f3";
  ctx.fillRect(0, 0, w, h);
  const step = w / 4;
  for (let y = step / 2; y < h; y += step) {
    for (let x = step / 2; x < w; x += step) {
      const s = step * 0.28;
      ctx.fillStyle = "#b08968";
      for (const [dx, dy] of [
        [-0.7, -0.7],
        [0.7, -0.7],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x + dx * s, y + dy * s, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3b2f2f";
      for (const dx of [-0.35, 0.35]) {
        ctx.beginPath();
        ctx.arc(x + dx * s, y - 0.1 * s, s * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export const SAMPLES: Sample[] = [
  {
    id: "sample-flores",
    name: "Flores (alta)",
    width: 2100,
    height: 2900,
    paint: flowers,
  },
  {
    id: "sample-aquarela",
    name: "Aquarela",
    width: 1700,
    height: 2300,
    paint: watercolor,
  },
  {
    id: "sample-ursinhos",
    name: "Ursinhos (baixa)",
    width: 520,
    height: 720,
    paint: bears,
  },
];

/** Gera os PNGs e devolve as referências (key = id da arte). */
export async function generateSamples(): Promise<Record<string, ImageRef>> {
  const out: Record<string, ImageRef> = {};
  for (const s of SAMPLES) {
    const canvas = document.createElement("canvas");
    canvas.width = s.width;
    canvas.height = s.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    s.paint(ctx, s.width, s.height);
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, "image/png"),
    );
    if (!blob) continue;
    out[s.id] = {
      url: URL.createObjectURL(blob),
      pixelSize: { width: s.width, height: s.height },
    };
  }
  return out;
}

/** "Upload" local: blob URL + tamanho real da imagem. */
export async function fakeUpload(
  file: File,
): Promise<{ uploadId: string; image: ImageRef }> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  await new Promise((r) => setTimeout(r, 400));
  return {
    uploadId: `upload-${Date.now().toString(36)}`,
    image: {
      url,
      pixelSize: { width: img.naturalWidth, height: img.naturalHeight },
    },
  };
}
