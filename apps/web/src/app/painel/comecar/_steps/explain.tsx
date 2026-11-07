// Textos do tutorial: o caminho todo da plataforma e a explicação de cada etapa.
import { cn } from "cn";
import {
  BookOpenIcon,
  type LucideIcon,
  PackageIcon,
  PencilLineIcon,
  PrinterIcon,
  SparklesIcon,
} from "lucide-react";
import type { ReactNode } from "react";

const FLOW: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: PackageIcon,
    title: "Materiais",
    text: "Você cadastra o que tem na sua produção: tamanhos, tipos de capa, arames, cores, miolos.",
  },
  {
    icon: BookOpenIcon,
    title: "Produtos",
    text: "Cada produto é montado marcando os materiais que ele leva. Só dá para usar o que está cadastrado.",
  },
  {
    icon: SparklesIcon,
    title: "Capas e modelos prontos",
    text: "Suba todas as suas capas: a cliente pode montar do zero com qualquer uma. Modelos prontos (capa, arame e textos já posicionados, ex.: “Seu nome aqui”) são atalhos: cada produto precisa de pelo menos um, mas não de um para cada capa.",
  },
  {
    icon: PencilLineIcon,
    title: "A cliente personaliza",
    text: "Ela escolhe o modelo e deixa do jeito dela (textos, fontes, cores, arame, miolo...), ou sobe a própria capa no “Faça você mesmo”. Vê tudo em 3D.",
  },
  {
    icon: PrinterIcon,
    title: "Você recebe pronto",
    text: "O pedido chega com o arquivo de impressão pronto. Pagamento e entrega você combina com ela no WhatsApp.",
  },
];

/** O caminho inteiro em 5 passos. Aberto na primeira etapa; nas outras, recolhido. */
export function HowItWorks({ open = false }: { open?: boolean }) {
  return (
    <details
      open={open}
      className="group rounded-3xl border bg-card p-4 shadow-sm sm:p-5"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold">
        Como a sua loja funciona
        <span className="text-sm font-medium text-primary group-open:hidden">
          Ver
        </span>
        <span className="hidden text-sm font-medium text-primary group-open:inline">
          Fechar
        </span>
      </summary>
      <ol className="mt-3 grid gap-3">
        {FLOW.map((f, i) => (
          <li key={f.title} className="flex gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <f.icon className="size-4.5" />
            </span>
            <span className="text-sm">
              <span className="block font-semibold">
                {i + 1}. {f.title}
              </span>
              <span className="text-muted-foreground">{f.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** Caixa "Importante" / "Como funciona" de uma etapa. */
export function Explain({
  title = "Como funciona",
  items,
  tone = "info",
}: {
  title?: string;
  items: ReactNode[];
  tone?: "info" | "important";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl p-4 text-sm",
        tone === "important"
          ? "border border-amber-300/70 bg-amber-50 text-amber-950"
          : "bg-muted/50",
      )}
    >
      <p className="mb-2 font-semibold">{title}</p>
      <ul className="grid gap-1.5">
        {items.map((item, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa
            key={i}
            className="flex gap-2"
          >
            <span
              aria-hidden
              className="mt-2 size-1.5 shrink-0 rounded-full bg-current opacity-60"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Exemplo visual: a vendedora põe "Seu nome aqui"; a cliente personaliza a partir disso. */
export function TextSwapExample() {
  const cover = (name: string, year: string, label: string, hint: string) => (
    <figure className="grid justify-items-center gap-1.5">
      <div className="relative flex aspect-[3/4] w-28 flex-col items-center justify-end gap-1 overflow-hidden rounded-lg bg-[radial-gradient(circle_at_30%_25%,#fbcfe8_0_18%,transparent_19%),radial-gradient(circle_at_75%_45%,#fde68a_0_14%,transparent_15%),linear-gradient(160deg,#fff1f2,#fce7f3)] pb-4 shadow-md ring-1 ring-foreground/10">
        <span className="rounded bg-white/85 px-2 py-0.5 font-serif text-sm text-rose-900 italic">
          {name}
        </span>
        <span className="text-xs font-semibold tracking-widest text-rose-900/80">
          {year}
        </span>
      </div>
      <figcaption className="text-center text-xs">
        <span className="block font-semibold">{label}</span>
        <span className="text-muted-foreground">{hint}</span>
      </figcaption>
    </figure>
  );
  return (
    <div className="flex items-start justify-center gap-3 rounded-2xl border bg-background p-4">
      {cover("Seu nome aqui", "2027", "Você monta", "o ponto de partida")}
      <span aria-hidden className="mt-16 text-2xl text-primary">
        →
      </span>
      {cover("Ana Clara", "2027", "A cliente muda", "o que quiser")}
    </div>
  );
}
