// Envio de fonte .ttf/.otf pela vendedora (privada da loja). multipart/form-data:
//   file: arquivo; license: "on" (obrigatório); family?: nome a exibir.
// Responde 201 { font: FontOption } ou 4xx { error } com mensagem em PT-BR.
import { schema, withStore } from "@capaki/db";
import { keys, putObject } from "@capaki/storage";
import { revalidatePath } from "next/cache";
import { requireSeller } from "@/lib/auth/session";
import { fontFileUrl } from "@/lib/fonts/ids";
import { fontExtension, inspectFontBytes } from "@/lib/fonts/validate";

const fail = (error: string, status = 422) =>
  Response.json({ error }, { status });

export async function POST(request: Request) {
  const { store } = await requireSeller();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Envio inválido.", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail("Escolha um arquivo de fonte.");
  if (form.get("license") !== "on")
    return fail(
      "Confirme que você tem licença para usar esta fonte em produtos vendidos.",
    );
  const ext = fontExtension(file.name);
  if (!ext) return fail("Envie um arquivo .ttf ou .otf.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspection = inspectFontBytes(bytes);
  if (!inspection.ok) return fail(inspection.error);

  const typed = String(form.get("family") ?? "")
    .trim()
    .slice(0, 60);
  const family = typed || inspection.family;
  const id = crypto.randomUUID();
  const fileKey = keys.font(store.id, id, ext);
  await putObject(fileKey, bytes, ext === "otf" ? "font/otf" : "font/ttf");

  const [row] = await withStore(store.id, (tx) =>
    tx
      .insert(schema.fonts)
      .values({
        id,
        storeId: store.id,
        family,
        source: "upload",
        category: null,
        fileKey,
        licenseConfirmed: true,
      })
      .returning(),
  );
  if (!row) return fail("Não foi possível salvar a fonte.", 500);
  revalidatePath("/painel/loja/fontes");
  return Response.json(
    {
      font: {
        id: row.id,
        family: row.family,
        category: null,
        url: fontFileUrl(row.id, {
          storeId: store.id,
          version: row.createdAt.getTime().toString(36),
        }),
      },
    },
    { status: 201 },
  );
}
