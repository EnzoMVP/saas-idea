// Planilha com todos os pedidos da loja (§7). CSV para o Excel em português (BOM, ";").
import { exportOrdersCsv, ordersCsvFileName } from "@capaki/orders";
import { requireSeller } from "@/lib/auth/session";

export async function GET(): Promise<Response> {
  const { store } = await requireSeller();
  const csv = await exportOrdersCsv(store.id);
  const fileName = ordersCsvFileName(store.slug, new Date());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
