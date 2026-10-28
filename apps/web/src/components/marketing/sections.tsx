import {
  ArrowRight,
  Check,
  Images,
  Lock,
  MessageCircleOff,
  Ruler,
  Smartphone,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { HeroScene } from "./hero-scene";
import { ctaClass, Scribble } from "./primitives";
import { DEMO_STORE_HREF, SIGNUP_HREF } from "./site";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="paper-grain relative overflow-hidden"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-10 pb-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pt-20 lg:pb-20">
        <div className="flex flex-col items-start gap-6">
          <h1
            id="hero-title"
            className="font-display text-[2.6rem] leading-[1.02] font-medium text-balance sm:text-6xl lg:text-[4.1rem]"
          >
            Sua cliente monta a capa.{" "}
            <span className="text-primary italic">
              Você <Scribble>só imprime.</Scribble>
            </span>
          </h1>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            Para quem vende papelaria personalizada: crie sua loja, mande o link
            no WhatsApp ou na bio do Instagram e receba cada pedido em PDF, no
            gabarito certo, pronto para a impressora. Sem montar arte e sem vai
            e vem de mensagens.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href={SIGNUP_HREF} className={ctaClass("lg")}>
              Criar minha loja grátis
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {DEMO_STORE_HREF ? (
              <Link
                href={DEMO_STORE_HREF}
                className={ctaClass("lg", "outline")}
              >
                Ver uma loja de exemplo
              </Link>
            ) : (
              <Link href="#como-funciona" className={ctaClass("lg", "outline")}>
                Ver como funciona
              </Link>
            )}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {[
              "Sem mensalidade",
              "Crédito só ao aprovar o pedido",
              "Créditos não expiram",
            ].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <Check
                  className="size-4 text-[var(--sage-deep)]"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <HeroScene />
      </div>
    </section>
  );
}

const BENEFITS = [
  {
    icon: Images,
    title: "Chega de montar arte",
    text: "Cada pedido chega com a capa pronta. Seu tempo vai para o acabamento, não para o computador.",
  },
  {
    icon: MessageCircleOff,
    title: "Sem troca infinita de mensagens",
    text: "A cliente vê como vai ficar e confere nome, fonte e opções sozinha. Nada de “é com acento?” às 23h.",
  },
  {
    icon: Ruler,
    title: "PDF no gabarito certo",
    text: "Sangria, margem de segurança e área do arame calculadas em milímetros para cada tamanho. Imprime e corta sem surpresa.",
  },
  {
    icon: Smartphone,
    title: "Funciona no celular",
    text: "Você e suas clientes usam pelo celular, sem instalar nada. No computador também.",
  },
  {
    icon: Wallet,
    title: "O pagamento é com você",
    text: "Pix, cartão ou dinheiro: você combina direto com a cliente. Não ficamos com porcentagem das suas vendas.",
  },
  {
    icon: Lock,
    title: "Suas capas são só suas",
    text: "Sua biblioteca é privada. Não existe vitrine de lojas: só chega na sua loja quem tem o seu link.",
  },
];

export function Benefits() {
  return (
    <section
      id="beneficios"
      aria-labelledby="beneficios-title"
      className="py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-3">
          <h2
            id="beneficios-title"
            className="font-display text-3xl leading-[1.1] font-medium text-balance sm:text-4xl"
          >
            Menos tela, mais{" "}
            <span className="text-primary italic">papelaria</span>.
          </h2>
        </div>
        <ul className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--sage)]/45 text-[var(--sage-deep)]">
                <b.icon className="size-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-semibold">{b.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {b.text}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section
      aria-labelledby="cta-final-title"
      className="px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="paper-grain relative mx-auto flex max-w-4xl flex-col items-center gap-6 overflow-hidden rounded-[2rem] border border-primary/15 bg-accent/60 px-6 py-14 text-center">
        <div className="washi absolute -top-1 left-10 h-6 w-28 rotate-[-4deg] rounded-[2px]" />
        <h2
          id="cta-final-title"
          className="font-display text-3xl leading-[1.1] font-medium text-balance sm:text-5xl"
        >
          Sua próxima agenda pode chegar{" "}
          <span className="text-primary italic">prontinha</span>.
        </h2>
        <p className="max-w-xl text-pretty text-muted-foreground sm:text-lg">
          Crie a loja agora, suba algumas capas e mande o link para as suas
          clientes ainda hoje.
        </p>
        <Link href={SIGNUP_HREF} className={ctaClass("lg")}>
          Criar minha loja grátis
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <p className="text-xs text-muted-foreground">
          Sem cartão no cadastro. Você só compra créditos quando quiser.
        </p>
      </div>
    </section>
  );
}
