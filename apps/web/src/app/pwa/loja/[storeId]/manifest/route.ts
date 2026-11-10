// GET /pwa/loja/{storeId}/manifest: o painel instalado com o nome e a foto da loja (spec §6.1).
// Toque no ícone → abre direto o painel (/painel).
import { baseManifest, manifestResponse } from "@/app/pwa/manifest/base";
import { loadStoreApp, storeIconUrl } from "@/lib/pwa/store-app";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/pwa/loja/[storeId]/manifest">,
) {
  const { storeId } = await ctx.params;
  const base = baseManifest();
  const store = await loadStoreApp(storeId);
  if (!store) return manifestResponse(base);
  return manifestResponse({
    ...base,
    name: store.name,
    // Nome inteiro: o celular corta no fim ("Ana Papelar..."), o que reconhece melhor que só "Ana".
    short_name: store.name,
    description: `Painel da ${store.name}: pedidos, capas e créditos.`,
    icons: [
      {
        src: storeIconUrl(store, 192),
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: storeIconUrl(store, 512),
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: storeIconUrl(store, 512, true),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  });
}
