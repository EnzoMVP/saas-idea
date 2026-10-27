// Conta e dados (§7): exportar pedidos em planilha, apagar dados de cliente, encerrar/reabrir a conta.
import {
  ACCOUNT_DELETION_GRACE_DAYS,
  accountDeletionDueAt,
  canReopenAccount,
  daysUntilAccountDeletion,
} from "@capaki/domain";
import { DownloadIcon, StoreIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import {
  CloseAccountButton,
  EraseByWhatsappForm,
  ReopenAccountButton,
} from "./account-controls";

export const metadata: Metadata = { title: "Conta e dados" };

const TZ = "America/Sao_Paulo";

function formatDay(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

function Card({
  title,
  description,
  tone,
  children,
}: {
  title: string;
  description?: ReactNode;
  tone?: "danger";
  children: ReactNode;
}) {
  return (
    <section
      className={`min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 sm:p-6 ${
        tone === "danger" ? "ring-destructive/25" : "ring-foreground/5"
      }`}
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? (
        <div className="mt-0.5 text-sm text-muted-foreground">
          {description}
        </div>
      ) : null}
      <div className="mt-4 grid gap-3">{children}</div>
    </section>
  );
}

export default async function AccountPage() {
  const { store } = await requireSeller();
  const now = new Date();
  const closedAt = store.closedAt;
  const deletionDate = formatDay(accountDeletionDueAt(closedAt ?? now));

  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Conta e dados</h1>
        <p className="text-sm text-muted-foreground">
          Seus pedidos em planilha, os dados das suas clientes e o encerramento
          da conta.
        </p>
      </header>

      {closedAt ? (
        <Card
          title="Sua conta está encerrada"
          tone="danger"
          description={
            <>
              Encerrada em {formatDay(closedAt)}. A loja está fora do ar e tudo
              será apagado em <strong>{deletionDate}</strong> (
              {daysUntilAccountDeletion(closedAt, now) === 1
                ? "falta 1 dia"
                : `faltam ${daysUntilAccountDeletion(closedAt, now)} dias`}
              ).
            </>
          }
        >
          {canReopenAccount(closedAt, now) ? (
            <>
              <p className="text-sm">
                Mudou de ideia? Reabrindo agora, sua loja volta ao ar com tudo
                como estava.
              </p>
              <ReopenAccountButton />
            </>
          ) : (
            <p className="text-sm">
              O prazo para reabrir terminou. Os dados serão apagados em breve.
            </p>
          )}
        </Card>
      ) : null}

      <Card
        title="Exportar pedidos"
        description="Planilha com todos os pedidos da loja (número, datas, status, cliente, itens e valores). Abre no Excel e no Google Planilhas."
      >
        <a
          href="/painel/conta/pedidos.csv"
          download
          className={buttonVariants({
            variant: "outline",
            className:
              "h-11 rounded-xl text-base sm:justify-self-start sm:px-6",
          })}
        >
          <DownloadIcon aria-hidden /> Baixar planilha (.csv)
        </a>
      </Card>

      <Card
        title="Dados das clientes"
        description={
          <>
            Pela LGPD, você é a responsável pelos dados das suas clientes. Se
            uma cliente pedir a exclusão, apague o nome e o WhatsApp dela aqui
            ou no próprio pedido (em{" "}
            <Link href="/painel/pedidos" className="underline">
              Pedidos
            </Link>
            ).
          </>
        }
      >
        <EraseByWhatsappForm />
      </Card>

      {closedAt ? null : (
        <Card
          title="Encerrar conta"
          tone="danger"
          description={`Sua loja sai do ar na hora. Depois de ${ACCOUNT_DELETION_GRACE_DAYS} dias, tudo é apagado de vez; até lá dá para reabrir.`}
        >
          <ul className="grid gap-1 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <StoreIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              Pedidos pendentes não são cancelados: aprove, recuse ou deixe
              expirar normalmente.
            </li>
            <li className="flex gap-2">
              <DownloadIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              Baixe a planilha de pedidos antes, se quiser guardar.
            </li>
          </ul>
          <CloseAccountButton deletionDate={deletionDate} />
        </Card>
      )}
    </div>
  );
}
