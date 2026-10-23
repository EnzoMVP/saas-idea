// STUB — substituído pelo módulo do editor (fontes).
import "server-only";
import type { FontOption } from "@/components/editor/contract";

/** Fontes disponíveis no editor da loja (plataforma visíveis + enviadas pela vendedora). */
export async function listFontsForStore(
  _storeId: string,
): Promise<FontOption[]> {
  return [
    {
      id: "platform:great-vibes",
      family: "Great Vibes",
      category: "manuscritas",
      url: "",
    },
    {
      id: "platform:poppins",
      family: "Poppins",
      category: "modernas",
      url: "",
    },
    {
      id: "platform:playfair",
      family: "Playfair Display",
      category: "elegantes",
      url: "",
    },
  ];
}
