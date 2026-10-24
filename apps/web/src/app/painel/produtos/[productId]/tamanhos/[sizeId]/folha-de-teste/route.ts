// Folha de teste de calibração (spec §3.6) do gabarito de um tamanho.
import { schema, withStore } from "@capaki/db";
import { renderTestSheetPdf } from "@capaki/print-engine/pdf";
import { and, eq } from "drizzle-orm";
import { requireSeller } from "@/lib/auth/session";
import { slugify } from "@/lib/panel/slug";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/painel/produtos/[productId]/tamanhos/[sizeId]/folha-de-teste">,
) {
  const { productId, sizeId } = await ctx.params;
  const { store } = await requireSeller();
  const [row] = await withStore(store.id, (tx) =>
    tx
      .select({
        spec: schema.productSizes.printSpec,
        label: schema.productSizes.label,
        productName: schema.products.name,
      })
      .from(schema.productSizes)
      .innerJoin(
        schema.products,
        eq(schema.products.id, schema.productSizes.productId),
      )
      .where(
        and(
          eq(schema.productSizes.id, sizeId),
          eq(schema.productSizes.productId, productId),
        ),
      ),
  );
  if (!row) return new Response("Tamanho não encontrado", { status: 404 });

  const pdf = await renderTestSheetPdf(row.spec);
  const fileName = `folha-de-teste-${slugify(`${row.productName}-${row.label}`) || "gabarito"}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${fileName}"`,
      "cache-control": "private, no-store",
    },
  });
}
