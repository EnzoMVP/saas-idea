// Situação do tutorial guiado (spec §6.2.1): o navegador consulta para saber se a etapa já foi feita no banco.
import { getSellerSession } from "@/lib/auth/session";
import { getTourStatus } from "@/lib/panel/tour-server";

export async function GET() {
  const session = await getSellerSession();
  if (!session?.store)
    return Response.json({ error: "unauthorized" }, { status: 401 });
  const status = await getTourStatus(session.store.id);
  return Response.json(
    { status },
    { headers: { "Cache-Control": "no-store" } },
  );
}
