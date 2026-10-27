// Web Worker: otimiza PNG sem perda com oxipng (WASM, uma thread — dispensa COOP/COEP).
// Mensagem de entrada: { id, data: ArrayBuffer } (transferido). Saída: { id, data } ou { id, error }.
import init, { optimise } from "@jsquash/oxipng/codec/pkg/squoosh_oxipng.js";

const ready = init();

self.onmessage = async (
  event: MessageEvent<{ id: number; data: ArrayBuffer }>,
) => {
  const { id, data } = event.data;
  try {
    await ready;
    // level 2 (recomendado), sem entrelaçar, optimiseAlpha=false → pixels idênticos.
    const out = optimise(new Uint8Array(data), 2, false, false);
    const buffer = out.buffer.slice(
      out.byteOffset,
      out.byteOffset + out.byteLength,
    ) as ArrayBuffer;
    (self as unknown as Worker).postMessage({ id, data: buffer }, [buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
