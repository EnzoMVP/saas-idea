import { describe, expect, it } from "vitest";
import type { AnalyzedItem } from "./analyze";
import {
  HttpStatusError,
  runBulkUpload,
  sha256Hex,
  withRetry,
} from "./bulk-upload";
import type { UploadSource } from "./sources";

const png = (seed: number) =>
  Uint8Array.from([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    seed,
    1,
    2,
    3,
  ]);

const item = (
  name: string,
  bytes: Uint8Array,
  error: string | null = null,
): AnalyzedItem => {
  const source: UploadSource = {
    id: name,
    fileName: name,
    path: name,
    size: bytes.length,
    contentType: "image/png",
    read: async () => bytes,
    readHead: async () => bytes,
  };
  return {
    source,
    pixelSize: { width: 1, height: 1 },
    dpi: [],
    lowDpi: [],
    error,
  };
};

/** Servidor falso: guarda chamadas, deduplica por sha, falha PUTs sob demanda. */
function fakeServer(
  opts: {
    existingShas?: string[];
    failPuts?: Record<string, number>;
    expirePutOnce?: string;
  } = {},
) {
  const calls: { path: string; body: unknown }[] = [];
  const puts: Record<string, number> = {};
  const uploadedBytes: Record<string, number> = {};
  let expired = false;
  const existing = new Set(opts.existingShas ?? []);
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("https://s3/")) {
      const name = url.slice("https://s3/".length).split("?")[0] ?? "";
      puts[name] = (puts[name] ?? 0) + 1;
      if (opts.expirePutOnce === name && !expired) {
        expired = true;
        return new Response("", { status: 403 });
      }
      if ((opts.failPuts?.[name] ?? 0) >= puts[name])
        return new Response("", { status: 500 });
      uploadedBytes[name] = (init?.body as Blob | undefined)?.size ?? 0;
      return new Response("", { status: 200 });
    }
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ path: url, body });
    if (url === "/api/uploads/batches")
      return Response.json({ batchId: "b1" }, { status: 201 });
    if (url === "/api/uploads/arts") {
      const f = body.files[0];
      if (existing.has(f.sha256))
        return Response.json({
          results: [
            {
              clientId: f.clientId,
              artId: `art-${f.fileName}`,
              status: "duplicate",
            },
          ],
        });
      return Response.json({
        results: [
          {
            clientId: f.clientId,
            artId: `art-${f.fileName}`,
            status: "upload",
            uploadUrl: `https://s3/${f.fileName}?sig=${calls.length}`,
            headers: { "Content-Type": "image/png" },
          },
        ],
      });
    }
    if (url === "/api/uploads/arts/complete")
      return Response.json({
        results: body.artIds.map((artId: string) => ({ artId, ok: true })),
      });
    if (url.endsWith("/finish")) return Response.json({ ok: true });
    return new Response("?", { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, calls, puts, uploadedBytes };
}

describe("sha256Hex", () => {
  it("hash hexadecimal de 64 caracteres", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("withRetry", () => {
  it("repete 5xx e desiste de 4xx na hora", async () => {
    let n = 0;
    await expect(
      withRetry(
        async () => {
          n++;
          if (n < 3) throw new HttpStatusError(503, "fora");
          return "ok";
        },
        { backoffMs: 0 },
      ),
    ).resolves.toBe("ok");
    expect(n).toBe(3);
    let m = 0;
    await expect(
      withRetry(
        async () => {
          m++;
          throw new HttpStatusError(400, "inválido");
        },
        { backoffMs: 0 },
      ),
    ).rejects.toThrow("inválido");
    expect(m).toBe(1);
  });
});

describe("runBulkUpload", () => {
  it("envia, deduplica, otimiza, tenta de novo, renova URL vencida e fecha o lote", async () => {
    const dup = png(9);
    const server = fakeServer({
      existingShas: [await sha256Hex(dup)],
      failPuts: { "b.png": 2 },
      expirePutOnce: "c.png",
    });
    const progress: number[] = [];
    const result = await runBulkUpload(
      [
        item("a.png", png(1)),
        item("b.png", png(2)),
        item("c.png", png(3)),
        item("repetida.png", dup),
        item("quebrada.png", png(4), "Não conseguimos ler esta imagem"),
      ],
      {
        usage: "cover",
        themeIds: ["t1"],
        skipped: [{ fileName: "leia-me.txt", reason: "Formato não suportado" }],
        optimiser: { optimise: async (b) => b.subarray(0, 10) },
        fetchImpl: server.fetchImpl,
        backoffMs: 0,
        onProgress: (p) => progress.push(p.sent),
      },
    );
    expect(result).toMatchObject({
      phase: "done",
      batchId: "b1",
      total: 4,
      sent: 4,
      duplicates: 1,
      failed: [],
    });
    expect(result.bytesSaved).toBe(2 * 3);
    expect(server.puts).toEqual({ "a.png": 1, "b.png": 3, "c.png": 2 });
    expect(server.uploadedBytes["a.png"]).toBe(10);
    expect(Math.max(...progress)).toBe(4);
    const batch = server.calls.find((c) => c.path === "/api/uploads/batches");
    expect(batch?.body).toEqual({
      source: "browser",
      usage: "cover",
      themeIds: ["t1"],
    });
    const finish = server.calls.find((c) => c.path.endsWith("/finish"));
    expect(
      (finish?.body as { skipped: { fileName: string }[] } | undefined)?.skipped
        .map((s) => s.fileName)
        .sort(),
    ).toEqual(["leia-me.txt", "quebrada.png", "repetida.png"].sort());
  });

  it("registra falha definitiva sem travar os outros arquivos", async () => {
    const server = fakeServer({ failPuts: { "x.png": 99 } });
    const result = await runBulkUpload(
      [item("x.png", png(1)), item("y.png", png(2))],
      {
        usage: "back",
        themeIds: [],
        skipped: [],
        fetchImpl: server.fetchImpl,
        backoffMs: 0,
        retries: 2,
      },
    );
    expect(result.sent).toBe(1);
    expect(result.failed).toEqual([
      { fileName: "x.png", error: "Armazenamento respondeu 500" },
    ]);
  });

  it("cancelar interrompe sem fechar o lote", async () => {
    const server = fakeServer();
    const ac = new AbortController();
    ac.abort();
    const result = await runBulkUpload([item("a.png", png(1))], {
      usage: "cover",
      themeIds: [],
      skipped: [],
      fetchImpl: server.fetchImpl,
      backoffMs: 0,
      signal: ac.signal,
    }).catch((e: Error) => e.message);
    expect(result).toBe("Envio cancelado.");
    expect(server.calls.some((c) => c.path.endsWith("/finish"))).toBe(false);
  });
});
