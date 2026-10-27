import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Dados do responsável pela plataforma (pessoa física no início — spec §1).
 * TODO(dono): preencher antes do lançamento. Aparecem nos Termos e na Política de Privacidade.
 */
export const LEGAL_OPERATOR = {
  name: "[NOME COMPLETO DO RESPONSÁVEL]",
  cpf: "[CPF]",
  email: "[E-MAIL DE CONTATO]",
  privacyEmail: "[E-MAIL DE PRIVACIDADE]",
  city: "[CIDADE/UF]",
  dpoName: "[NOME DO ENCARREGADO]",
} as const;

export const LEGAL_UPDATED_AT = "23 de outubro de 2026";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

export function LegalDocument({
  title,
  intro,
  sections,
  related,
}: {
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
  related: { href: string; label: string };
}) {
  return (
    <article className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
      <div
        role="note"
        className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Rascunho — revisar antes do lançamento.</strong> Este texto é
          uma minuta e ainda não foi revisado por advogado. Os campos entre
          colchetes precisam ser preenchidos.
        </p>
      </div>

      <header className="flex max-w-3xl flex-col gap-3">
        <h1 className="font-display text-4xl leading-tight font-medium sm:text-5xl">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">
          Última atualização: {LEGAL_UPDATED_AT}
        </p>
        <div className="text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
          {intro}
        </div>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[240px_1fr]">
        <nav
          aria-label="Sumário"
          className="h-fit rounded-2xl border border-border/80 bg-card p-4 text-sm lg:sticky lg:top-24"
        >
          <p className="mb-2 font-semibold">Sumário</p>
          <ol className="flex flex-col gap-1.5 text-muted-foreground">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="hover:text-foreground">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="legal-prose flex max-w-3xl flex-col gap-10">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="mb-3 font-display text-2xl font-medium">
                {i + 1}. {s.title}
              </h2>
              <div className="flex min-w-0 flex-col gap-3 overflow-x-auto leading-relaxed text-foreground/85 [&_h3]:mt-2 [&_h3]:font-semibold [&_h3]:text-foreground [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:text-foreground [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-border [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-3 [&_th]:text-left [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}
          <p className="border-t border-border pt-6 text-sm text-muted-foreground">
            Veja também:{" "}
            <Link
              href={related.href}
              className="text-primary underline underline-offset-4"
            >
              {related.label}
            </Link>
            .
          </p>
        </div>
      </div>
    </article>
  );
}
