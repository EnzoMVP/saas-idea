import { Store } from "lucide-react";
import { StatusPage } from "@/components/status/status-page";
import { StoreBackLink } from "@/components/status/store-back-link";

/** Loja inexistente (link errado ou antigo) ou produto que saiu do ar. */
export default function StoreNotFound() {
  return (
    <StatusPage
      icon={Store}
      title="Não encontramos esta página"
      actions={<StoreBackLink />}
    >
      A loja pode ter mudado de endereço, ou este produto não está mais
      disponível. Peça o link atualizado para quem te enviou.
    </StatusPage>
  );
}
