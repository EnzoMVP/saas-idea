// Pool de Web Workers single-thread com oxipng. Paralelismo sem SharedArrayBuffer (sem COOP/COEP, que
// quebrariam Turnstile, Mercado Pago e o popup do Google). Ver docs/pesquisa-tecnica.md §8.

type Pending = {
  resolve: (data: ArrayBuffer) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

/** Uma imagem que demora mais que isso é enviada sem otimizar. */
const TIMEOUT_MS = 90_000;

export class OxipngPool {
  #workers: Worker[] = [];
  #idle: Worker[] = [];
  #queue: (() => void)[] = [];
  #pending = new Map<number, Pending>();
  #seq = 0;

  constructor(readonly size: number) {}

  #spawn(): Worker {
    const worker = new Worker(new URL("./oxipng.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (
      e: MessageEvent<{ id: number; data?: ArrayBuffer; error?: string }>,
    ) => {
      const p = this.#pending.get(e.data.id);
      if (!p) return;
      this.#pending.delete(e.data.id);
      clearTimeout(p.timer);
      if (e.data.data) p.resolve(e.data.data);
      else p.reject(new Error(e.data.error ?? "oxipng falhou"));
    };
    this.#workers.push(worker);
    return worker;
  }

  async #acquire(): Promise<Worker> {
    const idle = this.#idle.pop();
    if (idle) return idle;
    if (this.#workers.length < this.size) return this.#spawn();
    return new Promise((resolve) => {
      this.#queue.push(() => {
        const w = this.#idle.pop();
        if (w) resolve(w);
      });
    });
  }

  #release(worker: Worker) {
    this.#idle.push(worker);
    this.#queue.shift()?.();
  }

  /**
   * Otimiza sem perda. Devolve o menor entre o original e o otimizado; em erro/timeout devolve o
   * original (o upload nunca trava por causa da otimização).
   */
  async optimise(png: Uint8Array): Promise<Uint8Array> {
    const worker = await this.#acquire();
    const id = ++this.#seq;
    const copy = png.slice().buffer as ArrayBuffer;
    try {
      const out = await new Promise<ArrayBuffer>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.#pending.delete(id);
          reject(new Error("timeout"));
        }, TIMEOUT_MS);
        this.#pending.set(id, { resolve, reject, timer });
        worker.postMessage({ id, data: copy }, [copy]);
      });
      this.#release(worker);
      return out.byteLength < png.byteLength ? new Uint8Array(out) : png;
    } catch {
      // Worker possivelmente travado: descarta e segue com o original.
      worker.terminate();
      this.#workers = this.#workers.filter((w) => w !== worker);
      this.#queue.shift()?.();
      return png;
    }
  }

  destroy() {
    for (const w of this.#workers) w.terminate();
    this.#workers = [];
    this.#idle = [];
  }
}

/** Tamanho do pool: min(núcleos − 1, 4) no computador; 2 em aparelhos fracos. */
export function poolSize(): number {
  const cores = navigator.hardwareConcurrency || 2;
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  if (memory !== undefined && memory <= 4) return 2;
  return Math.max(1, Math.min(cores - 1, 4));
}
