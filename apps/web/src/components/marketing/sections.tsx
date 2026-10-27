import {
  ArrowRight,
  BookOpenCheck,
  Check,
  Images,
  Lock,
  MessageCircleOff,
  Ruler,
  Send,
  Smartphone,
  Sparkles,
  Upload,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { HeroVisual } from "./hero-visual";
import { ctaClass, Scribble, SectionHeading } from "./primitives";
import { SIGNUP_HREF } from "./site";

export function Hero({ host }: { host: string }) {
  return (
    <section
      aria-labelledby="hero-title"
      className="paper-grain relative overflow-hidden"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-10 pb-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pt-20 lg:pb-20">
        <div className="flex flex-col items-start gap-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/70 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Para quem vende papelaria personalizada
          </p>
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
            Crie sua loja, mande o link no WhatsApp ou na bio do Instagram e
            receba cada pedido em PDF, no gabarito certo, pronto para a
            impressora. Sem montar arte e sem vai e vem de mensagens.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href={SIGNUP_HREF} className={ctaClass("lg")}>
              Criar minha loja grátis
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="#como-funciona" className={ctaClass("lg", "outline")}>
              Ver como funciona
            </Link>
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
        <HeroVisual host={host} />
      </div>
    </section>
  );
}

const STEPS = [
  {
    icon: Upload,
    title: "Suba suas capas",
    text: "Mande suas artes de uma vez, até um .zip com centenas. Cada capa é enquadrada em todos os tamanhos e você fica sabendo se alguma está com resolução baixa.",
  },
  {
    icon: Send,
    title: "Divulgue o link",
    text: "Sua loja ganha um endereço só seu. Coloque na bio do Instagram, no status do WhatsApp ou mande no grupo das clientes.",
  },
  {
    icon: Sparkles,
    title: "A cliente personaliza",
    text: "Ela escolhe o modelo, escreve o nome, troca fonte e cores e vê a agenda em 3D antes de pedir. Tudo pelo celular, sem criar conta.",
  },
  {
    icon: BookOpenCheck,
    title: "Você recebe o PDF pronto",
    text: "Combinou o pagamento com ela? Aprove o pedido e baixe o PDF com sangria, margem e área do arame. É imprimir, cortar e montar.",
  },
];

export function HowItWorks() {
  return (
    <section
      id="como-funciona"
      aria-labelledby="como-funciona-title"
      className="scroll-mt-20 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          id="como-funciona-title"
          eyebrow="Como funciona"
          title="Do link na bio ao PDF na impressora"
          description="Você monta a loja uma vez. Depois, cada pedido chega pronto, do jeito que a cliente escolheu."
        />
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="relative flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-5 shadow-[0_1px_0_oklch(0.3_0.05_15/0.04)]"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-accent text-accent-foreground">
                  <step.icon className="size-5" aria-hidden="true" />
                </span>
                <span
                  aria-hidden="true"
                  className="font-display text-4xl text-primary/25 italic"
                >
                  {i + 1}
                </span>
              </div>
              <h3 className="text-lg font-semibold">
                <span className="sr-only">Passo {i + 1}: </span>
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {step.text}
              </p>
            </li>
          ))}
        </ol>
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
      aria-labelledby="beneficios-title"
      className="bg-[var(--ink)] py-16 text-[var(--paper)] sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="text-xs font-semibold tracking-[0.18em] text-[var(--blush)] uppercase">
            Por que vendedoras usam
          </p>
          <h2
            id="beneficios-title"
            className="font-display text-3xl leading-[1.1] font-medium text-balance sm:text-4xl"
          >
            Menos tela, mais{" "}
            <span className="text-[var(--blush)] italic">papelaria</span>.
          </h2>
        </div>
        <ul className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--paper)]/10 text-[var(--blush)]">
                <b.icon className="size-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-semibold">{b.title}</h3>
                <p className="text-sm leading-relaxed text-[var(--paper)]/70">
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
