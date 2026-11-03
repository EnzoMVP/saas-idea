import { cn } from "cn";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { StatusPage } from "@/components/status/status-page";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <StatusPage
      icon={SearchX}
      title="Página não encontrada"
      actions={
        <Link
          href="/"
          className={cn(buttonVariants(), "h-12 rounded-xl text-[15px]")}
        >
          Ir para o início
        </Link>
      }
    >
      O endereço pode estar errado ou a página saiu do ar. Confira o link que
      você recebeu.
    </StatusPage>
  );
}
