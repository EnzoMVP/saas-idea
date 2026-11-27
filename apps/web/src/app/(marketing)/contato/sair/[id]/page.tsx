// "Não quero mais receber" dos e-mails de reconquista (§5.4.3): confirma com um botão
// (abrir o link sozinho não descadastra, para não valer clique de robô de antivírus).
import { unsubscribeLead } from "@capaki/orders";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Parar de receber e-mails",
  robots: { index: false },
};

export default async function UnsubscribePage({
  params,
  searchParams,
}: PageProps<"/contato/sair/[id]">) {
  const { id } = await params;
  const done = (await searchParams).ok === "1";

  async function unsubscribe() {
    "use server";
    await unsubscribeLead(id);
    redirect(`/contato/sair/${id}?ok=1`);
  }

  return (
    <section className="mx-auto flex max-w-md flex-col gap-4 px-4 py-16 text-center">
      {done ? (
        <>
          <h1 className="font-display text-3xl font-medium">Pronto</h1>
          <p className="text-muted-foreground">
            Você não vai mais receber nossos e-mails de lembrete. Se um dia
            quiser criar sua loja, é só voltar.
          </p>
          <Link href="/" className="text-primary underline underline-offset-4">
            Ir para a página inicial
          </Link>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-medium">
            Parar de receber e-mails?
          </h1>
          <p className="text-muted-foreground">
            Você deixa de receber os lembretes e ofertas da Capricha neste
            e-mail.
          </p>
          <form action={unsubscribe}>
            <Button type="submit" size="lg" className="w-full">
              Não quero mais receber
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
