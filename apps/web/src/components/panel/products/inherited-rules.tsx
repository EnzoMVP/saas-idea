// Quadro "Herdado do produto" nos editores de modelo pronto (§6.6): o que a cliente muda vem das
// especificações do produto; o modelo só pode deixar mais textos fixos.
import type { DesignRules } from "@capaki/domain";
import { LockIcon } from "lucide-react";
import Link from "next/link";

export function InheritedRules({
  productId,
  rules,
  fixedGroupNames,
}: {
  productId: string;
  rules: DesignRules;
  fixedGroupNames: string[];
}) {
  return (
    <section
      className="rounded-2xl border bg-card p-4 text-sm"
      data-testid="inherited-rules"
    >
      <h2 className="flex items-center gap-1.5 font-semibold">
        <LockIcon className="size-4" aria-hidden />
        Herdado do produto
      </h2>
      <ul className="mt-2 grid list-disc gap-1 pl-5 text-muted-foreground">
        <li>
          Textos:{" "}
          {rules.texts === "words"
            ? "a cliente troca só as palavras."
            : "a cliente muda tudo (texto, lugar, fonte, cor, tamanho)."}
        </li>
        <li>
          Enquadramento da capa:{" "}
          {rules.coverAdjust ? "a cliente ajusta." : "fica como você deixou."}
        </li>
        <li>
          Opções:{" "}
          {fixedGroupNames.length === 0
            ? "a cliente escolhe todas."
            : `fixas neste modelo: ${fixedGroupNames.join(", ")}.`}
        </li>
        <li>
          Aqui você pode deixar mais textos fixos (toque num texto); os fixos do
          produto continuam fixos.
        </li>
      </ul>
      <Link
        href={`/painel/produtos/${productId}#o-que-a-cliente-muda`}
        className="mt-1 inline-flex h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        Mudar nas especificações do produto
      </Link>
    </section>
  );
}
