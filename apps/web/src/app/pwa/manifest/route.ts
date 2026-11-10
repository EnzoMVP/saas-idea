// GET /pwa/manifest: manifest padrão do PWA (fora do painel de uma loja).
import { baseManifest, manifestResponse } from "./base";

export function GET() {
  return manifestResponse(baseManifest());
}
