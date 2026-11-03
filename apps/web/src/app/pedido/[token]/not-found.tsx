import { PackageSearch } from "lucide-react";
import { StatusPage } from "@/components/status/status-page";

export default function OrderNotFound() {
  return (
    <StatusPage icon={PackageSearch} title="Pedido não encontrado">
      Confira se o link está completo. Se o pedido foi encerrado há muito tempo,
      ele pode ter sido apagado; fale com a loja onde você comprou.
    </StatusPage>
  );
}
