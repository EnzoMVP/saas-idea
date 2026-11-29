// Erros do servidor (páginas, rotas de API, ações) vão para `error_events`; o worker manda o resumo por e-mail ao
// dono a cada 10 min (spec §9). Só no runtime Node (o banco não roda no Edge).
import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordError } = await import("@capaki/orders");
  const path = request.path.split("?")[0] ?? request.path;
  await recordError({
    source: "web",
    location: `${request.method} ${context.routePath || path} (${context.routeType})`,
    error: err,
  });
};
