import { CREDIT_PACKS, packUnitPriceDisplayCents } from "@capaki/domain";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatBRL } from "./money";
import { SectionHeading } from "./primitives";

export interface FaqItem {
  q: string;
  /** Texto puro (usado no JSON-LD). */
  a: string;
  /** Versão rica opcional para a página. */
  rich?: ReactNode;
}

function lowestUnitPriceCents(): number {
  return Math.min(...CREDIT_PACKS.map(packUnitPriceDisplayCents));
}

export function faqItems(brand: string): FaqItem[] {
  return [
    {
      q: "Como a cliente me paga?",
      a: `Direto com você, do jeito que você já faz: Pix, cartão na maquininha, dinheiro. O pagamento e a entrega são combinados entre você e a cliente e não passam pela ${brand}. Não ficamos com porcentagem das suas vendas.`,
    },
    {
      q: "Preciso ter CNPJ?",
      a: "Não. Você cria a loja com seu e-mail ou conta Google e assina o plano com o cartão no seu nome.",
    },
    {
      q: "Qual impressora eu preciso?",
      a: "A mesma que você já usa. O PDF sai em A4 ou A3 com as peças posicionadas e em alta resolução: serve para jato de tinta (inclusive as de tanque), laser colorida ou gráfica. Antes de começar, você imprime uma folha de teste para conferir as medidas.",
    },
    {
      q: "Quanto custa?",
      a: `É um plano mensal: você escolhe quantos créditos recebe por mês e cria a loja logo depois da assinatura. Cada produto personalizado aprovado usa 1 crédito, a partir de ${formatBRL(lowestUnitPriceCents())} por produto. A cobrança é no cartão de crédito, pelo Mercado Pago, todo mês na mesma data, e os créditos que sobram continuam com você no mês seguinte. Sem fidelidade: cancele quando quiser.`,
    },
    {
      q: "O que acontece se meus créditos acabarem?",
      a: "Nada se perde. Os pedidos novos ficam em espera e entram para aprovação, na ordem em que chegaram, quando chegam os créditos do mês seguinte ou quando você sobe de plano: subir vale na hora, você paga só a diferença pelos dias que faltam e a diferença de créditos entra na mesma hora. Para não acumular, a loja pausa novos pedidos depois de 10 itens em espera.",
    },
    {
      q: "Qual a diferença entre modelo pronto e faça você mesmo?",
      a: "No modelo pronto, a cliente parte de um modelo seu e personaliza em cima: nome, fontes, cor do arame, miolo, envelope canguru, sempre entre as opções que você cadastrou. No faça você mesmo, ela monta do zero: escolhe qualquer capa da sua biblioteca ou sobe a própria foto para a capa. Miolo, envelope canguru e as demais opções são sempre os seus materiais.",
    },
    {
      q: "Meus modelos ficam visíveis para outras vendedoras?",
      a: "Nunca. Seus modelos, capas, materiais e fontes são privados da sua loja. Não existe vitrine de lojas: só vê os seus modelos quem recebe o seu link.",
    },
    {
      q: "Funciona com Instagram?",
      a: "Sim. Coloque o link da loja na bio ou nos stories. Se a cliente abrir pelo navegador do Instagram, a loja sugere abrir no navegador do celular para a melhor experiência.",
    },
    {
      q: "A cliente precisa criar conta?",
      a: "Não. Ela monta o pedido e só informa nome e WhatsApp no final. Você recebe o aviso e chama a cliente no WhatsApp com um toque.",
    },
    {
      q: "E se a cliente errar o nome?",
      a: "Você corrige qualquer item de graça, quantas vezes precisar, antes ou depois de aprovar. O PDF é refeito na hora.",
    },
  ];
}

export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <section
      id="duvidas"
      aria-labelledby="duvidas-title"
      className="scroll-mt-20 bg-muted/60 py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <div className="flex flex-col gap-4">
          <SectionHeading
            id="duvidas-title"
            align="left"
            title="Perguntas que toda vendedora faz"
          />
          <p className="text-sm text-muted-foreground">
            Ficou alguma dúvida? Leia os{" "}
            <Link
              href="/termos"
              prefetch={false}
              className="underline underline-offset-4"
            >
              Termos de Uso
            </Link>{" "}
            e a{" "}
            <Link
              href="/privacidade"
              prefetch={false}
              className="underline underline-offset-4"
            >
              Política de Privacidade
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-col divide-y divide-border rounded-2xl border border-border/80 bg-card">
          {items.map((item) => (
            <details
              key={item.q}
              className="faq-item group px-5 [&_summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 font-medium outline-none focus-visible:text-primary focus-visible:ring-3 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                {item.q}
                <ChevronDown
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="pb-5 text-sm leading-relaxed text-muted-foreground">
                {item.rich ?? item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
