// Endereço antigo de "Meus materiais" (era uma aba de Produtos): agora é seção própria do painel.
import { permanentRedirect } from "next/navigation";

export default function OldMaterialsPage() {
  permanentRedirect("/painel/materiais");
}
